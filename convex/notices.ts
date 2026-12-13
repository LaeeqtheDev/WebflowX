// A message from us to everyone using WebflowX.
//
// For the two things a status page cannot do: telling people while something is broken, and telling
// them about a change before they trip over it. It is deliberately small - one notice at a time, shown
// in every workspace, dismissable by each person - and deliberately hard to send: only an address in
// PLATFORM_ADMIN_EMAILS can, because this reaches every customer at once.
import { v, ConvexError } from "convex/values"
import { internalAction, mutation, query, QueryCtx } from "./_generated/server"
import { Id } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import { auth } from "./auth"
import { text } from "./validate"

export const LEVELS = ["incident", "maintenance", "update"] as const
const levelV = v.union(v.literal("incident"), v.literal("maintenance"), v.literal("update"))

/** Who may speak to every customer at once. Set PLATFORM_ADMIN_EMAILS to a comma-separated list. */
const platformAdmins = () =>
    (process.env.PLATFORM_ADMIN_EMAILS ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)

// Sign-in providers that only hand over an email address they have verified themselves.
const VERIFYING_PROVIDERS = new Set(["google", "github", "microsoft-entra-id"])

/**
 * Has this person proved they own their address? Without it, anyone could sign up with an address on the
 * admin list: the password sign-up only checks ownership when email codes are configured (AUTH_RESEND_KEY),
 * and a notice reaches every customer. Proven means a confirmed code, or a provider that confirms it for us.
 */
const hasVerifiedEmail = async (ctx: QueryCtx, user: { _id: Id<"users">; emailVerificationTime?: number }) => {
    if (user.emailVerificationTime) return true
    const accounts = await ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", user._id)).take(10)
    return accounts.some((a) => !!a.emailVerified || VERIFYING_PROVIDERS.has(a.provider))
}

const requirePlatformAdmin = async (ctx: QueryCtx) => {
    const userId = await auth.getUserId(ctx)
    if (!userId) throw new ConvexError("Please sign in again")
    const user = await ctx.db.get(userId)
    const allowed = platformAdmins()
    // An empty list means nobody, not everybody: a missing setting must never open this up.
    if (!user?.email || !allowed.includes(user.email.toLowerCase())) throw new ConvexError("Not allowed")
    if (!(await hasVerifiedEmail(ctx, user))) throw new ConvexError("Confirm your email address first, or sign in with Google or GitHub")
    return user
}

/** Whether this person may send notices, so the page can say "nothing here" instead of failing. */
export const canSend = query({
    args: {},
    handler: async (ctx) => {
        try { await requirePlatformAdmin(ctx); return true } catch { return false }
    },
})

/** The notice to show right now, if there is one. Everyone signed in can read it. */
export const current = query({
    args: {},
    handler: async (ctx) => {
        if (!(await auth.getUserId(ctx))) return null
        const now = Date.now()
        // the newest one that is still live, not the one that expires last: a short "fixed" notice must not
        // lose to the long incident notice it follows
        const live = await ctx.db.query("platformNotices").order("desc").take(5)
        const notice = live.find((a) => a.until > now && a.startsAt <= now)
        return notice ? { id: notice._id, level: notice.level, body: notice.body, link: notice.link ?? null } : null
    },
})

export const send = mutation({
    args: {
        body: v.string(),
        level: levelV,
        hours: v.number(),
        link: v.optional(v.string()),
        push: v.boolean(),
    },
    handler: async (ctx, args) => {
        const user = await requirePlatformAdmin(ctx)
        const body = text(args.body, 300, "Message", { required: true, collapse: true })
        const hours = Math.min(72, Math.max(1, Math.round(args.hours)))
        const link = args.link ? text(args.link, 300, "Link", { collapse: true }) : undefined
        if (link && !/^https?:\/\//.test(link)) throw new ConvexError("A link must start with http:// or https://")

        // One notice at a time: a new one replaces whatever was still showing, so nobody is left reading
        // yesterday's "we are down" under today's "we are back".
        const now = Date.now()
        for (const old of await ctx.db.query("platformNotices").withIndex("by_until", (q) => q.gt("until", now)).take(20)) {
            await ctx.db.patch(old._id, { until: now })
        }
        const id = await ctx.db.insert("platformNotices", {
            body, level: args.level, link,
            startsAt: Date.now(),
            until: Date.now() + hours * 60 * 60_000,
            sentBy: user._id,
        })
        // A push wakes a phone, so it is a choice each time rather than the default. An incident is
        // worth one; "we shipped a thing" is not.
        if (args.push) await ctx.scheduler.runAfter(0, internal.notices.pushToEveryone, { id })
        return id
    },
})

/** Ends the current notice early: the thing is fixed, and leaving it up is its own kind of wrong. */
export const clear = mutation({
    args: { id: v.id("platformNotices") },
    handler: async (ctx, args) => {
        await requirePlatformAdmin(ctx)
        const row = await ctx.db.get(args.id)
        if (row) await ctx.db.patch(args.id, { until: Date.now() })
        return null
    },
})

export const listRecent = query({
    args: {},
    handler: async (ctx) => {
        await requirePlatformAdmin(ctx)
        const rows = await ctx.db.query("platformNotices").order("desc").take(20)
        return rows.map((a) => ({ id: a._id, level: a.level, body: a.body, until: a.until, live: a.until > Date.now() }))
    },
})

export const pushToEveryone = internalAction({
    args: { id: v.id("platformNotices") },
    handler: async (ctx, args): Promise<void> => {
        await ctx.runAction(internal.pushSend.broadcast, { noticeId: args.id })
    },
})
