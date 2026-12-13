import { v, ConvexError } from "convex/values"
import { query, internalQuery, internalMutation, internalAction } from "./_generated/server"
import { internal } from "./_generated/api"
import { esc, para, sendResend, shell, siteUrl } from "./emailLayout"
import { auth } from "./auth"
import type { Plan } from "./limits"
import type { Doc, Id } from "./_generated/dataModel"
import { configured as polarConfigured, productEnv as polarProductEnv } from "./polar"

const PAID = ["startup", "growth", "enterprise"] as const
export type PaidPlan = (typeof PAID)[number]

export const priceEnv = (plan: PaidPlan, interval: "month" | "year") => process.env[`STRIPE_PRICE_${plan.toUpperCase()}_${interval === "month" ? "MONTH" : "YEAR"}`]

// Which plan a Stripe price belongs to, from the STRIPE_PRICE_* settings.
const planForPrice = (priceId: string): { plan: PaidPlan; interval: "month" | "year" } | null => {
    for (const plan of PAID) for (const interval of ["month", "year"] as const) {
        if (priceEnv(plan, interval) === priceId) return { plan, interval }
    }
    return null
}

// Stripe dispute statuses that are still being decided.
const DISPUTE_OPEN = ["needs_response", "under_review", "warning_needs_response", "warning_under_review"]

// What the Plans & billing screen needs. Never returns keys or price ids.
export const get = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return null
        const member = await ctx.db
            .query("members")
            .withIndex("byWorkspaceId_user_id", (q) => q.eq("workspaceId", args.workspaceId).eq("userId", userId))
            .unique()
        if (!member || member.role === "guest") return null
        const w = await ctx.db.get(args.workspaceId)
        if (!w) return null
        // Polar first: it is the one that can actually take money, because Stripe does not support
        // businesses based in Pakistan. Stripe stays wired up for the day that changes.
        // Which provider this workspace pays through. A workspace already on Stripe keeps using Stripe
        // even once Polar is configured, or its owner could not reach the portal to cancel: the Polar
        // portal needs a Polar customer, which a Stripe workspace has never had.
        const existing = w.billingProvider ?? (w.stripeSubscriptionId ? "stripe" : w.polarSubscriptionId ? "polar" : null)
        const viaPolar = existing ? existing === "polar" : polarConfigured()
        const stripeReady = !!process.env.STRIPE_SECRET_KEY && PAID.every((p) => !!priceEnv(p, "month"))
        const configured = viaPolar ? polarConfigured() : stripeReady
        // refunds and disputes are shown to the owner only
        const adjustments = w.userId !== userId ? [] : await ctx.db
            .query("billingAdjustments")
            .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
            .order("desc")
            .take(20)
        return {
            adjustments: adjustments.map((a) => ({ id: a._id, kind: a.kind, amount: a.amount, currency: a.currency, status: a.status, createdAt: a.createdAt })),
            disputeOpen: adjustments.some((a) => a.kind === "dispute" && DISPUTE_OPEN.includes(a.status)),
            isOwner: w.userId === userId,
            configured,
            provider: (viaPolar ? "polar" : "stripe") as "polar" | "stripe",
            annualAvailable: configured && PAID.every((p) => !!(viaPolar ? polarProductEnv(p, "year") : priceEnv(p, "year"))),
            trialDays: Number(process.env.STRIPE_TRIAL_DAYS ?? 14) || 0,
            canTrial: !w.stripeSubscriptionId && !w.polarSubscriptionId && !w.billingStatus,
            hasCustomer: !!(viaPolar ? w.polarCustomerId : w.stripeCustomerId),
            status: w.billingStatus ?? null,
            interval: w.billingInterval ?? null,
            periodEnd: w.billingPeriodEnd ?? null,
            trialEnd: w.billingTrialEnd ?? null,
            cancelAtPeriodEnd: w.cancelAtPeriodEnd ?? false,
        }
    },
})

