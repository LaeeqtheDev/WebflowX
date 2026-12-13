// Payments through Polar.
//
// Polar is a merchant of record: it takes the customer's money, handles VAT and sales tax, and pays
// us out through Stripe Connect. That matters because Stripe does not support businesses based in
// Pakistan directly, so Stripe Checkout (convex/stripe.ts) is written but cannot be switched on here.
//
// The two can live side by side. billing.get reports whichever is configured, and a workspace records
// which provider its subscription came from, so nothing has to be migrated if that ever changes.
import { v, ConvexError } from "convex/values"
import { action, ActionCtx, internalAction } from "./_generated/server"
import { internal } from "./_generated/api"
import { auth } from "./auth"
import { siteUrl } from "./emailLayout"

const PAID = ["startup", "growth", "enterprise"] as const
type PaidPlan = (typeof PAID)[number]

/** Sandbox until POLAR_SERVER says production, so a mistake costs nobody real money. */
const apiBase = () => (process.env.POLAR_SERVER === "production" ? "https://api.polar.sh" : "https://sandbox-api.polar.sh")

/** The product someone buys for a plan, set per environment because sandbox and production differ. */
export const productEnv = (plan: PaidPlan, interval: "month" | "year") =>
    process.env[`POLAR_PRODUCT_${plan.toUpperCase()}_${interval === "month" ? "MONTH" : "YEAR"}`]

export const configured = () => !!process.env.POLAR_ACCESS_TOKEN && PAID.every((p) => !!productEnv(p, "month"))

/** Which plan a Polar product is, from the POLAR_PRODUCT_* settings. */
export const planForProduct = (productId: string): { plan: PaidPlan; interval: "month" | "year" } | null => {
    for (const plan of PAID) for (const interval of ["month", "year"] as const) {
        if (productEnv(plan, interval) === productId) return { plan, interval }
    }
    return null
}

type Json = Record<string, unknown>

