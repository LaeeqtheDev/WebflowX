// Voice rooms: a drop-in audio room inside every channel and every direct message. People join and leave as they like; it
// costs nothing while empty. A direct-message room holds the two people in that conversation. Audio only. Every person in a
// room uses the workspace's monthly voice minutes (counted from a heartbeat), so the plan's allowance holds even if someone
// closes the tab without leaving. Nothing is recorded or transcribed.
import { v, ConvexError } from "convex/values"
import { internalMutation, mutation, query, MutationCtx, QueryCtx } from "./_generated/server"
import { Doc, Id } from "./_generated/dataModel"
import { findMember } from "./access"
import { auth } from "./auth"
import { assert2fa, canAccessChannel } from "./permissions"
import { notify } from "./notifications"
import { PLANS, getPlan } from "./limits"

export const HEARTBEAT_MS = 25_000
const STALE_MS = 75_000
export const ROOM_MAX = 25
export const DM_ROOM_MAX = 2
export const roomName = (id: Id<"channels"> | Id<"conversations">) => `voice-${id}`

type Ctx = QueryCtx | MutationCtx
const monthKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 7)

// A room belongs to a channel or to a direct message. Exactly one of the two is given.
const roomArgs = { channelId: v.optional(v.id("channels")), conversationId: v.optional(v.id("conversations")) }
type RoomArgs = { channelId?: Id<"channels">; conversationId?: Id<"conversations"> }

// The signed-in person, if they are staff who can open this channel or are one of the two people in this direct message
// (guests don't use voice rooms).
const access = async (ctx: Ctx, args: RoomArgs) => {
    const userId = await auth.getUserId(ctx)
    if (!userId || (args.channelId ? args.conversationId : !args.conversationId)) return null
    if (args.channelId) {
        const channel = await ctx.db.get(args.channelId)
        if (!channel) return null
        const member = await findMember(ctx, channel.workspaceId, userId)
        const workspace = await ctx.db.get(channel.workspaceId)
        if (!member || !workspace || member.role === "guest") return null
        await assert2fa(ctx, member)
        if (!canAccessChannel(workspace, member, channel)) return null
        return { room: { channelId: channel._id } as RoomArgs, max: ROOM_MAX, otherId: null as Id<"members"> | null, member, workspace, userId }
    }
    const conversation = await ctx.db.get(args.conversationId!)
    if (!conversation) return null
    const member = await findMember(ctx, conversation.workspaceId, userId)
    const workspace = await ctx.db.get(conversation.workspaceId)
    if (!member || !workspace || member.role === "guest") return null
    const mine = conversation.memberOneId === member._id || conversation.memberTwoId === member._id
    if (!mine) return null
    await assert2fa(ctx, member)
    const otherId = conversation.memberOneId === member._id ? conversation.memberTwoId : conversation.memberOneId
    return { room: { conversationId: conversation._id } as RoomArgs, max: DM_ROOM_MAX, otherId: otherId as Id<"members"> | null, member, workspace, userId }
}
type Access = NonNullable<Awaited<ReturnType<typeof access>>>

const inRoom = (p: Doc<"voicePresence">, a: Access) => (a.room.channelId ? p.channelId === a.room.channelId : p.conversationId === a.room.conversationId)

// Everyone currently in this room (stale rows left out).
const present = async (ctx: Ctx, a: Access, now: number) => {
    const rows = a.room.channelId
        ? await ctx.db.query("voicePresence").withIndex("by_channel_id", (q) => q.eq("channelId", a.room.channelId!)).take(a.max + 10)
        : await ctx.db.query("voicePresence").withIndex("by_conversation_id", (q) => q.eq("conversationId", a.room.conversationId!)).take(a.max + 10)
    return rows.filter((p) => p.lastSeen > now - STALE_MS)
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
    args: roomArgs,
    handler: async (ctx, args) => {
        const a = await access(ctx, args)
        if (!a) return null
        const now = Date.now()
        const rows = await present(ctx, a, now)
        const people = await Promise.all(rows.map(async (p) => {
            const m = await ctx.db.get(p.memberId)
            const u = m ? await ctx.db.get(m.userId) : null
            return { memberId: p.memberId, name: u?.name ?? "Member", image: u?.image ?? null }
        }))
        const limit = allowanceSeconds(a.workspace)
        return { people, minutesLeft: Math.max(0, Math.floor((limit - (await usedSeconds(ctx, a.workspace._id))) / 60)), full: people.length >= a.max }
    },
})