// Used by the checkout and portal actions: only the owner may manage billing.
export const ownerContext = internalQuery({
    args: { workspaceId: v.id("workspaces"), userId: v.id("users") },
    handler: async (ctx, args) => {
        const w = await ctx.db.get(args.workspaceId)
        if (!w || w.userId !== args.userId) throw new ConvexError("Only the workspace owner can manage billing")
        const user = await ctx.db.get(args.userId)
        return {
            name: w.name,
            email: user?.email ?? null,
            customerId: w.stripeCustomerId ?? null,
            polarCustomerId: w.polarCustomerId ?? null,
            subscriptionId: w.stripeSubscriptionId ?? w.polarSubscriptionId ?? null,
            status: w.billingStatus ?? null,
            everSubscribed: !!w.billingStatus || !!w.stripeSubscriptionId || !!w.polarSubscriptionId,
            plan: (w.plan ?? "free") as Plan,
        }
    },
})

export const saveCustomer = internalMutation({
    args: { workspaceId: v.id("workspaces"), customerId: v.string() },
    handler: async (ctx, args) => {
        await ctx.db.patch(args.workspaceId, { stripeCustomerId: args.customerId })
    },
})

// Applies the current state of a Stripe subscription to the workspace. Called by the webhook with a freshly fetched
// subscription, so out-of-order or repeated events always end in the right place.
export const applySubscription = internalMutation({
    args: {
        eventId: v.string(),
        // which provider's webhook this came from; each keeps its own ids on the workspace
        provider: v.optional(v.union(v.literal("stripe"), v.literal("polar"))),
        workspaceId: v.optional(v.string()),
        customerId: v.string(),
        subscriptionId: v.string(),
        status: v.string(),
        priceId: v.optional(v.string()),
        // Polar sends the plan already worked out from its product; Stripe sends a price id to look up
        plan: v.optional(v.union(v.literal("startup"), v.literal("growth"), v.literal("enterprise"))),
        interval: v.optional(v.union(v.literal("month"), v.literal("year"))),
        periodEnd: v.optional(v.number()),
        trialEnd: v.optional(v.number()),
        cancelAtPeriodEnd: v.boolean(),
    },
    handler: async (ctx, args) => {
        const seen = await ctx.db.query("stripeEvents").withIndex("by_event_id", (q) => q.eq("eventId", args.eventId)).first()
        if (seen) return "duplicate"

        const polar = args.provider === "polar"
        const hinted = args.workspaceId ? ctx.db.normalizeId("workspaces", args.workspaceId) : null
        let w = hinted ? await ctx.db.get(hinted) : null
        if (!w) {
            w = polar
                ? await ctx.db.query("workspaces").withIndex("by_polar_customer", (q) => q.eq("polarCustomerId", args.customerId)).first()
                : await ctx.db.query("workspaces").withIndex("by_stripe_customer", (q) => q.eq("stripeCustomerId", args.customerId)).first()
        }
        if (!w) return "no-workspace"

        // A subscription we cut loose on purpose, or a workspace agreed by hand: no event may change either. Without this
        // a stray event from an old test subscription would put its provider and plan straight back on the workspace.
        if ((!polar && w.ignoredStripeSubscriptions?.includes(args.subscriptionId)) || w.plan === "custom") {
            await ctx.db.insert("stripeEvents", { eventId: args.eventId })
            return "ignored"
        }

        const live = ["active", "trialing", "past_due"].includes(args.status)
        // trial_ended is Polar's: a trial that ran out without a card. It leaves no paid subscription
        // behind, so treating it as anything but ended would hand out a paid plan for nothing.
        const ended = ["canceled", "unpaid", "incomplete_expired", "paused", "trial_ended", "revoked", "expired"].includes(args.status)
        // a different, older subscription ending must not downgrade a workspace that has moved to a new one
        const currentSubscription = polar ? w.polarSubscriptionId : w.stripeSubscriptionId
        if (ended && currentSubscription && currentSubscription !== args.subscriptionId) {
            await ctx.db.insert("stripeEvents", { eventId: args.eventId })
            return "stale"
        }

        const customerField = polar ? "polarCustomerId" : "stripeCustomerId"
        const subscriptionField = polar ? "polarSubscriptionId" : "stripeSubscriptionId"
        const patch: Record<string, unknown> = { [customerField]: args.customerId, billingStatus: args.status, billingProvider: args.provider ?? "stripe" }
        if (live) {
            const hit = args.plan ? { plan: args.plan, interval: args.interval ?? "month" } : args.priceId ? planForPrice(args.priceId) : null
            if (hit) {
                patch.plan = hit.plan
                patch.billingInterval = hit.interval
            }
            patch[subscriptionField] = args.subscriptionId
            patch.billingPeriodEnd = args.periodEnd
            patch.billingTrialEnd = args.status === "trialing" ? args.trialEnd : undefined
            patch.cancelAtPeriodEnd = args.cancelAtPeriodEnd
        } else if (ended) {
            // back to Free. Existing content is kept, only creating beyond the Free limits is blocked.
            patch.plan = "free"
            patch[subscriptionField] = undefined
            patch.billingPeriodEnd = undefined
            patch.billingTrialEnd = undefined
            patch.cancelAtPeriodEnd = false
            patch.billingInterval = undefined
        }
        // A card that has just failed: tell the owner. Polar and Stripe both chase the card themselves,
        // but silence in the app is how a paying customer quietly becomes a free one.
        if (args.status === "past_due" && w.billingStatus !== "past_due") {
            await ctx.scheduler.runAfter(0, internal.billing.paymentFailedEmail, { workspaceId: w._id })
        }
        await ctx.db.patch(w._id, patch)
        await ctx.db.insert("stripeEvents", { eventId: args.eventId })
        return "ok"
    },
})

