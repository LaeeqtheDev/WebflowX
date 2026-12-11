// Workspace insights for owners and admins: what the activity says about how the team works, not how much of the plan is used.
// Counts and names only: direct messages are never read, and message text is never returned. Reads are capped, so a very
// busy workspace shows "at least" figures instead of slowing down.
import { v } from "convex/values"
import { query } from "./_generated/server"
import { isAdmin, signedInMember } from "./agents"
import { weekOf, MIN_ANSWERS } from "./teamApps"

const DAY = 24 * 60 * 60_000
const RANGES = [7, 30, 90]
const CAP = 5_000

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10)

export const get = query({
    args: { workspaceId: v.id("workspaces"), days: v.optional(v.number()) },
    handler: async (ctx, args) => {
        const member = await signedInMember(ctx, args.workspaceId).catch(() => null)
        if (!member) return null
        if (!(await isAdmin(ctx, member))) return { allowed: false as const }
        const workspace = await ctx.db.get(args.workspaceId)
        if (!workspace) return null

        const now = Date.now()
        const DAYS = RANGES.includes(args.days ?? 30) ? (args.days ?? 30) : 30
        const since = now - DAYS * DAY
        const before = since - DAYS * DAY // the period just before, for the up/down arrows
        const dayList: string[] = []
        for (let i = DAYS - 1; i >= 0; i--) dayList.push(dayKey(now - i * DAY))
        const series = new Map(dayList.map((d) => [d, { day: d, created: 0, finished: 0, messages: 0 }]))

        // when people talk: 7 days x 24 hours (UTC), rotated to the viewer's clock in the browser
        const hours = new Array<number>(168).fill(0)
        const perChannel = new Map<string, number>()
        const perMember = new Map<string, number>()
        let messages = 0, prevMessages = 0
        const msgRows = await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId).gte("_creationTime", before)).order("desc").take(CAP + 1)
        for (const m of msgRows.slice(0, CAP)) {
            if (!m.channelId || m.agent || m.integrationName) continue
            if (m._creationTime < since) { prevMessages++; continue }
            messages++
            const ms = series.get(dayKey(m._creationTime)); if (ms) ms.messages++
            const d = new Date(m._creationTime)
            hours[d.getUTCDay() * 24 + d.getUTCHours()]++
            perChannel.set(m.channelId, (perChannel.get(m.channelId) ?? 0) + 1)
            perMember.set(m.memberId, (perMember.get(m.memberId) ?? 0) + 1)
        }

        const taskRows = await ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(CAP + 1)
        const open = new Map<string, { open: number; late: number }>()
        let unassigned = 0, overdue = 0, created = 0, finished = 0, prevFinished = 0, spent = 0, withDue = 0, onTime = 0
        const late: { title: string; dueDate: number; assigneeId?: string }[] = []
        const doneBy = new Set<string>()
        for (const t of taskRows.slice(0, CAP)) {
            const finishedAt = t.updatedAt ?? t._creationTime
            if (t._creationTime >= since) { created++; const s = series.get(dayKey(t._creationTime)); if (s) s.created++ }
            if (t.status === "done") {
                if (finishedAt >= since) {
                    finished++
                    const s = series.get(dayKey(finishedAt)); if (s) s.finished++
                    spent += Math.max(0, finishedAt - t._creationTime)
                    if (t.dueDate) { withDue++; if (finishedAt <= t.dueDate + DAY) onTime++ }
                    if (t.assigneeId) doneBy.add(t.assigneeId)
                } else if (finishedAt >= before) prevFinished++
                continue
            }
            const isLate = !!t.dueDate && t.dueDate < now
            if (isLate) { overdue++; late.push({ title: t.title, dueDate: t.dueDate!, assigneeId: t.assigneeId }) }
            if (!t.assigneeId) { unassigned++; continue }
            const row = open.get(t.assigneeId) ?? { open: 0, late: 0 }
            row.open++; if (isLate) row.late++
            open.set(t.assigneeId, row)
        }

        const nameOf = async (id: string) => {
            const m = await ctx.db.get(id as typeof member._id)
            const u = m ? await ctx.db.get(m.userId) : null
            return u?.name ?? "Former member"
        }
        const workload = await Promise.all([...open.entries()].sort((a, b) => b[1].open - a[1].open).slice(0, 6).map(async ([id, r]) => ({ name: await nameOf(id), open: r.open, late: r.late })))
        const overdueList = await Promise.all(late.sort((a, b) => a.dueDate - b.dueDate).slice(0, 5).map(async (t) => ({
            title: t.title.slice(0, 120), daysLate: Math.max(1, Math.floor((now - t.dueDate) / DAY)), who: t.assigneeId ? await nameOf(t.assigneeId) : null,
        })))

        const channels = await ctx.db.query("channels").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId)).take(300)
        const publicChannels = channels.filter((c) => !c.isPrivate)
        const busiest = publicChannels.map((c) => ({ name: c.name, count: perChannel.get(c._id) ?? 0 })).sort((a, b) => b.count - a.count).slice(0, 5).filter((c) => c.count > 0)
        const quiet = publicChannels.filter((c) => !perChannel.get(c._id)).map((c) => c.name).slice(0, 6)

        const meetingRows = await ctx.db.query("meetings").withIndex("by_workspace_started", (q) => q.eq("workspaceId", args.workspaceId).gte("startedAt", since)).take(1_000)
        let meetings = 0, meetingMinutes = 0
        for (const m of meetingRows) {
            if (m.sample || m.deletedAt || (m.scheduledFor && !m.endedAt)) continue
            meetings++
            if (m.endedAt) meetingMinutes += Math.max(0, Math.round((m.endedAt - m.startedAt) / 60_000))
        }

        const members = (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId)).take(2_001)).filter((m) => m.role !== "guest")
        // only current, non-guest members count as active, so the share can never go over 100%
        const ids = new Set(members.map((m) => m._id as string))
        const active = new Set<string>([...perMember.keys(), ...doneBy].filter((id) => ids.has(id)))
        const silent = members.filter((m) => !active.has(m._id)).length

        // optional apps: only mentioned when switched on and enough people answered
        let pulse: { average: number; previous: number | null; answers: number } | null = null
        if ((workspace.apps ?? []).includes("pulse")) {
            const avg = async (w: string) => {
                const rows = await ctx.db.query("pulses").withIndex("by_workspace_week", (q) => q.eq("workspaceId", args.workspaceId).eq("week", w)).take(2000)
                return rows.length >= MIN_ANSWERS ? { average: Math.round((rows.reduce((n, r) => n + r.score, 0) / rows.length) * 10) / 10, answers: rows.length } : null
            }
            const mine = await avg(weekOf(now))
            const last = await avg(weekOf(now - 7 * DAY))
            const cur = mine ?? last
            if (cur) pulse = { average: cur.average, answers: cur.answers, previous: mine && last ? last.average : null }
        }

        return {
            allowed: true as const,
            days: DAYS,
            series: dayList.map((d) => series.get(d)!),
            hours,
            flow: { created, finished, prevFinished, avgDaysToFinish: finished ? Math.round((spent / finished / DAY) * 10) / 10 : null, onTimeRate: withDue ? Math.round((onTime / withDue) * 100) : null, withDue, overdue },
            messages: { now: messages, before: prevMessages },
            workload,
            unassigned,
            overdueList,
            channels: { busiest, quiet },
            people: { active: active.size, total: members.length, silent },
            meetings: { count: meetings, minutes: meetingMinutes },
            pulse,
            capped: msgRows.length > CAP || taskRows.length > CAP,
        }
    },
})