export const join = mutation({
    args: roomArgs,
    handler: async (ctx, args) => {
        const a = await access(ctx, args)
        if (!a) throw new ConvexError("You can't join voice here")
        const now = Date.now()
        // one room at a time: leave any other room first
        const mine = await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", a.member._id)).take(10)
        await dropRows(ctx, mine, now)

        const limit = allowanceSeconds(a.workspace)
        if ((await usedSeconds(ctx, a.workspace._id)) >= limit) throw new ConvexError(`LIMIT_REACHED:voiceMinutes:${PLANS[getPlan(a.workspace.plan)].voiceMinutes}:${getPlan(a.workspace.plan)}`)
        const here = await present(ctx, a, now)
        if (here.length >= a.max) throw new ConvexError(a.room.channelId ? `This voice room is full (${a.max} people)` : "This call is full")

        await ctx.db.insert("voicePresence", { workspaceId: a.workspace._id, ...a.room, memberId: a.member._id, joinedAt: now, lastSeen: now })

        // Starting a call in a direct message tells the other person (a channel room is a place people drop into, so it
        // doesn't). One unread ring per person is enough: starting again before they have looked doesn't ring again.
        if (a.otherId && a.room.conversationId && here.length === 0) {
            const waiting = await ctx.db.query("notifications").withIndex("by_recipient_read_type", (q) => q.eq("recipientId", a.otherId!).eq("read", false).eq("type", "voice_call")).take(20)
            if (!waiting.some((n) => n.conversationId === a.room.conversationId && n.senderId === a.member._id)) {
                await notify(ctx, { workspaceId: a.workspace._id, recipientId: a.otherId, senderId: a.member._id, type: "voice_call", read: false, conversationId: a.room.conversationId })
            }
        }
        return { room: roomName((a.room.channelId ?? a.room.conversationId)!) }
    },
})

// Sent every ~25 seconds while someone is in the room. Tells the page to hang up when the month's minutes run out.
export const heartbeat = mutation({
    args: roomArgs,
    handler: async (ctx, args) => {
        const a = await access(ctx, args)
        if (!a) return { active: false as const }
        const now = Date.now()
        const row = (await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", a.member._id)).take(10)).find((p) => inRoom(p, a))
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
    args: roomArgs,
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId || (args.channelId ? args.conversationId : !args.conversationId)) return null
        const place = args.channelId ? await ctx.db.get(args.channelId) : await ctx.db.get(args.conversationId!)
        const member = place ? await findMember(ctx, place.workspaceId, userId) : null
        if (!member) return null
        const rows = (await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", member._id)).take(10))
            .filter((p) => (args.channelId ? p.channelId === args.channelId : p.conversationId === args.conversationId))
        await dropRows(ctx, rows, Date.now())
        return null
    },
})

// Used by the token route: only someone who has joined (and so passed the plan and room-size checks) gets a token.
export const authorizeRoom = query({
    args: { room: v.string() },
    handler: async (ctx, args) => {
        if (!args.room.startsWith("voice-")) return null
        const raw = args.room.slice(6)
        const channelId = ctx.db.normalizeId("channels", raw)
        const conversationId = channelId ? null : ctx.db.normalizeId("conversations", raw)
        if (!channelId && !conversationId) return null
        const a = await access(ctx, channelId ? { channelId } : { conversationId: conversationId! })
        if (!a) return null
        const row = (await ctx.db.query("voicePresence").withIndex("by_member_id", (q) => q.eq("memberId", a.member._id)).take(10)).find((p) => inRoom(p, a))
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
