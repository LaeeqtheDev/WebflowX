import { v } from "convex/values"
import { mutation, query, internalMutation, MutationCtx, QueryCtx } from "./_generated/server"
import { Doc, Id } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import { auth } from "./auth"
import { canAccessChannel } from "./permissions"

// Types that are worth an email when the person hasn't looked at them yet.
const EMAILED = new Set<Doc<"notifications">["type"]>(["mention", "dm_received", "thread_reply", "task_assigned", "task_comment", "task_due"])
const PUSHED = new Set<Doc<"notifications">["type"]>([...EMAILED, "meeting_invite", "voice_call", "doc_comment", "doc_mention", "agent_nudge"])
// Wait a few minutes first: if they open the app and read it, no email is sent.
const EMAIL_DELAY_MS = 4 * 60 * 1000

// The one place notifications are created. Also schedules the "you have unread activity" email.
export async function notify(
    ctx: MutationCtx,
    doc: Omit<Doc<"notifications">, "_id" | "_creationTime">,
    opts: { email?: boolean } = {}
): Promise<Id<"notifications">> {
    const id = await ctx.db.insert("notifications", doc)
    // phone / desktop push right away (skipped when the person is looking at the app, or push isn't configured)
    if (PUSHED.has(doc.type) && process.env.VAPID_PRIVATE_KEY) {
        await ctx.scheduler.runAfter(0, internal.pushSend.send, { notificationId: id })
    }
    if (opts.email !== false && EMAILED.has(doc.type)) {
        await ctx.scheduler.runAfter(EMAIL_DELAY_MS, internal.emails.sendNotification, { notificationId: id })
    }
    return id
}

// The agent's name when this message was posted by an agent or automation, otherwise null.
export async function agentNameOf(ctx: { db: MutationCtx["db"] | QueryCtx["db"] }, messageId: Id<"messages">): Promise<string | null> {
    const m = await ctx.db.get(messageId)
    return m?.agent && m.integrationName ? m.integrationName : null
}

const typeValidator = v.union(
    v.literal("thread_reply"),
    v.literal("reaction"),
    v.literal("task_assigned"),
    v.literal("task_comment"),
    v.literal("note_added"),
    v.literal("dm_received"),
    v.literal("mention"),
    v.literal("task_due"),
    v.literal("meeting_invite"),
    v.literal("doc_comment"),
    v.literal("doc_mention"),
    v.literal("voice_call"),
    v.literal("agent_nudge")
)

export const get = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return []

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("userId", userId)
            ).unique()

        if (!member) return []

        const notifications = await ctx.db
            .query("notifications")
            .withIndex("by_workspace_recipient", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("recipientId", member._id)
            )
            .order("desc")
            .take(50)

        const workspace = await ctx.db.get(args.workspaceId)
        const visible = []
        for (const n of notifications) {
            if (n.channelId && workspace) {
                const ch = await ctx.db.get(n.channelId)
                if (ch && !canAccessChannel(workspace, member, ch)) continue
            }
            visible.push(n)
        }

        return await Promise.all(visible.map(async (n) => {
            const sender = await ctx.db.get(n.senderId)
            const senderUser = sender ? await ctx.db.get(sender.userId) : null
            // An agent or automation posts under the name of the admin who set it up. If this notification is about one of
            // those messages, show the agent, not the admin: "WebflowX Agent mentioned you", never "Olivia welcomed you".
            const agent = n.messageId ? await agentNameOf(ctx, n.messageId) : null
            return {
                ...n,
                sender: sender
                    ? { ...sender, user: agent && senderUser ? { ...senderUser, name: agent, image: undefined } : senderUser }
                    // the admin who set the automation up was removed: the message stays, so show the agent, not "Someone"
                    : agent ? ({ _id: n.senderId, workspaceId: n.workspaceId, user: { name: agent } } as unknown as Doc<"members"> & { user: Doc<"users"> | null }) : null
            }
        }))
    }
})

