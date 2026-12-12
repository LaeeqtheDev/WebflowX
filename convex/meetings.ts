import { isOn } from "./automations"
import { v } from "convex/values"
import { mutation, query, internalMutation, MutationCtx } from "./_generated/server"
import { Id, Doc } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import { logAudit } from "./audit"
import { notify } from "./notifications"
import { findMember } from "./access"
import { auth } from "./auth"
import { can, assert2fa } from "./permissions"
import { checkLimit, PLANS, getPlan } from "./limits"
import { MAX, text } from "./validate"
import { throttle } from "./rateLimit"
import { fire } from "./rules"
import { ConvexError } from "convex/values"
import { maybeAutoRun } from "./agents"


export const ONE_TO_ONE_MAX_MINUTES = 15
const EARLY_JOIN_MS = 10 * 60_000

// One-to-one calls are private to the two people in them; deleted meetings are gone for everyone.
const visibleTo = (meeting: Doc<"meetings">, member: Doc<"members">) =>
    !meeting.deletedAt && (member.role === "guest"
        // guests only see meetings they were invited to, never one-to-one calls
        ? meeting.kind !== "oneToOne" && (meeting.guestIds ?? []).includes(member._id)
        : meeting.kind !== "oneToOne" || meeting.createdBy === member._id || meeting.inviteeId === member._id)

// `guests: true` lets an invited guest through (joining, leaving, saving their part of the transcript); everything else is staff only.
const requireMeetingMember = async (ctx: MutationCtx, meetingId: Id<"meetings">, opts: { guests?: boolean } = {}) => {
    const userId = await auth.getUserId(ctx)
    if (!userId) throw new Error("Unauthorized")
    const meeting = await ctx.db.get(meetingId)
    if (!meeting) throw new Error("Meeting not found")
    const member = await findMember(ctx, meeting.workspaceId, userId)
    if (!member || (member.role === "guest" && !opts.guests)) throw new Error("Unauthorized")
    if (!visibleTo(meeting, member)) throw new Error("Meeting not found")
    return { meeting, member }
}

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
        if (member) await assert2fa(ctx, member)

        if (!member) return []

        const meetings = await ctx.db
            .query("meetings")
            .withIndex("by_workspace_id", (q) =>
                q.eq("workspaceId", args.workspaceId)
            )
            .order("desc")
            .take(200)

        const visible = meetings.filter((m) => visibleTo(m, member))
        return await Promise.all(visible.map(async (meeting) => {
            const creator = await ctx.db.get(meeting.createdBy)
            const creatorUser = creator ? await ctx.db.get(creator.userId) : null
            // guests don't see the join link or who else was invited
            const shown = member.role === "guest" ? { ...meeting, publicToken: undefined, guestIds: undefined } : meeting
            return { ...shown, creator: creator ? { ...creator, user: creatorUser } : null }
        }))
    }
})


// ---- Live call tracking -----------------------------------------------------

export const join = mutation({
    args: { id: v.id("meetings") },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id, { guests: true })
        if (meeting.endedAt) throw new ConvexError("This meeting has already ended")
        if (meeting.scheduledFor && Date.now() < meeting.scheduledFor - EARLY_JOIN_MS) {
            throw new ConvexError("This meeting hasn't started yet. You can join 10 minutes before it begins.")
        }
        if ((meeting.kicked ?? []).includes(member._id)) {
            throw new ConvexError("You were removed from this meeting by the host")
        }

        const user = await ctx.db.get(member.userId)
        const name = user?.name ?? "Guest"

        const active = new Set(meeting.activeMembers ?? [])
        active.add(member._id)
        const participants = new Set(meeting.participants ?? [])
        participants.add(name)

        await ctx.db.patch(args.id, {
            activeMembers: Array.from(active),
            participants: Array.from(participants),
        })
        return args.id
    }
})

// Called when someone leaves. Saves their part of the transcript and ends the meeting once the room is empty.
export const leave = mutation({
    args: {
        id: v.id("meetings"),
        transcript: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id, { guests: true })

        const body = (args.transcript ?? "").slice(0, 400_000)
        if (body.trim().length > 0) {
            await ctx.db.insert("meetingTranscripts", {
                meetingId: args.id,
                workspaceId: meeting.workspaceId,
                memberId: member._id,
                body,
            })
        }

        const remaining = (meeting.activeMembers ?? []).filter(m => m !== member._id)
        const ended = remaining.length === 0
        await ctx.db.patch(args.id, {
            activeMembers: remaining,
            ...(ended && !meeting.endedAt ? { endedAt: Date.now() } : {}),
        })
        if (ended && !meeting.endedAt) await fire(ctx, meeting.workspaceId, "meeting.ended", { meeting: meeting.title })
        return { ended: ended && !meeting.endedAt }
    }
})

