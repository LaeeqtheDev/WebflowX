// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { internal } from "../convex/_generated/api"
import { planForProduct, productEnv, configured } from "../convex/polar"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")

// Built at runtime rather than written out: a literal in the shape of a signing secret trips secret
// scanners, and a test fixture setting off that alarm teaches everyone to ignore it.
const base64 = (text: string) => btoa(text)
const SECRET = `whsec_${base64("not-a-real-secret-only-for-tests")}`
const WRONG_SECRET = `whsec_${base64("a-different-key-entirely")}`
const PRODUCTS = {
  POLAR_PRODUCT_STARTUP_MONTH: "p-startup-month",
  POLAR_PRODUCT_STARTUP_YEAR: "p-startup-year",
  POLAR_PRODUCT_GROWTH_MONTH: "p-growth-month",
  POLAR_PRODUCT_GROWTH_YEAR: "p-growth-year",
  POLAR_PRODUCT_ENTERPRISE_MONTH: "p-enterprise-month",
  POLAR_PRODUCT_ENTERPRISE_YEAR: "p-enterprise-year",
}
const setEnv = () => {
  for (const [k, value] of Object.entries(PRODUCTS)) vi.stubEnv(k, value)
  vi.stubEnv("POLAR_ACCESS_TOKEN", "polar_at_test")
  vi.stubEnv("POLAR_WEBHOOK_SECRET", SECRET)
}
afterEach(() => vi.unstubAllEnvs())

/** Signs a body the way Polar does: HMAC-SHA256 over "id.timestamp.body", base64, prefixed "v1,". */
const sign = async (body: string, id: string, timestamp: string, secret = SECRET) => {
  const raw = secret.replace(/^whsec_/, "")
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`))
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(mac)))}`
}

describe("which plan a Polar product is", () => {
  it("maps every product in both directions", () => {
    setEnv()
    expect(planForProduct("p-startup-month")).toEqual({ plan: "startup", interval: "month" })
    expect(planForProduct("p-growth-year")).toEqual({ plan: "growth", interval: "year" })
    expect(planForProduct("p-enterprise-month")).toEqual({ plan: "enterprise", interval: "month" })
    expect(productEnv("startup", "year")).toBe("p-startup-year")
  })

  it("does not recognise a product we never configured", () => {
    setEnv()
    expect(planForProduct("something-else")).toBeNull()
  })

  it("is not configured without a token", () => {
    expect(configured()).toBe(false)
  })
})