export const getUnreadCount = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return 0

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("userId", userId)
            ).unique()

        if (!member) return 0

        const unread = await ctx.db
            .query("notifications")
            .withIndex("by_recipient_read", (q) =>
                q.eq("recipientId", member._id).eq("read", false)
            )
            .take(100)

        return unread.length
    }
})

// Internal only: a public version let anyone send notifications as anybody.
export const create = internalMutation({
    args: {
        workspaceId: v.id("workspaces"),
        recipientId: v.id("members"),
        senderId: v.id("members"),
        type: typeValidator,
        messageId: v.optional(v.id("messages")),
        taskId: v.optional(v.id("tasks")),
        noteId: v.optional(v.id("notes")),
        channelId: v.optional(v.id("channels")),
        conversationId: v.optional(v.id("conversations")),
        body: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        // Never notify yourself
        if (args.recipientId === args.senderId) return null

        return await notify(ctx, { ...args, read: false })
    }
})

export const markRead = mutation({
    args: { id: v.id("notifications") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new Error("Unauthorized")

        const notification = await ctx.db.get(args.id)
        if (!notification) throw new Error("Notification not found")

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) =>
                q.eq("workspaceId", notification.workspaceId).eq("userId", userId)
            ).unique()
        if (!member || member._id !== notification.recipientId) throw new Error("Unauthorized")

        await ctx.db.patch(args.id, { read: true })
        return args.id
    }
})

export const markAllRead = mutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new Error("Unauthorized")

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("userId", userId)
            ).unique()

        if (!member) throw new Error("Unauthorized")

        const unread = await ctx.db
            .query("notifications")
            .withIndex("by_recipient_read", (q) =>
                q.eq("recipientId", member._id).eq("read", false)
            )
            .take(500)

        await Promise.all(unread.map(n => ctx.db.patch(n._id, { read: true })))
        return unread.length
    }
})

/**
 * Clears the unread marks for one conversation, called when its messages are on screen.
 *
 * Without this, opening a direct message left the badge sitting there: the only way to clear it was
 * "mark everything read", which also wipes mentions and replies the person has not looked at.
 */
// How many "started a voice call" alerts are waiting for me in this conversation. An open DM watches this so a call that
// starts while it is on screen is marked read like a new message, instead of staying unread (and silencing the next ring).
export const unreadCallsIn = query({
    args: { workspaceId: v.id("workspaces"), conversationId: v.id("conversations") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return 0
        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) => q.eq("workspaceId", args.workspaceId).eq("userId", userId))
            .unique()
        if (!member) return 0
        const waiting = await ctx.db
            .query("notifications")
            .withIndex("by_recipient_read_type", (q) => q.eq("recipientId", member._id).eq("read", false).eq("type", "voice_call"))
            .take(50)
        return waiting.filter((n) => n.conversationId === args.conversationId).length
    },
})

export const markConversationRead = mutation({
    args: { workspaceId: v.id("workspaces"), conversationId: v.id("conversations") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return 0

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) => q.eq("workspaceId", args.workspaceId).eq("userId", userId))
            .unique()
        if (!member) return 0

        // new messages and "started a voice call" alerts both belong to the conversation being opened
        const [messages, calls] = await Promise.all((["dm_received", "voice_call"] as const).map((type) =>
            ctx.db.query("notifications")
                .withIndex("by_recipient_read_type", (q) => q.eq("recipientId", member._id).eq("read", false).eq("type", type))
                .take(500)))

        const mine = [...messages, ...calls].filter((n) => n.conversationId === args.conversationId)
        await Promise.all(mine.map((n) => ctx.db.patch(n._id, { read: true })))
        return mine.length
    },
})

export const clearAll = mutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new Error("Unauthorized")

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("userId", userId)
            ).unique()

        if (!member) throw new Error("Unauthorized")

        const all = await ctx.db
            .query("notifications")
            .withIndex("by_workspace_recipient", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("recipientId", member._id)
            )
            .take(500)

        await Promise.all(all.map(n => ctx.db.delete(n._id)))
        return all.length
    }
})