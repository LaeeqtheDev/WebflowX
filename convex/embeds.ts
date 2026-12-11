// Polls and announcements: small interactive cards that live inside a channel message.
// Polls count votes; announcements track who has marked them as read. Both are posted as an ordinary message
// (so they sit in the conversation, in order) with an `embed` pointer to the card's data.
import { v, ConvexError } from "convex/values"
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server"
import { Doc, Id } from "./_generated/dataModel"
import { requireActor, hasPermission, canAccessChannel } from "./permissions"
import { throttle } from "./rateLimit"
import { plainToDelta } from "./integrations"
import { text } from "./validate"

const MAX_OPTIONS = 8

// Where the card is posted: a channel this person can open, and (like any message) not a read-only one they can't post in.
const target = async (ctx: MutationCtx, workspaceId: Id<"workspaces">, channelId: Id<"channels">) => {
    const { member, workspace, userId } = await requireActor(ctx, workspaceId)
    if (member.role === "guest") throw new ConvexError("Guests can't post this")
    const channel = await ctx.db.get(channelId)
    if (!channel || channel.workspaceId !== workspaceId || !canAccessChannel(workspace, member, channel)) throw new ConvexError("Channel not found")
    if (channel.readOnly && !hasPermission(workspace, member, "postInReadOnly")) throw new ConvexError("This is a read-only channel. Only admins and allowed roles can post here.")
    return { member, workspace, userId, channel }
}

const viewer = async (ctx: QueryCtx, channelId: Id<"channels"> | undefined, workspaceId: Id<"workspaces">) => {
    const a = await requireActor(ctx, workspaceId).catch(() => null)
    if (!a || !channelId) return null
    const channel = await ctx.db.get(channelId)
    if (!channel || !canAccessChannel(a.workspace, a.member, channel)) return null
    return a
}

// ---------- polls ----------

export const createPoll = mutation({
    args: { workspaceId: v.id("workspaces"), channelId: v.id("channels"), question: v.string(), options: v.array(v.string()), multi: v.boolean() },
    handler: async (ctx, args) => {
        const { member, userId } = await target(ctx, args.workspaceId, args.channelId)
        await throttle(ctx, userId, "poll", 10, 60_000, "creating polls")
        const question = text(args.question, 200, "Question", { required: true, collapse: true })
        const options = args.options.map((o) => o.trim().replace(/\s+/g, " ")).filter(Boolean)
        if (options.length < 2) throw new ConvexError("Give at least two options")
        if (options.length > MAX_OPTIONS) throw new ConvexError(`A poll can have up to ${MAX_OPTIONS} options`)
        if (options.some((o) => o.length > 80)) throw new ConvexError("Each option can be up to 80 characters")
        if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) throw new ConvexError("Options must be different from each other")

        const pollId = await ctx.db.insert("polls", { workspaceId: args.workspaceId, channelId: args.channelId, question, options, multi: args.multi, createdBy: member._id, closed: false })
        const messageId = await ctx.db.insert("messages", {
            memberId: member._id, workspaceId: args.workspaceId, channelId: args.channelId,
            body: plainToDelta(`📊 Poll: ${question}`), embed: { kind: "poll", id: pollId },
        })
        await ctx.db.patch(pollId, { messageId })
        return pollId
    },
})

export const getPoll = query({
    args: { id: v.id("polls") },
    handler: async (ctx, args) => {
        const poll = await ctx.db.get(args.id)
        if (!poll) return null
        const a = await viewer(ctx, poll.channelId, poll.workspaceId)
        if (!a) return null
        const votes = await ctx.db.query("pollVotes").withIndex("by_poll", (q) => q.eq("pollId", poll._id)).take(5_000)
        const counts = poll.options.map((_, i) => votes.filter((x) => x.option === i).length)
        const voters = new Set(votes.map((x) => x.memberId)).size
        return {
            question: poll.question, options: poll.options, multi: poll.multi, closed: poll.closed, counts, voters,
            mine: votes.filter((x) => x.memberId === a.member._id).map((x) => x.option),
            canClose: !poll.closed && (poll.createdBy === a.member._id || hasPermission(a.workspace, a.member, "manageContent")),
            guest: a.member.role === "guest",
        }
    },
})