describe("the Polar webhook", () => {
  const workspace = async (t: ReturnType<typeof convexTest>) =>
    await t.run(async (ctx) => {
      const user = await ctx.db.insert("users", { name: "Owner", email: "o@example.com" })
      return await ctx.db.insert("workspaces", { name: "W", userId: user, joinCode: "ABC123", plan: "free" })
    })

  const send = async (t: ReturnType<typeof convexTest>, body: object, o: { id?: string; timestamp?: string; signature?: string } = {}) => {
    const text = JSON.stringify(body)
    const id = o.id ?? "msg_1"
    const timestamp = o.timestamp ?? String(Math.floor(Date.now() / 1000))
    return await t.action(internal.polar.handleWebhook, {
      body: text, id, timestamp,
      signature: o.signature ?? (await sign(text, id, timestamp)),
    })
  }

  const event = (ws: Id<"workspaces">, over: Record<string, unknown> = {}) => ({
    type: "subscription.active",
    data: {
      id: "sub_1", status: "active", customer_id: "cus_1", product_id: "p-growth-month",
      current_period_end: "2027-04-01T00:00:00Z", cancel_at_period_end: false,
      metadata: { workspaceId: ws }, ...over,
    },
  })

  const planOf = async (t: ReturnType<typeof convexTest>, ws: Id<"workspaces">) =>
    await t.run(async (ctx) => await ctx.db.get(ws))

  it("puts the workspace on the plan that was bought", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    expect(await send(t, event(ws))).toMatchObject({ ok: true })
    const w = await planOf(t, ws)
    expect(w).toMatchObject({ plan: "growth", billingInterval: "month", billingStatus: "active", billingProvider: "polar", polarCustomerId: "cus_1", polarSubscriptionId: "sub_1" })
  })

  it("refuses a body that was not signed with our secret", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    const forged = await sign(JSON.stringify(event(ws)), "msg_1", String(Math.floor(Date.now() / 1000)), WRONG_SECRET)
    expect(await send(t, event(ws), { signature: forged })).toMatchObject({ ok: false })
    expect(await planOf(t, ws)).toMatchObject({ plan: "free" }) // nothing applied
  })

  it("refuses a replay of a request from hours ago", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    const old = String(Math.floor(Date.now() / 1000) - 3 * 60 * 60)
    expect(await send(t, event(ws), { timestamp: old })).toMatchObject({ ok: false })
    expect(await planOf(t, ws)).toMatchObject({ plan: "free" })
  })

  it("applies a retried delivery once", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    await send(t, event(ws), { id: "msg_same" })
    // Polar retries with the same message id, which is what makes it safe to key on
    expect(await send(t, event(ws), { id: "msg_same" })).toMatchObject({ note: "duplicate" })
  })

  it("puts a cancelled workspace back on Free", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    await send(t, event(ws))
    await send(t, { type: "subscription.canceled", data: { id: "sub_1", status: "canceled", customer_id: "cus_1", product_id: "p-growth-month", metadata: { workspaceId: ws } } }, { id: "msg_3" })
    const w = await planOf(t, ws)
    expect(w).toMatchObject({ plan: "free" })
    expect(w?.polarSubscriptionId).toBeFalsy()
  })

  it("reads the plan off the product's own metadata when the settings do not have it", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    await send(t, event(ws, { product_id: "p-made-in-polar-today", product: { id: "p-made-in-polar-today", metadata: { plan: "enterprise", interval: "year" } } }))
    expect(await planOf(t, ws)).toMatchObject({ plan: "enterprise", billingInterval: "year" })
  })

  it("takes the plan away when a trial runs out without a card", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    await send(t, event(ws, { status: "trialing", trial_end: "2027-03-20T00:00:00Z" }))
    expect(await planOf(t, ws)).toMatchObject({ plan: "growth", billingStatus: "trialing", billingTrialEnd: Date.parse("2027-03-20T00:00:00Z") })

    await send(t, { type: "subscription.updated", data: { id: "sub_1", status: "trial_ended", customer_id: "cus_1", product_id: "p-growth-month", metadata: { workspaceId: ws } } }, { id: "msg_trial_over" })
    expect(await planOf(t, ws)).toMatchObject({ plan: "free" })
  })

  it("records a change that leaves the status and dates alone", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    await send(t, event(ws))
    // cancelling at period end changes neither the status nor the period: a key made of those two
    // would have thrown this away as a repeat, and the workspace would never show as cancelling
    await send(t, event(ws, { cancel_at_period_end: true }), { id: "msg_cancelling" })
    expect(await planOf(t, ws)).toMatchObject({ plan: "growth", cancelAtPeriodEnd: true })
  })

  it("does not list the same refund twice when the order-level event arrives too", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    await t.run(async (ctx) => await ctx.db.patch(ws, { polarCustomerId: "cus_1", billingProvider: "polar" }))
    // the real refund, then the order saying it was refunded: only the first is a row
    await send(t, { type: "refund.created", data: { id: "ref_9", customer_id: "cus_1", order_id: "ord_9", amount: 4900, currency: "usd", status: "succeeded" } }, { id: "msg_ref" })
    expect(await send(t, { type: "order.refunded", data: { id: "ord_9", customer_id: "cus_1", refunded_amount: 4900 } }, { id: "msg_ord" })).toMatchObject({ ok: true })
    const rows = await t.run(async (ctx) => await ctx.db.query("billingAdjustments").collect())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ externalId: "ref_9", amount: 4900 })
  })

  it("ignores events that are not about a subscription", async () => {
    setEnv()
    const t = convexTest(schema, modules)
    const ws = await workspace(t)
    expect(await send(t, { type: "order.created", data: { id: "ord_1" } })).toMatchObject({ ok: true, note: "ignored" })
    expect(await planOf(t, ws)).toMatchObject({ plan: "free" })
  })
})