// Admins or the person who started the meeting can close a call that got stuck open.
export const endForEveryone = mutation({
    args: { id: v.id("meetings") },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        if (meeting.createdBy !== member._id && !(await can(ctx, member, "moderateMeetings"))) {
            throw new ConvexError("Only the meeting host or a moderator can end it for everyone")
        }
        if (meeting.endedAt) return args.id
        await ctx.db.patch(args.id, { endedAt: Date.now(), activeMembers: [] })
        await fire(ctx, meeting.workspaceId, "meeting.ended", { meeting: meeting.title })
        return args.id
    }
})

// All participants' transcripts merged into one chronological text.
export const getTranscript = query({
    args: { id: v.id("meetings") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return ""
        const meeting = await ctx.db.get(args.id)
        if (!meeting) return ""
        const member = await findMember(ctx, meeting.workspaceId, userId)
        if (!member || !visibleTo(meeting, member)) return ""

        const rows = await ctx.db
            .query("meetingTranscripts")
            .withIndex("by_meeting_id", (q) => q.eq("meetingId", args.id))
            .take(300)

        const lines: { t: number; speaker: string; text: string }[] = []
        for (const row of rows) {
            for (const line of row.body.split("\n")) {
                const [t, speaker, ...rest] = line.split("\t")
                const time = Number(t)
                const text = rest.join(" ").trim()
                if (!Number.isFinite(time) || !text) continue
                lines.push({ t: time, speaker: speaker || "Speaker", text })
            }
        }
        lines.sort((a, b) => a.t - b.t)

        return lines
            .map(l => {
                const secs = Math.max(0, Math.round((l.t - meeting.startedAt) / 1000))
                const mm = String(Math.floor(secs / 60)).padStart(2, "0")
                const ss = String(secs % 60).padStart(2, "0")
                return `[${mm}:${ss}] ${l.speaker}: ${l.text}`
            })
            .join("\n")
    }
})

// Reserve one AI summary against the plan's monthly limit before calling the AI.
// auto=true is used for the automatic end-of-meeting summary and only fires once per meeting.
export const claimSummary = mutation({
    args: { id: v.id("meetings"), auto: v.optional(v.boolean()) },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)

        if (args.auto) {
            const existing = await ctx.db
                .query("aiSummaryLog")
                .withIndex("by_meeting_id", (q) => q.eq("meetingId", args.id))
                .first()
            if (existing) return { allowed: false as const, reason: "already_generated" as const }
        }

        const now = new Date()
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
        const used = await ctx.db
            .query("aiSummaryLog")
            .withIndex("by_workspace_id", (q) =>
                q.eq("workspaceId", meeting.workspaceId).gte("_creationTime", startOfMonth)
            )
            .take(2000)

        const { allowed, limit, plan } = await checkLimit(ctx, meeting.workspaceId, "aiSummaries", used.length)
        if (!allowed) {
            throw new ConvexError(`LIMIT_REACHED:aiSummaries:${limit}:${plan}`)
        }

        await ctx.db.insert("aiSummaryLog", {
            workspaceId: meeting.workspaceId,
            meetingId: args.id,
            memberId: member._id,
        })
        return { allowed: true as const }
    }
})

