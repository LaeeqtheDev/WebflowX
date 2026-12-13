// Free workspaces that were started and never really used.
//
// Somebody signs up, makes a workspace, never invites anyone, never posts, and never comes back. Those
// sit in the database for ever, costing storage and making every count of "active teams" a lie. This
// removes only that kind: one member, almost nothing in it, and untouched for months. A workspace with a
// second person in it, or with real work in it, is never touched however long it has been quiet - people
// come back to those, and deleting someone's work to save a few rows would be indefensible.
import { v } from "convex/values"
import { internalAction, internalMutation, internalQuery, QueryCtx } from "./_generated/server"
import { internal } from "./_generated/api"
import { Id } from "./_generated/dataModel"
import { getPlan } from "./limits"
import { emailFrom, esc, para, sendResend, shell, siteUrl } from "./emailLayout"

const DAY = 24 * 60 * 60_000
/** quiet this long before we write to the owner */
export const WARN_AFTER_DAYS = 90
/** and this long after that warning before it goes */
export const DELETE_AFTER_WARNING_DAYS = 14
/** more than a handful of messages means somebody actually used it */
export const MAX_MESSAGES = 10

type Verdict = { id: Id<"workspaces">; name: string; ownerEmail: string | null; ownerName: string | null; quietDays: number }

/** How many workspaces one nightly pass looks at before stopping and carrying on from there tomorrow. */
const PAGE = 500

// The most recent sign of life in a workspace: the newest message, task, meeting or page.
const lastTouched = async (ctx: QueryCtx, workspaceId: Id<"workspaces">) => {
    const [message, task, meeting, doc] = await Promise.all([
        ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", workspaceId)).order("desc").first(),
        ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", workspaceId)).order("desc").first(),
        ctx.db.query("meetings").withIndex("by_workspace_id", (q) => q.eq("workspaceId", workspaceId)).order("desc").first(),
        ctx.db.query("docs").withIndex("by_workspace_id", (q) => q.eq("workspaceId", workspaceId)).order("desc").first(),
    ])
    return Math.max(0, ...[message, task, meeting, doc].map((r) => r?._creationTime ?? 0))
}

/**
 * Does this workspace hold anything somebody made and would miss?
 *
 * A handful of messages is chatter and ages out. Everything below is something a person sat down and
 * created, and age does not make it worthless: a to-do list written eight months ago is still that
 * person's to-do list. One of any of them, however old, puts the workspace out of reach for good.
 *
 * If you add a table that holds something people author, add it here too, or the sweep can delete it.
 */
const holdsSavedWork = async (ctx: QueryCtx, workspaceId: Id<"workspaces">) => {
    const byWorkspaceId = ["tasks", "docs", "notes", "meetings", "docTemplates", "files"] as const
    const byWorkspace = ["recurringTasks", "ideas"] as const
    const rows = await Promise.all([
        ...byWorkspaceId.map((table) =>
            ctx.db.query(table).withIndex("by_workspace_id", (q) => q.eq("workspaceId", workspaceId)).first()),
        ...byWorkspace.map((table) =>
            ctx.db.query(table).withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).first()),
        ctx.db.query("automationRules").withIndex("by_workspace_trigger", (q) => q.eq("workspaceId", workspaceId)).first(),
    ])
    return rows.some(Boolean)
}

/**
 * Has the person been anywhere in WebflowX since we wrote to them?
 *
 * The email says opening the workspace is enough to keep it, and nothing records "opened this
 * workspace" on its own. Presence does record when its one member was last seen anywhere, which is a
 * wider net than the promise - signing in and working in another workspace also keeps this one. That
 * errs towards keeping something we could have deleted, which is the only direction worth erring in.
 */
const memberSeenSince = async (ctx: QueryCtx, userId: Id<"users">, since: number) => {
    const row = await ctx.db.query("presence").withIndex("by_user_id", (q) => q.eq("userId", userId)).unique().catch(() => null)
    return (row?.lastSeen ?? 0) > since
}

