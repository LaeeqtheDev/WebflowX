// Voice rooms: a drop-in audio room inside every channel. People join and leave as they like; it costs nothing while empty.
// Audio only. Every person in a room uses the workspace's monthly voice minutes (counted from a heartbeat), so the plan's
// allowance holds even if someone closes the tab without leaving. Nothing is recorded or transcribed.
import { v, ConvexError } from "convex/values"
import { internalMutation, mutation, query, MutationCtx, QueryCtx } from "./_generated/server"
import { Doc, Id } from "./_generated/dataModel"
import { findMember } from "./access"
import { auth } from "./auth"
import { assert2fa, canAccessChannel } from "./permissions"
import { PLANS, getPlan } from "./limits"

export const HEARTBEAT_MS = 25_000
const STALE_MS = 75_000
export const ROOM_MAX = 25
export const roomName = (channelId: Id<"channels">) => `voice-${channelId}`

type Ctx = QueryCtx | MutationCtx
const monthKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 7)

// The signed-in person, if they are staff who can open this channel (guests don't use voice rooms).
const access = async (ctx: Ctx, channelId: Id<"channels">) => {
    const userId = await auth.getUserId(ctx)
    const channel = await ctx.db.get(channelId)
    if (!userId || !channel) return null
    const member = await findMember(ctx, channel.workspaceId, userId)
    const workspace = await ctx.db.get(channel.workspaceId)
    if (!member || !workspace || member.role === "guest") return null
    await assert2fa(ctx, member)
    if (!canAccessChannel(workspace, member, channel)) return null
    return { channel, member, workspace, userId }
}

const allowanceSeconds = (workspace: Doc<"workspaces">) => PLANS[getPlan(workspace.plan)].voiceMinutes * 60

const usedSeconds = async (ctx: Ctx, workspaceId: Id<"workspaces">) =>
    (await ctx.db.query("voiceUsage").withIndex("by_workspace_month", (q) => q.eq("workspaceId", workspaceId).eq("month", monthKey())).unique())?.seconds ?? 0

const addSeconds = async (ctx: MutationCtx, workspaceId: Id<"workspaces">, seconds: number) => {
    if (seconds <= 0) return
    const row = await ctx.db.query("voiceUsage").withIndex("by_workspace_month", (q) => q.eq("workspaceId", workspaceId).eq("month", monthKey())).unique()
    if (row) await ctx.db.patch(row._id, { seconds: row.seconds + seconds })
    else await ctx.db.insert("voiceUsage", { workspaceId, month: monthKey(), seconds })
}

// time since the last heartbeat, never more than two beats' worth (a closed tab can't run up minutes)
const sinceBeat = (p: Doc<"voicePresence">, now: number) => Math.min(Math.round((now - p.lastSeen) / 1000), (HEARTBEAT_MS * 2) / 1000)

const dropRows = async (ctx: MutationCtx, rows: Doc<"voicePresence">[], now: number) => {
    for (const p of rows) {
        await addSeconds(ctx, p.workspaceId, sinceBeat(p, now))
        await ctx.db.delete(p._id)
    }
}

// Who is in the room right now.
export const who = query({
    args: { channelId: v.id("channels") },
    handler: async (ctx, args) => {
        const a = await access(ctx, args.channelId)
        if (!a) return null
        const now = Date.now()
        const rows = (await ctx.db.query("voicePresence").withIndex("by_channel_id", (q) => q.eq("channelId", args.channelId)).take(ROOM_MAX + 10)).filter((p) => p.lastSeen > now - STALE_MS)
        const people = await Promise.all(rows.map(async (p) => {
            const m = await ctx.db.get(p.memberId)
            const u = m ? await ctx.db.get(m.userId) : null
            return { memberId: p.memberId, name: u?.name ?? "Member", image: u?.image ?? null }
        }))
        const limit = allowanceSeconds(a.workspace)
        return { people, minutesLeft: Math.max(0, Math.floor((limit - (await usedSeconds(ctx, a.workspace._id))) / 60)), full: people.length >= ROOM_MAX }
    },
})