export const vote = mutation({
    args: { pollId: v.id("polls"), option: v.number() },
    handler: async (ctx, args) => {
        const poll = await ctx.db.get(args.pollId)
        if (!poll) throw new ConvexError("Poll not found")
        const a = await viewer(ctx, poll.channelId, poll.workspaceId)
        if (!a) throw new ConvexError("Poll not found")
        if (a.member.role === "guest") throw new ConvexError("Guests can't vote")
        if (poll.closed) throw new ConvexError("This poll is closed")
        if (!Number.isInteger(args.option) || args.option < 0 || args.option >= poll.options.length) throw new ConvexError("That option doesn't exist")
        await throttle(ctx, a.userId, "poll-vote", 60, 60_000, "voting")
        const mine = await ctx.db.query("pollVotes").withIndex("by_poll_member", (q) => q.eq("pollId", poll._id).eq("memberId", a.member._id)).take(MAX_OPTIONS + 1)
        const same = mine.find((x) => x.option === args.option)
        if (same) { await ctx.db.delete(same._id); return null } // tapping a chosen option again takes the vote back
        if (!poll.multi) for (const x of mine) await ctx.db.delete(x._id)
        await ctx.db.insert("pollVotes", { pollId: poll._id, memberId: a.member._id, option: args.option })
        return null
    },
})

export const closePoll = mutation({
    args: { pollId: v.id("polls") },
    handler: async (ctx, args) => {
        const poll = await ctx.db.get(args.pollId)
        if (!poll) throw new ConvexError("Poll not found")
        const { member, workspace } = await requireActor(ctx, poll.workspaceId)
        if (poll.createdBy !== member._id && !hasPermission(workspace, member, "manageContent")) throw new ConvexError("Only the person who made the poll or an admin can close it")
        await ctx.db.patch(poll._id, { closed: true })
        return null
    },
})

// ---------- announcements ----------

export const createAnnouncement = mutation({
    args: { workspaceId: v.id("workspaces"), channelId: v.id("channels"), title: v.string(), body: v.string() },
    handler: async (ctx, args) => {
        const { member, workspace, userId } = await target(ctx, args.workspaceId, args.channelId)
        if (!hasPermission(workspace, member, "manageContent")) throw new ConvexError("Only the owner and admins can post announcements")
        await throttle(ctx, userId, "announce", 10, 60_000, "posting announcements")
        const title = text(args.title, 120, "Title", { required: true, collapse: true })
        const body = text(args.body, 2_000, "Message")
        const id = await ctx.db.insert("announcements", { workspaceId: args.workspaceId, channelId: args.channelId, title, createdBy: member._id })
        const messageId = await ctx.db.insert("messages", {
            memberId: member._id, workspaceId: args.workspaceId, channelId: args.channelId,
            body: plainToDelta(`📣 ${title}${body ? `\n${body}` : ""}`), embed: { kind: "announcement", id },
        })
        await ctx.db.patch(id, { messageId })
        return id
    },
})

// Who is expected to read it: everyone who can open the channel, apart from the author.
const audience = async (ctx: QueryCtx, workspace: Doc<"workspaces">, channel: Doc<"channels">, author: Id<"members">) => {
    const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", workspace._id)).take(2_001)
    return members.filter((m) => m._id !== author && canAccessChannel(workspace, m, channel))
}

export const getAnnouncement = query({
    args: { id: v.id("announcements") },
    handler: async (ctx, args) => {
        const ann = await ctx.db.get(args.id)
        if (!ann) return null
        const a = await viewer(ctx, ann.channelId, ann.workspaceId)
        if (!a) return null
        const reads = await ctx.db.query("announcementReads").withIndex("by_announcement", (q) => q.eq("announcementId", ann._id)).take(2_001)
        const readSet = new Set(reads.map((r) => r.memberId))
        const isAuthor = ann.createdBy === a.member._id
        const manager = isAuthor || hasPermission(a.workspace, a.member, "manageContent")
        let tracking: { total: number; read: number; waiting: string[] } | null = null
        if (manager) {
            const channel = await ctx.db.get(ann.channelId)
            const people = channel ? await audience(ctx, a.workspace, channel, ann.createdBy) : []
            const waitingNames = await Promise.all(people.filter((m) => !readSet.has(m._id)).slice(0, 30).map(async (m) => (await ctx.db.get(m.userId))?.name ?? "Member"))
            tracking = { total: people.length, read: people.filter((m) => readSet.has(m._id)).length, waiting: waitingNames }
        }
        return { title: ann.title, isAuthor, read: isAuthor || readSet.has(a.member._id), tracking }
    },
})

export const markRead = mutation({
    args: { id: v.id("announcements") },
    handler: async (ctx, args) => {
        const ann = await ctx.db.get(args.id)
        if (!ann) throw new ConvexError("Announcement not found")
        const a = await viewer(ctx, ann.channelId, ann.workspaceId)
        if (!a) throw new ConvexError("Announcement not found")
        const have = await ctx.db.query("announcementReads").withIndex("by_announcement_member", (q) => q.eq("announcementId", ann._id).eq("memberId", a.member._id)).unique()
        if (!have) await ctx.db.insert("announcementReads", { announcementId: ann._id, memberId: a.member._id })
        return null
    },
})