const polar = async <T>(path: string, body?: Json, method: "GET" | "POST" | "PATCH" = "POST"): Promise<T> => {
    const token = process.env.POLAR_ACCESS_TOKEN
    if (!token) throw new ConvexError("Billing isn't set up yet. Please contact support@northfoundry.co")
    const res = await fetch(`${apiBase()}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
    })
    const json = (await res.json().catch(() => ({}))) as T & { detail?: unknown; error?: string }
    if (!res.ok) {
        // the body can carry card details or customer data, so only the status and path are logged
        console.error("Polar error", path, res.status)
        throw new ConvexError("Couldn't reach the payment provider. Please try again in a moment.")
    }
    return json
}

const requireUser = async (ctx: Parameters<typeof auth.getUserId>[0]) => {
    const userId = await auth.getUserId(ctx)
    if (!userId) throw new ConvexError("Please sign in again")
    return userId
}

const back = (workspaceId: string, extra = "") => `${siteUrl()}/dashboard/workspace/${workspaceId}${extra}`

/** Starts a Polar checkout for a plan and returns the page to send the owner to. */
export const createCheckout = action({
    args: {
        workspaceId: v.id("workspaces"),
        plan: v.union(v.literal("startup"), v.literal("growth"), v.literal("enterprise")),
        interval: v.union(v.literal("month"), v.literal("year")),
    },
    handler: async (ctx, args): Promise<{ url: string }> => {
        const userId = await requireUser(ctx)
        const info = await ctx.runQuery(internal.billing.ownerContext, { workspaceId: args.workspaceId, userId })
        if (info.subscriptionId && ["active", "trialing", "past_due"].includes(info.status ?? "")) {
            throw new ConvexError("This workspace already has a subscription. Use Manage billing to change it.")
        }
        const product = productEnv(args.plan, args.interval)
        if (!product) throw new ConvexError("Billing isn't set up yet. Please contact support@northfoundry.co")

        const session = await polar<{ url: string }>("/v1/checkouts/", {
            products: [product],
            success_url: back(args.workspaceId, "?billing=success"),
            customer_email: info.email ?? undefined,
            customer_name: info.name,
            // carried onto the subscription, so the webhook knows the workspace even before a customer
            // record exists on our side
            metadata: { workspaceId: args.workspaceId },
            allow_discount_codes: true,
        })
        return { url: session.url }
    },
})

/** The Polar-hosted page where the owner updates their card, downloads invoices or cancels. */
export const createPortal = action({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args): Promise<{ url: string }> => {
        const userId = await requireUser(ctx)
        const info = await ctx.runQuery(internal.billing.ownerContext, { workspaceId: args.workspaceId, userId })
        if (!info.polarCustomerId) throw new ConvexError("There's nothing to manage yet. Choose a plan first.")
        const session = await polar<{ customer_portal_url: string }>("/v1/customer-sessions/", {
            customer_id: info.polarCustomerId,
        })
        return { url: session.customer_portal_url }
    },
})

/**
 * Cancels a subscription whose workspace has been deleted.
 *
 * Without this, deleting a Polar-paid workspace left Polar renewing it every month, charging someone
 * for something that no longer exists, and each renewal webhook arriving for a workspace that cannot
 * be found. Retried with a widening gap, because a failure here costs the customer money.
 */
export const cancelForDeletedWorkspace = internalAction({
    args: { subscriptionId: v.string(), attempt: v.optional(v.number()) },
    handler: async (ctx, args): Promise<void> => {
        const attempt = args.attempt ?? 1
        try {
            await polar(`/v1/subscriptions/${args.subscriptionId}`, { cancel_at_period_end: false, revoke: true }, "PATCH")
        } catch (e) {
            if (attempt >= 6) {
                console.error("Gave up cancelling the Polar subscription of a deleted workspace", args.subscriptionId)
                throw e
            }
            await ctx.scheduler.runAfter(attempt * attempt * 60_000, internal.polar.cancelForDeletedWorkspace, { subscriptionId: args.subscriptionId, attempt: attempt + 1 })
        }
    },
})

// ---- webhook ----

const decodeBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
const encodeBase64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)))

/** Constant-time compare, so a wrong signature cannot be found one byte at a time. */
const sameSignature = (a: string, b: string) => {
    if (a.length !== b.length) return false
    let diff = 0
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
    return diff === 0
}

/**
 * Polar signs webhooks with the Standard Webhooks scheme: HMAC-SHA256 over "id.timestamp.body",
 * sent as a space-separated list of "v1,<base64>" so a secret can be rotated without downtime.
 */
const verify = async (body: string, headers: { id: string; timestamp: string; signature: string }) => {
    const secret = process.env.POLAR_WEBHOOK_SECRET
    if (!secret || !headers.id || !headers.timestamp || !headers.signature) return false

    // an old request replayed hours later is refused, whatever its signature
    const age = Math.abs(Date.now() / 1000 - Number(headers.timestamp))
    if (!Number.isFinite(age) || age > 5 * 60) return false

    const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret
    let keyBytes: Uint8Array
    try { keyBytes = decodeBase64(raw) } catch { keyBytes = new TextEncoder().encode(raw) }
    const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${headers.id}.${headers.timestamp}.${body}`))
    const expected = encodeBase64(mac)

    return headers.signature.split(" ").some((part) => {
        const [version, value] = part.split(",")
        return version === "v1" && !!value && sameSignature(value, expected)
    })
}

type PolarMoney = {
    id?: string
    status?: string
    amount?: number
    refunded_amount?: number
    currency?: string
    reason?: string | null
    created_at?: string
    order_id?: string
    customer_id?: string
    customer?: { id?: string }
    subscription_id?: string
}

/** A refund, however it started: from Polar's dashboard, their support desk, or the customer's request. */
const recordRefund = async (ctx: ActionCtx, event: { data?: PolarMoney }): Promise<{ ok: boolean; note?: string }> => {
    const r = event.data ?? {}
    const customerId = r.customer_id ?? r.customer?.id
    const amount = r.amount ?? r.refunded_amount
    if (!customerId || !r.id || !amount) return { ok: true, note: "incomplete" }
    await ctx.runMutation(internal.billing.applyAdjustments, {
        provider: "polar",
        customerId,
        items: [{
            kind: "refund" as const,
            externalId: r.id,
            chargeId: r.order_id ?? "",
            amount,
            currency: (r.currency ?? "usd").toLowerCase(),
            status: r.status ?? "succeeded",
            reason: r.reason ?? undefined,
            createdAt: ms(r.created_at) ?? Date.now(),
        }],
    })
    return { ok: true, note: "refund" }
}

/**
 * A chargeback, opened by the customer's bank. Kept for the owner to see, and a lost one ends the
 * subscription it paid for: the money has gone back, so the plan has not been paid for.
 */