/** Everything that must be true before a workspace can be closed. Checked in the sweep, and again before the delete. */
const stillAbandoned = async (ctx: QueryCtx, id: Id<"workspaces">, now: number) => {
    const w = await ctx.db.get(id)
    if (!w || w.isDemo) return false
    if (getPlan(w.plan) !== "free") return false
    const cutoff = now - WARN_AFTER_DAYS * DAY
    if (w._creationTime > cutoff) return false

    const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", id)).take(2)
    if (members.length !== 1) return false

    const messages = await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", id)).take(MAX_MESSAGES + 1)
    if (messages.length > MAX_MESSAGES) return false
    if (await holdsSavedWork(ctx, id)) return false

    const touched = Math.max(w._creationTime, await lastTouched(ctx, id))
    if (touched > cutoff) return false
    if (!w.dormantNoticeAt) return false
    if (touched > w.dormantNoticeAt) return false
    if (await memberSeenSince(ctx, w.userId, w.dormantNoticeAt)) return false
    return now - w.dormantNoticeAt > DELETE_AFTER_WARNING_DAYS * DAY
}

/** Free, single-member, empty workspaces that have not been touched in a long time. */
export const candidates = internalQuery({
    args: { cursor: v.optional(v.union(v.string(), v.null())) },
    handler: async (ctx, args): Promise<{ warn: Verdict[]; remove: Verdict[]; revive: Id<"workspaces">[]; cursor: string | null }> => {
        const now = Date.now()
        const cutoff = now - WARN_AFTER_DAYS * DAY
        // One page a night, carrying on where the last one stopped, so a deployment with more
        // workspaces than fit in a pass still reaches every one of them in the end.
        const page = await ctx.db.query("workspaces").paginate({ numItems: PAGE, cursor: args.cursor ?? null })
        const warn: Verdict[] = []
        const remove: Verdict[] = []
        const revive: Id<"workspaces">[] = []

        for (const w of page.page) {
            if (w.isDemo) continue                       // examples clean themselves up

            // Came back after we wrote to them, started paying, or has been seen anywhere since:
            // forget the warning entirely.
            if (w.dormantNoticeAt && (
                getPlan(w.plan) !== "free"
                || (await lastTouched(ctx, w._id)) > w.dormantNoticeAt
                || (await memberSeenSince(ctx, w.userId, w.dormantNoticeAt))
            )) {
                revive.push(w._id)
                continue
            }

            if (getPlan(w.plan) !== "free") continue     // never a paying customer
            if (w._creationTime > cutoff) continue       // too young to judge

            const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", w._id)).take(2)
            if (members.length !== 1) continue           // somebody invited somebody: leave it alone

            const messages = await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", w._id)).take(MAX_MESSAGES + 1)
            if (messages.length > MAX_MESSAGES) continue // real conversation happened here
            if (await holdsSavedWork(ctx, w._id)) continue // a task, page, note or meeting: not "never used"

            const touched = Math.max(w._creationTime, await lastTouched(ctx, w._id))
            if (touched > cutoff) continue               // used recently enough

            const owner = await ctx.db.get(w.userId)
            const verdict: Verdict = {
                id: w._id,
                name: w.name,
                ownerEmail: owner?.email ?? null,
                ownerName: owner?.name ?? null,
                quietDays: Math.floor((now - touched) / DAY),
            }

            // warned long enough ago, and nothing has happened since
            if (w.dormantNoticeAt && now - w.dormantNoticeAt > DELETE_AFTER_WARNING_DAYS * DAY && touched < w.dormantNoticeAt) remove.push(verdict)
            else if (!w.dormantNoticeAt) warn.push(verdict)
        }
        return { warn: warn.slice(0, 20), remove: remove.slice(0, 20), revive: revive.slice(0, 50), cursor: page.isDone ? null : page.continueCursor }
    },
})

