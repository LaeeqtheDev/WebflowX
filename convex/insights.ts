// Workspace insights for owners and admins: how the team is actually using the workspace over the last 30 days.
// Counts only: direct messages are never read, and message text is never returned. Reads are capped, so a very busy
// workspace shows "at least" figures instead of slowing down.
import { v } from "convex/values"
import { query } from "./_generated/server"
import { isAdmin, signedInMember } from "./agents"
import { PLANS, agentRunLimit, getPlan } from "./limits"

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
        const days: string[] = []
        for (let i = DAYS - 1; i >= 0; i--) days.push(dayKey(now - i * DAY))
        const series = new Map(days.map((d) => [d, { day: d, messages: 0, tasksCreated: 0, tasksDone: 0 }]))

        // channel messages written by people (not bots, agents or DMs)
        const msgRows = await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId).gte("_creationTime", before)).order("desc").take(CAP + 1)
        const msgCapped = msgRows.length > CAP
        const perMember = new Map<string, number>()
        let messages = 0, prevMessages = 0
        for (const m of msgRows.slice(0, CAP)) {
            if (!m.channelId || m.agent || m.integrationName) continue
            if (m._creationTime < since) { prevMessages++; continue }
            messages++
            const s = series.get(dayKey(m._creationTime)); if (s) s.messages++
            perMember.set(m.memberId, (perMember.get(m.memberId) ?? 0) + 1)
        }

        const taskRows = await ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(CAP + 1)
        const taskCapped = taskRows.length > CAP
        const status = { backlog: 0, todo: 0, in_progress: 0, in_review: 0, done: 0 }
        let created = 0, done = 0, overdue = 0, prevCreated = 0, prevDone = 0
        const late: { title: string; dueDate: number; assigneeId?: string }[] = []
        const doneBy = new Map<string, number>()
        for (const t of taskRows.slice(0, CAP)) {
            status[t.status]++
            if (t._creationTime < since && t._creationTime >= before) prevCreated++
            if (t._creationTime >= since) { created++; const s = series.get(dayKey(t._creationTime)); if (s) s.tasksCreated++ }
            const finishedAt = t.updatedAt ?? t._creationTime
            if (t.status === "done" && finishedAt < since && finishedAt >= before) prevDone++
            if (t.status === "done" && finishedAt >= since) {
                done++
                const s = series.get(dayKey(finishedAt)); if (s) s.tasksDone++
                if (t.assigneeId) doneBy.set(t.assigneeId, (doneBy.get(t.assigneeId) ?? 0) + 1)
            }
            if (t.status !== "done" && t.dueDate && t.dueDate < now) { overdue++; late.push({ title: t.title, dueDate: t.dueDate, assigneeId: t.assigneeId }) }
        }

        const meetingRows = await ctx.db.query("meetings").withIndex("by_workspace_started", (q) => q.eq("workspaceId", args.workspaceId).gte("startedAt", since)).take(1_000)
        let meetings = 0, meetingMinutes = 0
        for (const m of meetingRows) {
            if (m.sample || m.deletedAt || (m.scheduledFor && !m.endedAt)) continue
            meetings++
            if (m.endedAt) meetingMinutes += Math.max(0, Math.round((m.endedAt - m.startedAt) / 60_000))
        }

        const active = new Set<string>([...perMember.keys(), ...doneBy.keys()])
        const names = async (counts: Map<string, number>) => {
            const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
            return await Promise.all(top.map(async ([id, count]) => {
                const m = await ctx.db.get(id as typeof member._id)
                const u = m ? await ctx.db.get(m.userId) : null
                return { name: u?.name ?? "Former member", count }
            }))
        }

        const overdueList = await Promise.all(late.sort((a, b) => a.dueDate - b.dueDate).slice(0, 6).map(async (t) => {
            const m = t.assigneeId ? await ctx.db.get(t.assigneeId as typeof member._id) : null
            const u = m ? await ctx.db.get(m.userId) : null
            return { title: t.title.slice(0, 120), daysLate: Math.max(1, Math.floor((now - t.dueDate) / DAY)), who: u?.name ?? null }
        }))
        const plan = getPlan(workspace.plan)
        const month = new Date(now).toISOString().slice(0, 7)
        const voice = await ctx.db.query("voiceUsage").withIndex("by_workspace_month", (q) => q.eq("workspaceId", args.workspaceId).eq("month", month)).unique()
        const startOfMonth = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime()
        const runs = (await ctx.db.query("agentRuns").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId).gte("_creationTime", startOfMonth)).take(1_200)).filter((r) => !r.sample).length
        const memberCount = (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId)).take(2_001)).filter((m) => m.role !== "guest").length

        return {
            allowed: true as const,
            days: DAYS,
            series: days.map((d) => series.get(d)!),
            before: { messages: prevMessages, tasksCreated: prevCreated, tasksDone: prevDone },
            overdueList,
            totals: { messages, tasksCreated: created, tasksDone: done, overdue, meetings, meetingMinutes, activePeople: active.size, people: memberCount },
            status,
            topTalkers: await names(perMember),
            topFinishers: await names(doneBy),
            capped: msgCapped || taskCapped,
            usage: {
                voiceMinutes: { used: Math.floor((voice?.seconds ?? 0) / 60), limit: PLANS[plan].voiceMinutes },
                agentRuns: { used: runs, limit: (await agentRunLimit(ctx, args.workspaceId)).limit },
            },
            plan,
        }
    },
})