export const create = mutation({
    args: {
        workspaceId: v.id("workspaces"),
        title: v.string(),
        roomName: v.string(),
        // "oneToOne" needs inviteeId; any member can start one. A workspace meeting needs the startMeetings permission.
        kind: v.optional(v.union(v.literal("workspace"), v.literal("oneToOne"))),
        inviteeId: v.optional(v.id("members")),
        // plan the meeting for later instead of starting it now (workspace meetings only)
        scheduledFor: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new Error("Unauthorized")

        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) =>
                q.eq("workspaceId", args.workspaceId).eq("userId", userId)
            ).unique()
        if (member) await assert2fa(ctx, member)

        if (!member || member.role === "guest") throw new Error("Unauthorized")
        const kind = args.kind ?? "workspace"
        let invitee: Doc<"members"> | null = null
        if (kind === "oneToOne") {
            if (!args.inviteeId) throw new ConvexError("Choose who to call")
            invitee = await ctx.db.get(args.inviteeId)
            if (!invitee || invitee.workspaceId !== args.workspaceId || invitee.role === "guest") throw new ConvexError("That person can't be invited to a call")
            if (invitee._id === member._id) throw new ConvexError("You can't call yourself")
            if (args.scheduledFor) throw new ConvexError("One-to-one calls start right away. Schedule a workspace meeting instead.")
        } else if (!(await can(ctx, member, "startMeetings"))) {
            throw new ConvexError("Only moderators and admins can start or schedule workspace meetings")
        }
        await throttle(ctx, userId, "meeting-create", 10, 60 * 60_000, "starting meetings")
        // a one-to-one call is named after the two people, so both of them see the same title
        let title = ""
        if (invitee) {
            const [mine, theirs] = await Promise.all([ctx.db.get(member.userId), ctx.db.get(invitee.userId)])
            title = text(`${mine?.name ?? "Member"} & ${theirs?.name ?? "Member"}`, MAX.meetingTitle, "Meeting title", { required: true, collapse: true })
        } else {
            title = text(args.title, MAX.meetingTitle, "Meeting title", { required: true, collapse: true })
        }
        const roomName = text(args.roomName, MAX.roomName, "Room name", { required: true })

        const now = Date.now()
        if (args.scheduledFor !== undefined) {
            if (args.scheduledFor < now + 60_000) throw new ConvexError("Pick a time in the future")
            if (args.scheduledFor > now + 180 * 24 * 60 * 60_000) throw new ConvexError("Meetings can be scheduled up to 6 months ahead")
        }

        // Only workspace meetings count against the plan; one-to-one calls are short and have no cost to the plan.
        if (kind === "workspace") {
            const d = new Date(now)
            const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1).getTime()
            const existingMeetings = await ctx.db
                .query("meetings")
                .withIndex("by_workspace_started", (q) => q.eq("workspaceId", args.workspaceId).gte("startedAt", startOfMonth))
                .filter((q) => q.and(q.neq(q.field("kind"), "oneToOne"), q.neq(q.field("sample"), true)))
                .take(2000)
            const { allowed, limit, plan } = await checkLimit(ctx, args.workspaceId, "meetings", existingMeetings.length)
            if (!allowed) throw new ConvexError(`LIMIT_REACHED:meetings:${limit}:${plan}`)
        }

        const id = await ctx.db.insert("meetings", {
            workspaceId: args.workspaceId,
            title,
            roomName,
            createdBy: member._id,
            startedAt: args.scheduledFor ?? now,
            scheduledFor: args.scheduledFor,
            kind,
            inviteeId: invitee?._id,
            activeMembers: [],
        })
        // A one-to-one call ends itself at its time limit. This replaces a job that ran every minute, all day, for nobody.
        if (kind === "oneToOne") {
            const endsAt = Math.max(args.scheduledFor ?? now, now) + ONE_TO_ONE_MAX_MINUTES * 60_000 + 5_000
            await ctx.scheduler.runAt(endsAt, internal.meetings.endOverTime, {})
        }
        if (invitee) {
            await notify(ctx, {
                workspaceId: args.workspaceId, recipientId: invitee._id, senderId: member._id,
                type: "meeting_invite", read: false, body: title, meetingId: id,
            }, { email: false })
        }
        return id
    }
})

// Delete a meeting you started (or any, with the moderate-meetings permission). A live call must be ended first.
// The row is kept, empty and hidden, so the plan's monthly meeting count can't be reset by deleting.
export const remove = mutation({
    args: { id: v.id("meetings") },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        const isHost = meeting.createdBy === member._id
        if (!isHost && !(meeting.kind !== "oneToOne" && (await can(ctx, member, "moderateMeetings")))) {
            throw new ConvexError("Only the person who started this meeting or a moderator can delete it")
        }
        const notStarted = !!meeting.scheduledFor && meeting.scheduledFor > Date.now() && (meeting.activeMembers ?? []).length === 0
        if (!meeting.endedAt && !notStarted) throw new ConvexError("End the meeting before deleting it")
        for (const t of await ctx.db.query("meetingTranscripts").withIndex("by_meeting_id", (q) => q.eq("meetingId", args.id)).take(300)) {
            await ctx.db.delete(t._id)
        }
        await ctx.db.patch(args.id, { deletedAt: Date.now(), transcript: undefined, summary: undefined, participants: undefined, activeMembers: [], endedAt: meeting.endedAt ?? Date.now() })
        if (meeting.kind !== "oneToOne") {
            await logAudit(ctx, meeting.workspaceId, member._id, notStarted && !meeting.endedAt ? "meeting.cancel" : "meeting.delete", meeting.title)
        }
        return args.id
    },
})