const recordDispute = async (ctx: ActionCtx, event: { data?: PolarMoney }): Promise<{ ok: boolean; note?: string }> => {
    const d = event.data ?? {}
    const customerId = d.customer_id ?? d.customer?.id
    if (!customerId || !d.id || !d.amount) return { ok: true, note: "incomplete" }

    if (d.status === "lost") {
        // Cancel first. If that fails the event is not acknowledged and Polar sends it again, which is
        // better than recording a loss and leaving a cancelled card on a live plan.
        const known = await ctx.runQuery(internal.billing.disputeContext, { customerId, disputeId: d.id, provider: "polar" })
        if (known.status !== "lost" && known.subscriptionId) {
            await polar(`/v1/subscriptions/${known.subscriptionId}`, { cancel_at_period_end: false, revoke: true }, "PATCH")
        }
    }
    await ctx.runMutation(internal.billing.applyAdjustments, {
        provider: "polar",
        customerId,
        items: [{
            kind: "dispute" as const,
            externalId: d.id,
            chargeId: d.order_id ?? "",
            amount: d.amount,
            currency: (d.currency ?? "usd").toLowerCase(),
            status: d.status ?? "open",
            reason: d.reason ?? undefined,
            createdAt: ms(d.created_at) ?? Date.now(),
        }],
    })
    return { ok: true, note: "dispute" }
}

type PolarSubscription = {
    id?: string
    status?: string
    customer_id?: string
    product_id?: string
    current_period_end?: string | null
    ends_at?: string | null
    trial_end?: string | null
    trial_ends_at?: string | null
    cancel_at_period_end?: boolean
    metadata?: Record<string, unknown>
    customer?: { id?: string; email?: string }
    product?: { id?: string; metadata?: Record<string, unknown> }
}

const ms = (value: unknown) => {
    if (typeof value !== "string") return undefined
    const t = Date.parse(value)
    return Number.isFinite(t) ? t : undefined
}

export const handleWebhook = internalAction({
    args: { body: v.string(), id: v.string(), timestamp: v.string(), signature: v.string() },
    handler: async (ctx, args): Promise<{ ok: boolean; note?: string }> => {
        if (!(await verify(args.body, { id: args.id, timestamp: args.timestamp, signature: args.signature }))) {
            return { ok: false, note: "bad signature" }
        }

        let event: { type?: string; data?: PolarSubscription }
        try { event = JSON.parse(args.body) } catch { return { ok: false, note: "unreadable" } }

        // Refunds and chargebacks: money going back out, which the owner needs to see on the billing
        // screen the same way it showed for Stripe.
        if (event.type?.startsWith("refund.")) return await recordRefund(ctx, event)
        // order.refunded carries the Order (a cumulative refunded_amount), not the Refund; the refund.* events
        // above already wrote the real rows, so recording this too would list the same money twice.
        if (event.type === "order.refunded") return { ok: true, note: "order-level, covered by refund events" }
        if (event.type?.startsWith("dispute.")) return await recordDispute(ctx, event)

        // Everything else is a money movement Polar already records; acknowledging it stops the retries.
        if (!event.type?.startsWith("subscription.")) return { ok: true, note: "ignored" }

        const sub = event.data ?? {}
        const customerId = sub.customer_id ?? sub.customer?.id
        const subscriptionId = sub.id
        if (!customerId || !subscriptionId) return { ok: true, note: "incomplete" }

        // The product id is the plan. Its metadata is the fallback, for a product added in Polar that
        // nobody has put in the settings yet.
        const productId = sub.product_id ?? sub.product?.id ?? ""
        const fromSettings = productId ? planForProduct(productId) : null
        const meta = sub.product?.metadata ?? {}
        const fromMetadata = PAID.includes(meta.plan as PaidPlan)
            ? { plan: meta.plan as PaidPlan, interval: meta.interval === "year" ? ("year" as const) : ("month" as const) }
            : null
        const hit = fromSettings ?? fromMetadata

        const result = await ctx.runMutation(internal.billing.applySubscription, {
            provider: "polar",
            // Polar's own signed message id. A composite of status and period end looked tidier but
            // collided: cancelling at period end changes neither, so the event that records it would
            // have been thrown away as a duplicate and the workspace would never show as cancelling.
            eventId: `polar:${args.id}`,
            workspaceId: typeof sub.metadata?.workspaceId === "string" ? sub.metadata.workspaceId : undefined,
            customerId,
            subscriptionId,
            status: sub.status ?? "active",
            plan: hit?.plan,
            interval: hit?.interval,
            periodEnd: ms(sub.current_period_end) ?? ms(sub.ends_at),
            // its own field: a trial can end before the period does, and the screen says which date
            trialEnd: ms(sub.trial_end) ?? ms(sub.trial_ends_at),
            cancelAtPeriodEnd: !!sub.cancel_at_period_end,
        })
        return { ok: true, note: result }
    },
})