// ---- refunds and disputes ----

// Used by the refund action, which only the operator can run, so there is no ownership check here.
export const stripeIds = internalQuery({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const w = await ctx.db.get(args.workspaceId)
        if (!w) throw new ConvexError("Workspace not found")
        return { customerId: w.stripeCustomerId ?? null, subscriptionId: w.stripeSubscriptionId ?? null }
    },
})

// Before a lost dispute ends a subscription: what we already hold for that dispute and which subscription is live.
export const disputeContext = internalQuery({
    args: { customerId: v.string(), disputeId: v.string(), provider: v.optional(v.union(v.literal("stripe"), v.literal("polar"))) },
    handler: async (ctx, args) => {
        const known = await ctx.db.query("billingAdjustments").withIndex("by_external_id", (q) => q.eq("externalId", args.disputeId)).first()
        const w = args.provider === "polar"
            ? await ctx.db.query("workspaces").withIndex("by_polar_customer", (q) => q.eq("polarCustomerId", args.customerId)).first()
            : await ctx.db.query("workspaces").withIndex("by_stripe_customer", (q) => q.eq("stripeCustomerId", args.customerId)).first()
        return { status: known?.status ?? null, subscriptionId: (args.provider === "polar" ? w?.polarSubscriptionId : w?.stripeSubscriptionId) ?? null }
    },
})