export const end = mutation({
    args: {
        id: v.id("meetings"),
        participants: v.optional(v.array(v.string())),
    },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        if (meeting.createdBy !== member._id && !(await can(ctx, member, "moderateMeetings"))) {
            throw new ConvexError("Only the meeting host or a moderator can end it")
        }
        if (meeting.endedAt) return args.id

        await ctx.db.patch(args.id, {
            endedAt: Date.now(),
            participants: args.participants?.slice(0, 200).map((n) => n.slice(0, 80)),
        })

        return args.id
    }
})

export const saveSummary = mutation({
    args: {
        id: v.id("meetings"),
        summary: v.string(),
        transcript: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        // the host, moderators, and whoever claimed an AI summary credit for this meeting may write the summary
        let allowed = meeting.createdBy === member._id || (await can(ctx, member, "moderateMeetings"))
        if (!allowed) {
            const claims = await ctx.db
                .query("aiSummaryLog")
                .withIndex("by_meeting_id", (q) => q.eq("meetingId", args.id))
                .take(50)
            allowed = claims.some((c) => c.memberId === member._id)
        }
        if (!allowed) throw new ConvexError("Only the meeting host or the person who generated the summary can save it")
        if (args.summary.length > MAX.summary) throw new ConvexError("That summary is too long")
        if (args.transcript && args.transcript.length > MAX.transcript) throw new ConvexError("That transcript is too long")
        await ctx.db.patch(args.id, {
            summary: args.summary,
            transcript: args.transcript,
        })
        // a fresh AI summary sets the follow-up agent off (once per meeting, if the workspace has it on)
        await maybeAutoRun(ctx, { ...meeting, summary: args.summary }, member)
        await ctx.scheduler.runAfter(0, internal.knowledge.refresh, { kind: "meeting", id: args.id })
        // Decisions log (an automation admins can switch off): pull out what was decided
        if (meeting.kind !== "oneToOne" && !meeting.sample && args.summary.trim().length > 40 && (await isOn(ctx, meeting.workspaceId, "decisionsLog"))) {
            await ctx.scheduler.runAfter(0, internal.decisions.extract, { meetingId: args.id })
        }
        return args.id
    }
})

// Used by the /api/livekit route: only members of the meeting's workspace get a token,
// and only for meetings that are still running. Identity is derived server-side.
export const authorizeRoom = query({
    args: { roomName: v.string() },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return null
        const meeting = await ctx.db
            .query("meetings")
            .withIndex("by_room_name", (q) => q.eq("roomName", args.roomName))
            .first()
        if (!meeting || meeting.endedAt) return null
        const member = await findMember(ctx, meeting.workspaceId, userId)
        if (!member || !visibleTo(meeting, member)) return null
        if ((meeting.kicked ?? []).includes(member._id)) return null
        if (meeting.scheduledFor && Date.now() < meeting.scheduledFor - EARLY_JOIN_MS) return null
        const user = await ctx.db.get(userId)
        const oneToOne = meeting.kind === "oneToOne"

        // Video is billed by the participant-minute, so the plan caps how long one call runs and how many
        // people are in it. Both are checked here, on the server, because this is where the token comes from.
        const plan = PLANS[getPlan((await ctx.db.get(meeting.workspaceId))?.plan)]
        const already = (meeting.activeMembers ?? []).includes(member._id)
        if (!already && !oneToOne && (meeting.activeMembers ?? []).length >= plan.meetingPeople) return null
        const elapsedMin = Math.max(0, Math.round((Date.now() - meeting.startedAt) / 60_000))
        const minutesLeft = oneToOne ? 15 : Math.max(0, plan.meetingMinutes - elapsedMin)
        if (minutesLeft <= 0) return null

        return {
            meetingId: meeting._id,
            oneToOne,
            host: meeting.createdBy === member._id || (!oneToOne && (await can(ctx, member, "moderateMeetings"))),
            identity: member._id as string,
            name: user?.name ?? user?.email ?? "Member",
            minutesLeft,
            capMinutes: plan.meetingMinutes,
            maxPeople: plan.meetingPeople,
        }
    },
})

