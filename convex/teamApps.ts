// The data behind the team apps: Idea board, Kudos wall and Team pulse.
import { v, ConvexError } from "convex/values"
import { mutation, query, QueryCtx } from "./_generated/server"
import { Doc, Id } from "./_generated/dataModel"
import { hasPermission } from "./permissions"
import { throttle } from "./rateLimit"
import { notify } from "./notifications"
import { text } from "./validate"
import { requireApp } from "./apps"

const DAY = 24 * 60 * 60_000
export const BADGES = ["🙌", "🚀", "💡", "❤️", "⭐"]

// One lookup per person per request: lists show the same few names many times.
const nameCache = new WeakMap<object, Map<string, Promise<string>>>()
const nameOf = (ctx: QueryCtx, memberId: Id<"members">) => {
    let m = nameCache.get(ctx)
    if (!m) { m = new Map(); nameCache.set(ctx, m) }
    let hit = m.get(memberId)
    if (!hit) {
        hit = (async () => {
            const member = await ctx.db.get(memberId)
            const u = member ? await ctx.db.get(member.userId) : null
            return u?.name ?? "Former member"
        })()
        m.set(memberId, hit)
    }
    return hit
}
const notGuest = (m: Doc<"members">) => { if (m.role === "guest") throw new ConvexError("Guests can't use this app") }

// ---------- Idea board ----------

export const ideasList = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireApp(ctx, args.workspaceId, "ideas").catch(() => ({ member: null, workspace: null }))
        if (!member || !workspace) return null
        const rows = await ctx.db.query("ideas").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(200)
        const order = { open: 0, planned: 1, done: 2, declined: 3 }
        const out = await Promise.all(rows.map(async (i) => ({
            _id: i._id, title: i.title, details: i.details ?? "", status: i.status, votes: i.votes, author: await nameOf(ctx, i.createdBy), mine: i.createdBy === member._id,
            voted: !!(await ctx.db.query("ideaVotes").withIndex("by_idea_member", (q) => q.eq("ideaId", i._id).eq("memberId", member._id)).unique()),
            _creationTime: i._creationTime,
        })))
        return { canManage: hasPermission(workspace, member, "editWorkspace"), ideas: out.sort((a, b) => order[a.status] - order[b.status] || b.votes - a.votes || b._creationTime - a._creationTime) }
    },
})

export const ideasAdd = mutation({
    args: { workspaceId: v.id("workspaces"), title: v.string(), details: v.optional(v.string()) },
    handler: async (ctx, args) => {
        const { member, userId } = await requireApp(ctx, args.workspaceId, "ideas")
        notGuest(member)
        await throttle(ctx, userId, "idea", 10, 60 * 60_000, "posting ideas")
        const title = text(args.title, 120, "Idea", { required: true, collapse: true })
        const details = args.details ? text(args.details, 600, "Details") : undefined
        const open = await ctx.db.query("ideas").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(501)
        if (open.length > 500) throw new ConvexError("The idea board is full. Ask an admin to clear old ideas.")
        const id = await ctx.db.insert("ideas", { workspaceId: args.workspaceId, createdBy: member._id, title, details: details || undefined, status: "open", votes: 1 })
        await ctx.db.insert("ideaVotes", { ideaId: id, memberId: member._id })
        return id
    },
})

export const ideasVote = mutation({
    args: { id: v.id("ideas") },
    handler: async (ctx, args) => {
        const idea = await ctx.db.get(args.id)
        if (!idea) throw new ConvexError("Idea not found")
        const { member } = await requireApp(ctx, idea.workspaceId, "ideas")
        notGuest(member)
        const have = await ctx.db.query("ideaVotes").withIndex("by_idea_member", (q) => q.eq("ideaId", idea._id).eq("memberId", member._id)).unique()
        if (have) { await ctx.db.delete(have._id); await ctx.db.patch(idea._id, { votes: Math.max(0, idea.votes - 1) }) }
        else { await ctx.db.insert("ideaVotes", { ideaId: idea._id, memberId: member._id }); await ctx.db.patch(idea._id, { votes: idea.votes + 1 }) }
        return null
    },
})

