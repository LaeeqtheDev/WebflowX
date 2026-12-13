// Repeating tasks: "every Monday, send the invoice". Each run creates an ordinary task (with its checklist) for the
// team; missed runs are not made up later, so a long outage never floods anyone with copies.
import { v, ConvexError } from "convex/values"
import { internalMutation, mutation, query } from "./_generated/server"
import { Id } from "./_generated/dataModel"
import { requireActor, hasPermission } from "./permissions"
import { checkLimit } from "./limits"
import { notify } from "./notifications"
import { fire } from "./rules"
import { text, MAX } from "./validate"

const HOUR = 60 * 60_000
const DAY = 24 * HOUR
const everyV = v.union(v.literal("day"), v.literal("week"), v.literal("month"))
const priorityV = v.union(v.literal("urgent"), v.literal("high"), v.literal("medium"), v.literal("low"))
export const MAX_CHECKLIST = 30

type Every = "day" | "week" | "month"

// The next time after `after` that matches the schedule, in UTC. Kept for rules saved before we
// recorded a timezone, where the hour was converted to UTC once and then drifted with the clocks.
export const nextRun = (every: Every, hourUTC: number, weekday: number | undefined, dayOfMonth: number | undefined, after: number) => {
    const d = new Date(after)
    d.setUTCMinutes(0, 0, 0)
    d.setUTCHours(hourUTC)
    for (let i = 0; i < 400; i++) {
        const t = d.getTime() + i * DAY
        const day = new Date(t)
        if (t <= after) continue
        if (every === "day") return t
        if (every === "week" && day.getUTCDay() === (weekday ?? 1)) return t
        if (every === "month" && day.getUTCDate() === (dayOfMonth ?? 1)) return t
    }
    return after + 7 * DAY
}

// --- Schedules that keep their hour when the clocks change -------------------------------------
//
// A rule saved as "9am UTC" is 9am in London in winter and 10am in summer. Storing the person's
// timezone and the hour they picked means we work out the instant afresh each time, so "every
// Monday at 9" stays 9 all year, wherever they are.

const zoned = (t: number, tz: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz, hour12: false,
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(t))
    const at = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
    return { y: at("year"), m: at("month"), d: at("day"), hour: at("hour") % 24, minute: at("minute"), second: at("second") }
}

/** How far ahead of UTC the zone is at that instant, in milliseconds. */
const offsetAt = (t: number, tz: string) => {
    const p = zoned(t, tz)
    return Date.UTC(p.y, p.m - 1, p.d, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000
}

/** The instant when the clock in `tz` reads this date at this hour. Two passes settle a clock change. */
const rawInstantOf = (y: number, m: number, d: number, hour: number, tz: string) => {
    const wall = Date.UTC(y, m - 1, d, hour)
    let t = wall
    for (let i = 0; i < 2; i++) t = wall - offsetAt(t, tz)
    return t
}

/**
 * The same, but honest about the hour that does not exist.
 *
 * On the morning the clocks go forward, 02:00 never happens in New York: the clock jumps 01:59 to
 * 03:00. Asking for it would otherwise settle on 01:00, an hour EARLY, which is the one direction a
 * reminder must never go. When the hour we asked for is not the hour the clock reads, we take the
 * first hour that day which does exist, so the task runs at 03:00 instead. Returns null if the day
 * has no such hour at all, which no real zone does.
 */
const instantOf = (y: number, m: number, d: number, hour: number, tz: string): number | null => {
    const first = rawInstantOf(y, m, d, hour, tz)
    const reads = zoned(first, tz)
    if (reads.hour === hour && reads.d === d) return first
    for (let h = hour + 1; h < 24; h++) {
        const alt = rawInstantOf(y, m, d, h, tz)
        const r = zoned(alt, tz)
        if (r.hour === h && r.d === d) return alt
    }
    return null
}

/**
 * The next run in a real timezone, or null when the zone cannot be used at all - an unknown name, or
 * a runtime without timezone data. Null means "fall back", and the caller falls back using the hour
 * that was stored in UTC, never this local hour, which would otherwise fire hours out.
 */
export const nextRunIn = (every: Every, hour: number, weekday: number | undefined, dayOfMonth: number | undefined, tz: string, after: number): number | null => {
    try {
        // a stored day out of range would never match, leaving the rule firing every seven days at the
        // tick time instead of on its day, so fall back to the same defaults the UTC path uses
        const onDay = weekday !== undefined && weekday >= 0 && weekday <= 6 ? weekday : 1
        const onDate = dayOfMonth !== undefined && dayOfMonth >= 1 && dayOfMonth <= 31 ? dayOfMonth : 1
        const here = zoned(after, tz)
        if (!here.y) return null
        const calendar = Date.UTC(here.y, here.m - 1, here.d)
        for (let i = 0; i < 400; i++) {
            const day = new Date(calendar + i * DAY)
            const t = instantOf(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hour, tz)
            if (t === null || t <= after) continue
            if (every === "day") return t
            if (every === "week" && day.getUTCDay() === onDay) return t
            if (every === "month" && day.getUTCDate() === onDate) return t
        }
        return after + 7 * DAY
    } catch {
        return null
    }
}

/** Works out when a rule next fires, using its timezone when it has one. */
type Schedule = {
    every: Every; hourUTC: number; weekday?: number; dayOfMonth?: number
    timeZone?: string; localHour?: number; localWeekday?: number; localDayOfMonth?: number
}
export const nextRunOf = (r: Schedule, after: number) => {
    if (r.timeZone) {
        const t = nextRunIn(r.every, r.localHour ?? r.hourUTC, r.localWeekday ?? r.weekday, r.localDayOfMonth ?? r.dayOfMonth, r.timeZone, after)
        if (t !== null) return t
    }
    // No usable timezone: the UTC hour it was saved with is the only figure that still means anything.
    return nextRun(r.every, r.hourUTC, r.weekday, r.dayOfMonth, after)
}

export const cleanChecklist = (items: string[] | undefined) => {
    const out = (items ?? []).map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean)
    if (out.length > MAX_CHECKLIST) throw new ConvexError(`A checklist can have up to ${MAX_CHECKLIST} items`)
    if (out.some((s) => s.length > 120)) throw new ConvexError("Each checklist item can be up to 120 characters")
    return out
}