// Stores the current state of refunds or disputes on one customer's payments. Like applySubscription it is given
// freshly fetched objects, so repeated or out-of-order events only ever bring a row up to date.
export const applyAdjustments = internalMutation({
    args: {
        eventId: v.optional(v.string()),
        provider: v.optional(v.union(v.literal("stripe"), v.literal("polar"))),
        customerId: v.string(),
        items: v.array(v.object({
            kind: v.union(v.literal("refund"), v.literal("dispute")),
            externalId: v.string(),
            chargeId: v.string(),
            amount: v.number(),
            currency: v.string(),
            status: v.string(),
            reason: v.optional(v.string()),
            createdAt: v.number(),
        })),
    },
    handler: async (ctx, args) => {
        const eventId = args.eventId
        if (eventId) {
            const seen = await ctx.db.query("stripeEvents").withIndex("by_event_id", (q) => q.eq("eventId", eventId)).first()
            if (seen) return "duplicate"
        }
        const w = args.provider === "polar"
            ? await ctx.db.query("workspaces").withIndex("by_polar_customer", (q) => q.eq("polarCustomerId", args.customerId)).first()
            : await ctx.db.query("workspaces").withIndex("by_stripe_customer", (q) => q.eq("stripeCustomerId", args.customerId)).first()
        if (!w) return "no-workspace"

        for (const item of args.items) {
            let known = await ctx.db.query("billingAdjustments").withIndex("by_external_id", (q) => q.eq("externalId", item.externalId)).first()
            // A row written before the stripeId -> externalId rename has only the old id. Find it by that, so an update
            // to an old refund or dispute changes the row it belongs to instead of adding a second one, whether or not
            // the one-time backfill has been run.
            if (!known) {
                // by id, not by scanning the workspace's rows: a scan with any cap can miss the row and add a duplicate.
                // The workspace check keeps one customer's id from ever matching another's row.
                known = await ctx.db.query("billingAdjustments").withIndex("by_stripe_id", (q) => q.eq("stripeId", item.externalId)).filter((q) => q.and(q.eq(q.field("workspaceId"), w._id), q.eq(q.field("externalId"), undefined))).first()
            }
            if (known) await ctx.db.patch(known._id, { amount: item.amount, status: item.status, reason: item.reason, externalId: item.externalId, provider: known.provider ?? args.provider ?? "stripe" })
            else await ctx.db.insert("billingAdjustments", { workspaceId: w._id, provider: args.provider ?? "stripe", ...item })
        }
        if (eventId) await ctx.db.insert("stripeEvents", { eventId })
        return "ok"
    },
})


// ---- when a card fails ----

/** Owner-only: anything about this workspace's billing that needs them to do something. */
export const needsAttention = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return null
        const w = await ctx.db.get(args.workspaceId)
        if (!w || w.userId !== userId) return null
        if (w.billingStatus === "past_due") return { reason: "past_due" as const }
        if (w.billingStatus === "unpaid") return { reason: "unpaid" as const }
        return null
    },
})

export const ownerForBilling = internalQuery({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const w = await ctx.db.get(args.workspaceId)
        if (!w) return null
        const owner = await ctx.db.get(w.userId)
        return { workspace: w.name, email: owner?.email ?? null, name: owner?.name ?? "", status: w.billingStatus ?? null }
    },
})

/**
 * Writes to the owner the first time a payment fails.
 *
 * Both providers retry the card and email about it themselves, but a customer who never hears from us
 * finds out when their workspace quietly drops to Free. One email, with the thing they need to do.
 */
export const paymentFailedEmail = internalAction({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args): Promise<null> => {
        const info = await ctx.runQuery(internal.billing.ownerForBilling, { workspaceId: args.workspaceId })
        if (!info?.email || info.status !== "past_due") return null
        const url = `${siteUrl()}/dashboard/workspace/${args.workspaceId}`
        await sendResend({
            to: info.email,
            subject: `We couldn't take payment for ${info.workspace}`,
            html: shell({
                title: "A payment didn't go through",
                preheader: `The last payment for ${esc(info.workspace)} was declined.`,
                heading: "We couldn't take your payment",
                body:
                    para(`Hello${info.name ? ` ${esc(info.name)}` : ""}, the last payment for <strong>${esc(info.workspace)}</strong> was declined. It is usually an expired card or a bank that wanted confirming.`) +
                    para("We will try again over the next few days. Updating your card now settles it straight away, and nothing changes in the meantime: everyone keeps working and nothing is deleted.") +
                    para("If the payments keep failing the workspace goes back to the Free plan. Your messages, tasks and pages stay exactly where they are."),
                cta: { label: "Update payment details", url: `${url}` },
                note: "Open the workspace, then Plans and billing.",
            }),
            text: `The last payment for "${info.workspace}" was declined. Update your card at ${url} (Plans and billing). We will try again over the next few days; if it keeps failing the workspace goes back to the Free plan, and nothing is deleted.`,
            tag: "payment-failed",
        })
        return null
    },
})