export const markWarned = internalMutation({
    args: { id: v.id("workspaces") },
    handler: async (ctx, args) => { await ctx.db.patch(args.id, { dormantNoticeAt: Date.now() }); return null },
})

/** Clears the mark the moment anyone uses the workspace again, so a returning owner is never deleted. */
export const clearNotice = internalMutation({
    args: { id: v.id("workspaces") },
    handler: async (ctx, args) => {
        const w = await ctx.db.get(args.id)
        if (w?.dormantNoticeAt) await ctx.db.patch(args.id, { dormantNoticeAt: undefined })
        return null
    },
})

export const drop = internalMutation({
    args: { id: v.id("workspaces") },
    handler: async (ctx, args) => {
        // The sweep decided this in a separate read, and anything could have happened since: somebody
        // joined, posted, made a task, started paying, or simply signed in. Everything is checked again
        // here, inside the transaction that does the deleting, because this cannot be taken back.
        if (!(await stillAbandoned(ctx, args.id, Date.now()))) return null
        const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.id)).take(2)
        for (const m of members) await ctx.db.delete(m._id)
        await ctx.scheduler.runAfter(0, internal.workspaces.purge, { id: args.id })
        return null
    },
})

const warnEmail = (name: string, workspace: string, days: number) => {
    const url = siteUrl()
    return shell({
        title: "Your WebflowX workspace is about to be closed",
        preheader: `"${workspace}" has been quiet for ${days} days.`,
        heading: "Still want this workspace?",
        body:
            para(`Hello${name ? ` ${esc(name)}` : ""}, your free workspace "${esc(workspace)}" has been quiet for about ${days} days. It still has one member and almost nothing in it, so we assume it was a try rather than a team.`) +
            para(`If we hear nothing, we will close it in ${DELETE_AFTER_WARNING_DAYS} days and everything in it will be deleted. <strong>Opening it is enough to keep it</strong> - you need not reply.`),
        cta: { label: "Open my workspace", url: `${url}/dashboard` },
        note: "If you meant to leave it behind, you can ignore this email.",
    })
}

/** Daily: write to the owner of a workspace that looks abandoned, then close the ones already warned. */
export const sweep = internalAction({
    args: { cursor: v.optional(v.union(v.string(), v.null())) },
    handler: async (ctx, args): Promise<null> => {
        const { warn, remove, revive, cursor } = await ctx.runQuery(internal.dormant.candidates, { cursor: args.cursor ?? null })

        for (const id of revive) await ctx.runMutation(internal.dormant.clearNotice, { id })
        for (const w of remove) await ctx.runMutation(internal.dormant.drop, { id: w.id })

        const canEmail = !!process.env.AUTH_RESEND_KEY && !!emailFrom()
        for (const w of warn) {
            // Without email set up we cannot warn anyone, and closing a workspace nobody was told about
            // would be wrong, so we leave it exactly as it is.
            if (!canEmail || !w.ownerEmail) continue
            const sent = await sendResend({
                to: w.ownerEmail,
                subject: `Your WebflowX workspace "${w.name}" is about to be closed`,
                html: warnEmail(w.ownerName ?? "", w.name, w.quietDays),
                text: `Your free workspace "${w.name}" has been quiet for about ${w.quietDays} days. If we hear nothing we will close it in ${DELETE_AFTER_WARNING_DAYS} days and everything in it will be deleted. Opening it is enough to keep it: ${siteUrl()}/dashboard`,
                tag: "dormant-warning",
            })
            if (sent) await ctx.runMutation(internal.dormant.markWarned, { id: w.id })
        }

        // more workspaces than one pass covers: carry on from here in a moment rather than leaving
        // the ones at the end never looked at
        if (cursor) await ctx.scheduler.runAfter(30_000, internal.dormant.sweep, { cursor })
        return null
    },
})