export const list = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const a = await requireActor(ctx, args.workspaceId).catch(() => null)
        if (!a || a.member.role === "guest") return null
        const rows = await ctx.db.query("recurringTasks").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(200)
        const rules = await Promise.all(rows.map(async (r) => {
            const m = r.assigneeId ? await ctx.db.get(r.assigneeId) : null
            const u = m ? await ctx.db.get(m.userId) : null
            return { _id: r._id, title: r.title, every: r.every, weekday: r.weekday ?? null, dayOfMonth: r.dayOfMonth ?? null, hourUTC: r.hourUTC, timeZone: r.timeZone ?? null, localHour: r.localHour ?? null, localWeekday: r.localWeekday ?? null, localDayOfMonth: r.localDayOfMonth ?? null, priority: r.priority, assigneeId: r.assigneeId ?? null, assigneeName: u?.name ?? null, checklist: r.checklist ?? [], nextRunAt: r.nextRunAt, enabled: r.enabled }
        }))
        const { limit } = await checkLimit(ctx, args.workspaceId, "recurring", rows.length)
        return { canManage: hasPermission(a.workspace, a.member, "manageContent"), rules, limit }
    },
})

export const save = mutation({
    args: {
        workspaceId: v.id("workspaces"), id: v.optional(v.id("recurringTasks")),
        title: v.string(), every: everyV, hourUTC: v.number(), weekday: v.optional(v.number()), dayOfMonth: v.optional(v.number()),
        // what the person picked on their own clock, and where that clock is: keeps the hour through a clock change
        timeZone: v.optional(v.string()), localHour: v.optional(v.number()), localWeekday: v.optional(v.number()), localDayOfMonth: v.optional(v.number()),
        priority: priorityV, assigneeId: v.optional(v.id("members")), checklist: v.optional(v.array(v.string())), enabled: v.boolean(),
    },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!hasPermission(workspace, member, "manageContent")) throw new ConvexError("Only the owner and admins can set up repeating tasks")
        const title = text(args.title, MAX.taskTitle, "Task title", { required: true, collapse: true })
        if (!Number.isInteger(args.hourUTC) || args.hourUTC < 0 || args.hourUTC > 23) throw new ConvexError("Pick a time of day")
        if (args.every === "week" && !(Number.isInteger(args.weekday) && args.weekday! >= 0 && args.weekday! <= 6)) throw new ConvexError("Pick a day of the week")
        if (args.every === "month" && !(Number.isInteger(args.dayOfMonth) && args.dayOfMonth! >= 1 && args.dayOfMonth! <= 28)) throw new ConvexError("Pick a day from 1 to 28")
        if (args.assigneeId) {
            const m = await ctx.db.get(args.assigneeId)
            if (!m || m.workspaceId !== args.workspaceId || m.role === "guest") throw new ConvexError("Assignee is not in this workspace")
        }
        const localHour = args.localHour
        if (localHour !== undefined && (!Number.isInteger(localHour) || localHour < 0 || localHour > 23)) throw new ConvexError("Pick a time of day")
        if (args.localWeekday !== undefined && (!Number.isInteger(args.localWeekday) || args.localWeekday < 0 || args.localWeekday > 6)) throw new ConvexError("Pick a day of the week")
        if (args.localDayOfMonth !== undefined && (!Number.isInteger(args.localDayOfMonth) || args.localDayOfMonth < 1 || args.localDayOfMonth > 31)) throw new ConvexError("Pick a day of the month")
        const timeZone = text(args.timeZone ?? "", 64, "Time zone", { collapse: true }) || undefined
        const fields = {
            title, every: args.every, hourUTC: args.hourUTC,
            weekday: args.every === "week" ? args.weekday : undefined, dayOfMonth: args.every === "month" ? args.dayOfMonth : undefined,
            timeZone,
            localHour: timeZone ? localHour ?? args.hourUTC : undefined,
            localWeekday: timeZone && args.every === "week" ? args.localWeekday ?? args.weekday : undefined,
            localDayOfMonth: timeZone && args.every === "month" ? args.localDayOfMonth ?? args.dayOfMonth : undefined,
            priority: args.priority, assigneeId: args.assigneeId, checklist: cleanChecklist(args.checklist), enabled: args.enabled,
        }
        const withNext = { ...fields, nextRunAt: nextRunOf(fields, Date.now()) }
        if (args.id) {
            const row = await ctx.db.get(args.id)
            if (!row || row.workspaceId !== args.workspaceId) throw new ConvexError("Not found")
            await ctx.db.patch(args.id, withNext)
            return args.id
        }
        const count = (await ctx.db.query("recurringTasks").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(500)).length
        const { allowed, limit, plan } = await checkLimit(ctx, args.workspaceId, "recurring", count)
        if (!allowed) throw new ConvexError(`LIMIT_REACHED:recurring:${limit}:${plan}`)
        return await ctx.db.insert("recurringTasks", { workspaceId: args.workspaceId, createdBy: member._id, ...withNext })
    },
})