/** One-time: give rows written before the stripeId -> externalId rename their new id. Safe to run twice. */
export const backfillAdjustmentIds = internalMutation({
    args: {},
    handler: async (ctx) => {
        let fixed = 0
        for (const row of await ctx.db.query("billingAdjustments").collect()) {
            if (row.externalId || !row.stripeId) continue
            await ctx.db.patch(row._id, { externalId: row.stripeId, provider: row.provider ?? "stripe" })
            fixed++
        }
        return { fixed }
    },
})


// Only a Stripe TEST key proves a subscription is fake. A missing key proves nothing, so it counts as "not proven".
const stripeIsTestMode = () => {
    const key = process.env.STRIPE_SECRET_KEY ?? ""
    return key.startsWith("sk_test_") || key.startsWith("rk_test_")
}
const NOT_PROVEN = "Stripe is not confirmed to be in test mode (its key is missing or live), so this subscription may be real. Nothing changed."

type Db = { patch: (id: Id<"workspaces">, p: Record<string, unknown>) => Promise<void> }

/** Cuts a workspace loose from its Stripe subscription and remembers the subscription so it cannot come back. */
const cutStripeLoose = async (db: Db, w: Doc<"workspaces">, plan: "free" | "custom") => {
    await db.patch(w._id, {
        plan,
        ignoredStripeSubscriptions: w.stripeSubscriptionId ? [...(w.ignoredStripeSubscriptions ?? []), w.stripeSubscriptionId] : w.ignoredStripeSubscriptions,
        stripeCustomerId: undefined, stripeSubscriptionId: undefined,
        billingProvider: undefined, billingStatus: undefined, billingInterval: undefined,
        billingPeriodEnd: undefined, billingTrialEnd: undefined, cancelAtPeriodEnd: undefined,
    })
}

/**
 * Moves one workspace off a Stripe TEST subscription, so it can be sold through Polar.
 *
 * Stripe was only ever set up in test mode (it cannot pay out to Pakistan), so any workspace that went through that
 * checkout holds a fake subscription. It keeps the workspace on Stripe's portal and on the old prices for ever.
 * Run by hand: npx convex run billing:detachTestStripe "{workspaceId:'...'}"
 *
 * It refuses unless the Stripe key is a test key, so it can never cut a real paying customer loose, and it leaves a
 * workspace alone if it already has a Polar subscription. Later events from the old subscription are ignored.
 */
export const detachTestStripe = internalMutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        if (!stripeIsTestMode()) return { done: false, reason: NOT_PROVEN }
        const w = await ctx.db.get(args.workspaceId)
        if (!w) return { done: false, reason: "No such workspace." }
        if (w.polarSubscriptionId) return { done: false, reason: "This workspace already pays through Polar. Nothing changed." }
        if (!w.stripeCustomerId && !w.stripeSubscriptionId) return { done: false, reason: "It has no Stripe subscription." }
        await cutStripeLoose(ctx.db, w, "free")
        return { done: true, reason: "Moved to Free with no billing provider. Its next checkout goes through Polar." }
    },
})

/**
 * Puts one workspace on the Custom plan (everything unlimited, with fair-use ceilings), for the owner's own workspace.
 * Run by hand: npx convex run billing:giveCustomPlan "{workspaceId:'...'}"
 *
 * If the workspace still holds a Stripe test subscription it is cut loose first (same test-key rule as above).
 * A workspace that pays through Polar is left alone. Once Custom, no billing event can change the plan.
 */
export const giveCustomPlan = internalMutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const w = await ctx.db.get(args.workspaceId)
        if (!w) return { done: false, reason: "No such workspace." }
        if (w.polarSubscriptionId) return { done: false, reason: "This workspace pays through Polar. Cancel that first. Nothing changed." }
        const hasStripe = !!(w.stripeCustomerId || w.stripeSubscriptionId)
        if (hasStripe && !stripeIsTestMode()) return { done: false, reason: NOT_PROVEN }
        if (hasStripe) await cutStripeLoose(ctx.db, w, "custom")
        else await ctx.db.patch(w._id, { plan: "custom" })
        return { done: true, reason: "Now on the Custom plan." }
    },
})