export const ideasSetStatus = mutation({
    args: { id: v.id("ideas"), status: v.union(v.literal("open"), v.literal("planned"), v.literal("done"), v.literal("declined")) },
    handler: async (ctx, args) => {
        const idea = await ctx.db.get(args.id)
        if (!idea) throw new ConvexError("Idea not found")
        const { member, workspace } = await requireApp(ctx, idea.workspaceId, "ideas")
        if (!hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only admins can change an idea's status")
        await ctx.db.patch(idea._id, { status: args.status })
        return null
    },
})

export const ideasRemove = mutation({
    args: { id: v.id("ideas") },
    handler: async (ctx, args) => {
        const idea = await ctx.db.get(args.id)
        if (!idea) return null
        const { member, workspace } = await requireApp(ctx, idea.workspaceId, "ideas")
        if (idea.createdBy !== member._id && !hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only the author or an admin can remove this")
        for (const vote of await ctx.db.query("ideaVotes").withIndex("by_idea", (q) => q.eq("ideaId", idea._id)).take(2000)) await ctx.db.delete(vote._id)
        await ctx.db.delete(idea._id)
        return null
    },
})

// ---------- Kudos wall ----------

export const kudosList = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const a = await requireApp(ctx, args.workspaceId, "kudos").catch(() => null)
        if (!a) return null
        const rows = await ctx.db.query("kudos").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(60)
        const since = Date.now() - 30 * DAY
        const recent = rows.filter((r) => r._creationTime >= since)
        const counts = new Map<string, number>()
        for (const r of recent) counts.set(r.toId, (counts.get(r.toId) ?? 0) + 1)
        const top = await Promise.all([...counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(async ([id, count]) => ({ name: await nameOf(ctx, id as Id<"members">), count })))
        const people = (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId)).take(300)).filter((m) => m.role !== "guest" && m._id !== a.member._id)
        return {
            canManage: hasPermission(a.workspace, a.member, "editWorkspace"),
            me: a.member._id,
            people: (await Promise.all(people.map(async (m) => ({ id: m._id, name: await nameOf(ctx, m._id) })))).sort((x, y) => x.name.localeCompare(y.name)),
            feed: await Promise.all(rows.map(async (r) => ({ _id: r._id, from: await nameOf(ctx, r.fromId), to: await nameOf(ctx, r.toId), message: r.message, badge: r.badge, mine: r.fromId === a.member._id, when: r._creationTime }))),
            top,
        }
    },
})

export const kudosGive = mutation({
    args: { workspaceId: v.id("workspaces"), toId: v.id("members"), message: v.string(), badge: v.string() },
    handler: async (ctx, args) => {
        const { member, userId } = await requireApp(ctx, args.workspaceId, "kudos")
        notGuest(member)
        await throttle(ctx, userId, "kudos", 20, DAY, "giving kudos")
        const to = await ctx.db.get(args.toId)
        if (!to || to.workspaceId !== args.workspaceId || to.role === "guest") throw new ConvexError("Pick a teammate")
        if (to._id === member._id) throw new ConvexError("Kudos are for teammates. Pick someone else.")
        const message = text(args.message, 200, "Message", { required: true, collapse: true })
        const badge = BADGES.includes(args.badge) ? args.badge : BADGES[0]
        await ctx.db.insert("kudos", { workspaceId: args.workspaceId, fromId: member._id, toId: to._id, message, badge })
        await notify(ctx, { workspaceId: args.workspaceId, recipientId: to._id, senderId: member._id, type: "agent_nudge", body: `${badge} ${await nameOf(ctx, member._id)} gave you kudos: ${message}`.slice(0, 280), read: false }, { email: false })
        return null
    },
})

export const kudosRemove = mutation({
    args: { id: v.id("kudos") },
    handler: async (ctx, args) => {
        const k = await ctx.db.get(args.id)
        if (!k) return null
        const { member, workspace } = await requireApp(ctx, k.workspaceId, "kudos")
        if (k.fromId !== member._id && !hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only the sender or an admin can remove this")
        await ctx.db.delete(k._id)
        return null
    },
})

// ---------- Team pulse ----------

// Monday (UTC) of the week, e.g. "2026-12-07"
export const weekOf = (t: number) => {
    const d = new Date(t)
    const back = (d.getUTCDay() + 6) % 7
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10)
}
export const MIN_ANSWERS = 3

export const pulseGet = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const a = await requireApp(ctx, args.workspaceId, "pulse").catch(() => null)
        if (!a) return null
        const week = weekOf(Date.now())
        const mine = await ctx.db.query("pulses").withIndex("by_member_week", (q) => q.eq("memberId", a.member._id).eq("week", week)).unique()
        const admin = hasPermission(a.workspace, a.member, "editWorkspace")
        const history: { week: string; average: number | null; answers: number }[] = []
        if (admin) {
            for (let i = 7; i >= 0; i--) {
                const w = weekOf(Date.now() - i * 7 * DAY)
                const rows = await ctx.db.query("pulses").withIndex("by_workspace_week", (q) => q.eq("workspaceId", args.workspaceId).eq("week", w)).take(2000)
                history.push({ week: w, answers: rows.length, average: rows.length >= MIN_ANSWERS ? Math.round((rows.reduce((n, r) => n + r.score, 0) / rows.length) * 10) / 10 : null })
            }
        }
        return { week, mine: mine?.score ?? null, canSee: admin, minAnswers: MIN_ANSWERS, history }
    },
})

export const pulseSubmit = mutation({
    args: { workspaceId: v.id("workspaces"), score: v.number() },
    handler: async (ctx, args) => {
        const { member, userId } = await requireApp(ctx, args.workspaceId, "pulse")
        notGuest(member)
        await throttle(ctx, userId, "pulse", 20, 60 * 60_000, "answering")
        if (!Number.isInteger(args.score) || args.score < 1 || args.score > 5) throw new ConvexError("Pick 1 to 5")
        const week = weekOf(Date.now())
        const have = await ctx.db.query("pulses").withIndex("by_member_week", (q) => q.eq("memberId", member._id).eq("week", week)).unique()
        if (have) await ctx.db.patch(have._id, { score: args.score })
        else await ctx.db.insert("pulses", { workspaceId: args.workspaceId, memberId: member._id, week, score: args.score })
        return null
    },
})