export const join = mutation({
    args: { channelId: v.id("channels") },
    handler: async (ctx, args) => {
        const a = await access(ctx, args.channelId)
        if (!a) throw new ConvexError("You can't join voice here")
        const now = Date.now()
        // one room at a time: leave any other room first
        const mine = await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", a.member._id)).take(10)
        await dropRows(ctx, mine, now)

        const limit = allowanceSeconds(a.workspace)
        if ((await usedSeconds(ctx, a.workspace._id)) >= limit) throw new ConvexError(`LIMIT_REACHED:voiceMinutes:${PLANS[getPlan(a.workspace.plan)].voiceMinutes}:${getPlan(a.workspace.plan)}`)
        const present = (await ctx.db.query("voicePresence").withIndex("by_channel_id", (q) => q.eq("channelId", args.channelId)).take(ROOM_MAX + 10)).filter((p) => p.lastSeen > now - STALE_MS)
        if (present.length >= ROOM_MAX) throw new ConvexError(`This voice room is full (${ROOM_MAX} people)`)

        await ctx.db.insert("voicePresence", { workspaceId: a.workspace._id, channelId: args.channelId, memberId: a.member._id, joinedAt: now, lastSeen: now })
        return { room: roomName(args.channelId) }
    },
})

// Sent every ~25 seconds while someone is in the room. Tells the page to hang up when the month's minutes run out.
export const heartbeat = mutation({
    args: { channelId: v.id("channels") },
    handler: async (ctx, args) => {
        const a = await access(ctx, args.channelId)
        if (!a) return { active: false as const }
        const now = Date.now()
        const row = (await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", a.member._id)).take(10)).find((p) => p.channelId === args.channelId)
        if (!row) return { active: false as const }
        await addSeconds(ctx, a.workspace._id, sinceBeat(row, now))
        const left = allowanceSeconds(a.workspace) - (await usedSeconds(ctx, a.workspace._id))
        if (left <= 0) {
            await ctx.db.delete(row._id)
            return { active: false as const, reason: "limit" as const }
        }
        await ctx.db.patch(row._id, { lastSeen: now })
        return { active: true as const, minutesLeft: Math.floor(left / 60) }
    },
})

export const leave = mutation({
    args: { channelId: v.id("channels") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        const channel = await ctx.db.get(args.channelId)
        const member = userId && channel ? await findMember(ctx, channel.workspaceId, userId) : null
        if (!member) return null
        const rows = (await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", member._id)).take(10)).filter((p) => p.channelId === args.channelId)
        await dropRows(ctx, rows, Date.now())
        return null
    },
})

// Used by the token route: only someone who has joined (and so passed the plan and room-size checks) gets a token.
export const authorizeRoom = query({
    args: { room: v.string() },
    handler: async (ctx, args) => {
        if (!args.room.startsWith("voice-")) return null
        const channelId = ctx.db.normalizeId("channels", args.room.slice(6))
        if (!channelId) return null
        const a = await access(ctx, channelId)
        if (!a) return null
        const row = (await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", a.member._id)).take(10)).find((p) => p.channelId === channelId)
        if (!row || row.lastSeen < Date.now() - STALE_MS) return null
        const user = await ctx.db.get(a.userId)
        return { identity: a.member._id as string, name: user?.name ?? "Member" }
    },
})

// Clears rows whose heartbeat stopped long ago (closed laptop, lost signal). Minutes were already counted up to the last beat.
export const prune = internalMutation({
    args: {},
    handler: async (ctx) => {
        const old = await ctx.db.query("voicePresence").withIndex("by_last_seen", (q) => q.lt("lastSeen", Date.now() - STALE_MS * 2)).take(200)
        for (const p of old) await ctx.db.delete(p._id)
        return old.length
    },
})
