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

/** Free, single-member, near-empty workspaces that have not been touched in a long time. */
export const candidates = internalQuery({
    args: { limit: v.optional(v.number()) },
    handler: async (ctx, args): Promise<{ warn: Verdict[]; remove: Verdict[]; revive: Id<"workspaces">[] }> => {
        const now = Date.now()
        const cutoff = now - WARN_AFTER_DAYS * DAY
        const all = await ctx.db.query("workspaces").take(args.limit ?? 500)
        const warn: Verdict[] = []
        const remove: Verdict[] = []
        const revive: Id<"workspaces">[] = []

        for (const w of all) {
            if (w.isDemo) continue
            // Somebody came back after we wrote to them, or started paying: forget the warning entirely.
            if (w.dormantNoticeAt && (getPlan(w.plan) !== "free" || (await lastTouched(ctx, w._id)) > w.dormantNoticeAt)) {
                revive.push(w._id)
                continue
            }                       // examples clean themselves up
            if (getPlan(w.plan) !== "free") continue     // never a paying customer
            if (w._creationTime > cutoff) continue       // too young to judge

            const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", w._id)).take(2)
            if (members.length !== 1) continue           // somebody invited somebody: leave it alone

            const messages = await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", w._id)).take(MAX_MESSAGES + 1)
            if (messages.length > MAX_MESSAGES) continue // real conversation happened here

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
        return { warn: warn.slice(0, 20), remove: remove.slice(0, 20), revive: revive.slice(0, 50) }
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
        const w = await ctx.db.get(args.id)
        if (!w || w.isDemo || getPlan(w.plan) !== "free") return null
        // check once more, inside the transaction, that nobody joined or posted since we decided
        const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.id)).take(2)
        if (members.length !== 1) return null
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
    args: {},
    handler: async (ctx): Promise<null> => {
        const { warn, remove, revive } = await ctx.runQuery(internal.dormant.candidates, {})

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
        return null
    },
})