// The host (or a meeting moderator) chooses which workspace guests, e.g. clients, can see and join this meeting.
export const setGuests = mutation({
    args: { id: v.id("meetings"), guestIds: v.array(v.id("members")) },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        if (meeting.kind === "oneToOne") throw new ConvexError("Guests can't join one-to-one calls")
        if (meeting.createdBy !== member._id && !(await can(ctx, member, "moderateMeetings"))) throw new ConvexError("Only the host can invite guests")
        const ids = [...new Set(args.guestIds)]
        if (ids.length > 25) throw new ConvexError("A meeting can have up to 25 guests")
        for (const id of ids) {
            const g = await ctx.db.get(id)
            if (!g || g.workspaceId !== meeting.workspaceId || g.role !== "guest") throw new ConvexError("Only guests of this workspace can be invited")
        }
        const before = new Set(meeting.guestIds ?? [])
        await ctx.db.patch(meeting._id, { guestIds: ids })
        for (const id of ids.filter((x) => !before.has(x))) {
            await notify(ctx, {
                workspaceId: meeting.workspaceId, recipientId: id, senderId: member._id,
                type: "meeting_invite", read: false, body: meeting.title, meetingId: meeting._id,
            }, { email: false })
        }
        return null
    },
})

// A join link for people who don't have an account. Only the host or a moderator can switch it on or off.
// Turning it off (or the meeting ending) stops the link from working.
const newToken = () => {
    const bytes = new Uint8Array(18)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 56]).join("")
}

export const setPublicLink = mutation({
    args: { id: v.id("meetings"), enabled: v.boolean() },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        if (meeting.kind === "oneToOne") throw new ConvexError("One-to-one calls can't have a join link")
        if (meeting.endedAt) throw new ConvexError("This meeting has already ended")
        if (meeting.createdBy !== member._id && !(await can(ctx, member, "moderateMeetings"))) throw new ConvexError("Only the host can share a join link")
        const token = args.enabled ? meeting.publicToken ?? newToken() : undefined
        await ctx.db.patch(meeting._id, { publicToken: token })
        await logAudit(ctx, meeting.workspaceId, member._id, args.enabled ? "meeting.link_on" : "meeting.link_off", meeting.title)
        return token ?? null
    },
})

// What the public join page (and the guest token route) may know: the title, and whether the call is open now.
export const publicInfo = query({
    args: { token: v.string() },
    handler: async (ctx, args) => {
        if (args.token.length < 16 || args.token.length > 64) return null
        const meeting = await ctx.db.query("meetings").withIndex("by_public_token", (q) => q.eq("publicToken", args.token)).first()
        if (!meeting || meeting.deletedAt || meeting.kind === "oneToOne") return null
        const workspace = await ctx.db.get(meeting.workspaceId)
        const early = !!meeting.scheduledFor && Date.now() < meeting.scheduledFor - EARLY_JOIN_MS
        return {
            title: meeting.title,
            workspace: workspace?.name ?? "WebflowX",
            status: meeting.endedAt ? ("ended" as const) : early ? ("early" as const) : ("open" as const),
            startsAt: meeting.scheduledFor ?? null,
            roomName: meeting.endedAt || early ? null : meeting.roomName,
        }
    },
})

// Host removes someone from the call. The /api/livekit/moderate route then drops them from the room.
export const kickMember = mutation({
    args: { id: v.id("meetings"), memberId: v.id("members") },
    handler: async (ctx, args) => {
        const { meeting, member } = await requireMeetingMember(ctx, args.id)
        if (meeting.createdBy !== member._id && !(await can(ctx, member, "moderateMeetings"))) {
            throw new ConvexError("Only the meeting host or a moderator can remove people")
        }
        if (args.memberId === member._id) throw new ConvexError("You can't remove yourself")
        if (args.memberId === meeting.createdBy) throw new ConvexError("You can't remove the person who started the meeting")
        const targetMember = await ctx.db.get(args.memberId)
        if (targetMember?.role === "admin" && member.role !== "admin") {
            throw new ConvexError("You can't remove an admin from a meeting")
        }
        const target = await ctx.db.get(args.memberId)
        if (!target || target.workspaceId !== meeting.workspaceId) throw new ConvexError("Member not found")

        const kicked = new Set(meeting.kicked ?? [])
        kicked.add(args.memberId)
        await ctx.db.patch(args.id, {
            kicked: Array.from(kicked),
            activeMembers: (meeting.activeMembers ?? []).filter((m) => m !== args.memberId),
        })
        return args.id
    },
})

// AI summary credits: /api/ai-summary refuses to run unless the caller has just claimed one,
// so the monthly plan limit is enforced on the server and not only in the browser.
const CLAIM_TTL_MS = 15 * 60 * 1000