export const setEnabled = mutation({
    args: { id: v.id("recurringTasks"), enabled: v.boolean() },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id)
        if (!row) throw new ConvexError("Not found")
        const { member, workspace } = await requireActor(ctx, row.workspaceId)
        if (!hasPermission(workspace, member, "manageContent")) throw new ConvexError("Only the owner and admins can change repeating tasks")
        // turning it back on starts from now, so it doesn't fire for a time that passed while it was off
        await ctx.db.patch(row._id, { enabled: args.enabled, nextRunAt: nextRunOf(row, Date.now()) })
        return null
    },
})

export const remove = mutation({
    args: { id: v.id("recurringTasks") },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id)
        if (!row) return null
        const { member, workspace } = await requireActor(ctx, row.workspaceId)
        if (!hasPermission(workspace, member, "manageContent")) throw new ConvexError("Only the owner and admins can change repeating tasks")
        await ctx.db.delete(row._id)
        return null
    },
})

// Hourly: make the task for every schedule that has come due.
export const tick = internalMutation({
    args: {},
    handler: async (ctx) => {
        const now = Date.now()
        const due = await ctx.db.query("recurringTasks").withIndex("by_next_run", (q) => q.lte("nextRunAt", now)).take(200)
        for (const r of due) {
            const next = nextRunOf(r, now)
            if (!r.enabled) { await ctx.db.patch(r._id, { nextRunAt: next }); continue }
            const author = await ctx.db.get(r.createdBy)
            if (!author || author.workspaceId !== r.workspaceId) { await ctx.db.patch(r._id, { enabled: false, nextRunAt: next }); continue }
            const assignee = r.assigneeId ? await ctx.db.get(r.assigneeId) : null
            const assigneeId: Id<"members"> | undefined = assignee && assignee.workspaceId === r.workspaceId ? assignee._id : undefined
            const taskId = await ctx.db.insert("tasks", {
                workspaceId: r.workspaceId, title: r.title, status: "todo", priority: r.priority, createdBy: author._id, assigneeId,
                dueDate: now + (r.every === "day" ? DAY : 2 * DAY), updatedAt: now,
                ...(r.checklist?.length ? { checklist: r.checklist.map((t) => ({ text: t, done: false })) } : {}),
            })
            if (assigneeId) await notify(ctx, { workspaceId: r.workspaceId, recipientId: assigneeId, senderId: author._id, type: "task_assigned", taskId, body: r.title, read: false })
            await fire(ctx, r.workspaceId, "task.created", { task: r.title, person: "Repeating task" })
            await ctx.db.patch(r._id, { nextRunAt: next, lastRunAt: now })
        }
        return null
    },
})