export const hasSummaryClaim = query({
    args: { id: v.id("meetings") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return false
        const meeting = await ctx.db.get(args.id)
        if (!meeting) return false
        const member = await findMember(ctx, meeting.workspaceId, userId)
        if (!member || member.role === "guest" || !visibleTo(meeting, member)) return false
        const rows = await ctx.db
            .query("aiSummaryLog")
            .withIndex("by_meeting_id", (q) => q.eq("meetingId", args.id))
            .order("desc")
            .take(10)
        return rows.some(
            (r) => r.memberId === member._id && !r.consumed && Date.now() - r._creationTime < CLAIM_TTL_MS
        )
    },
})

export const consumeSummaryClaim = mutation({
    args: { id: v.id("meetings") },
    handler: async (ctx, args) => {
        const { member } = await requireMeetingMember(ctx, args.id)
        const rows = await ctx.db
            .query("aiSummaryLog")
            .withIndex("by_meeting_id", (q) => q.eq("meetingId", args.id))
            .order("desc")
            .take(10)
        const row = rows.find(
            (r) => r.memberId === member._id && !r.consumed && Date.now() - r._creationTime < CLAIM_TTL_MS
        )
        if (row) await ctx.db.patch(row._id, { consumed: true })
        return !!row
    },
})

// Hourly: close calls that have been "live" for 12h+ (everyone closed the tab without leaving).
export const endStale = internalMutation({
    args: {},
    handler: async (ctx) => {
        const cutoff = Date.now() - 12 * 60 * 60 * 1000
        const stale = await ctx.db
            .query("meetings")
            .withIndex("by_ended_started", (q) => q.eq("endedAt", undefined).lt("startedAt", cutoff))
            .take(100)
        for (const m of stale) {
            await ctx.db.patch(m._id, { endedAt: Date.now(), activeMembers: [] })
        }
        return stale.length
    },
})

// One-to-one calls stop at 15 minutes, even if someone kept the tab open. Scheduled when the call is created, with an hourly sweep as a safety net.
export const endOverTime = internalMutation({
    args: {},
    handler: async (ctx) => {
        const cutoff = Date.now() - ONE_TO_ONE_MAX_MINUTES * 60_000
        const live = await ctx.db
            .query("meetings")
            .withIndex("by_ended_started", (q) => q.eq("endedAt", undefined).lt("startedAt", cutoff))
            .take(200)
        let n = 0
        for (const m of live) {
            if (m.kind !== "oneToOne") continue
            await ctx.db.patch(m._id, { endedAt: Date.now(), activeMembers: [] })
            n++
        }
        return n
    },
})

// ---------- live transcription allowance ----------
// Deepgram bills us per minute of audio, so every short-lived credential the browser asks for counts its
// own lifetime (5 minutes) against the workspace's monthly allowance. Checked here, never in the browser.
const TRANSCRIPT_GRANT_MINUTES = 5
const txMonth = (t = Date.now()) => new Date(t).toISOString().slice(0, 7)

export const claimTranscriptMinutes = mutation({
    args: { roomName: v.string() },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return { allowed: false as const, reason: "auth" as const }
        const meeting = await ctx.db.query("meetings").withIndex("by_room_name", (q) => q.eq("roomName", args.roomName)).first()
        if (!meeting || meeting.endedAt) return { allowed: false as const, reason: "auth" as const }
        const member = await findMember(ctx, meeting.workspaceId, userId)
        if (!member || !visibleTo(meeting, member)) return { allowed: false as const, reason: "auth" as const }

        const workspace = await ctx.db.get(meeting.workspaceId)
        const plan = getPlan(workspace?.plan)
        const cap = PLANS[plan].transcriptMinutes
        const month = txMonth()
        const row = await ctx.db.query("transcriptUsage").withIndex("by_workspace_month", (q) => q.eq("workspaceId", meeting.workspaceId).eq("month", month)).unique()
        const used = row?.minutes ?? 0
        if (used >= cap) return { allowed: false as const, reason: "limit" as const, cap, plan }

        if (row) await ctx.db.patch(row._id, { minutes: used + TRANSCRIPT_GRANT_MINUTES })
        else await ctx.db.insert("transcriptUsage", { workspaceId: meeting.workspaceId, month, minutes: TRANSCRIPT_GRANT_MINUTES })
        return { allowed: true as const, minutesLeft: Math.max(0, cap - used - TRANSCRIPT_GRANT_MINUTES), cap, plan }
    },
})
