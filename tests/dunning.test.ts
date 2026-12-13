// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

// A card fails and nothing in the app says so: the workspace quietly drops to Free weeks later. Both
// providers chase the card themselves, but silence from us is how a paying customer becomes a free one.
async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia", email: "olivia@example.com" })
    const other = await ctx.db.insert("users", { name: "Sam" })
    const ws = await ctx.db.insert("workspaces", {
      name: "Routelane", userId: owner, joinCode: "ABC123", plan: "startup",
      polarCustomerId: "cus_1", polarSubscriptionId: "sub_1", billingProvider: "polar", billingStatus: "active",
    })
    await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    await ctx.db.insert("members", { userId: other, workspaceId: ws, role: "member" })
    return { owner, other, ws }
  })
  return { t, ids }
}

const setStatus = (t: ReturnType<typeof convexTest>, ws: Id<"workspaces">, status: string) =>
  t.mutation(internal.billing.applySubscription, {
    provider: "polar", eventId: `evt-${status}-${Math.random()}`, workspaceId: ws,
    customerId: "cus_1", subscriptionId: "sub_1", status, plan: "startup", interval: "month", cancelAtPeriodEnd: false,
  })

describe("when a card fails", () => {
  it("tells the owner, and nobody else", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    await setStatus(t, ids.ws, "past_due")
    expect(await asUser(t, ids.owner).query(api.billing.needsAttention, { workspaceId: ids.ws })).toEqual({ reason: "past_due" })
    // the rest of the team cannot fix it, and telling them only worries them
    expect(await asUser(t, ids.other).query(api.billing.needsAttention, { workspaceId: ids.ws })).toBeNull()
  })

  it("keeps the plan while the card is being retried", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    await setStatus(t, ids.ws, "past_due")
    expect(await t.run(async (ctx) => (await ctx.db.get(ids.ws))?.plan)).toBe("startup")
  })

  it("says something different once the payments have stopped", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    await setStatus(t, ids.ws, "past_due")
    await t.run(async (ctx) => await ctx.db.patch(ids.ws, { billingStatus: "unpaid", plan: "free" }))
    expect(await asUser(t, ids.owner).query(api.billing.needsAttention, { workspaceId: ids.ws })).toEqual({ reason: "unpaid" })
  })

  it("says nothing at all while the card is working", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    await setStatus(t, ids.ws, "active")
    expect(await asUser(t, ids.owner).query(api.billing.needsAttention, { workspaceId: ids.ws })).toBeNull()
  })
})

describe("rows written before the stripeId rename", () => {
  it("still validate, and the backfill gives them their new id", async () => {
    const { t, ids } = await setup()
    // the old shape: stripeId only. The schema must accept it, or the deploy is refused.
    await t.run(async (ctx) => {
      await ctx.db.insert("billingAdjustments", { workspaceId: ids.ws, kind: "refund", stripeId: "re_old", chargeId: "ch_1", amount: 2900, currency: "usd", status: "succeeded", createdAt: 1 })
    })
    expect(await t.mutation(internal.billing.backfillAdjustmentIds, {})).toEqual({ fixed: 1 })
    expect(await t.mutation(internal.billing.backfillAdjustmentIds, {})).toEqual({ fixed: 0 })
    const rows = await t.run(async (ctx) => await ctx.db.query("billingAdjustments").collect())
    expect(rows[0]).toMatchObject({ externalId: "re_old", provider: "stripe" })
  })
})

describe("an update to a row written before the rename", () => {
  it("changes that row instead of adding a second one, backfill or not", async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      await ctx.db.insert("billingAdjustments", { workspaceId: ids.ws, kind: "dispute", stripeId: "dp_old", chargeId: "ch_1", amount: 2900, currency: "usd", status: "needs_response", createdAt: 1 })
    })
    await t.mutation(internal.billing.applyAdjustments, {
      provider: "polar", customerId: "cus_1",
      items: [{ kind: "dispute", externalId: "dp_old", chargeId: "ch_1", amount: 2900, currency: "usd", status: "lost", createdAt: 2 }],
    })
    const rows = await t.run(async (ctx) => await ctx.db.query("billingAdjustments").collect())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: "lost", externalId: "dp_old" })
  })
})

describe("a workspace with a long history", () => {
  it("still finds an old-format row when more than 500 other rows come before it", async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      await ctx.db.insert("billingAdjustments", { workspaceId: ids.ws, kind: "dispute", stripeId: "dp_old", chargeId: "ch_1", amount: 2900, currency: "usd", status: "needs_response", createdAt: 100000 })
      // the workspace's list is oldest first, so a scan capped at 500 from the start stops before this newest row
      for (let i = 0; i < 520; i++) await ctx.db.insert("billingAdjustments", { workspaceId: ids.ws, kind: "refund", externalId: `ref_${i}`, chargeId: `ch_${i}`, amount: 100, currency: "usd", status: "succeeded", createdAt: 1000 + i })
    })
    await t.mutation(internal.billing.applyAdjustments, {
      provider: "polar", customerId: "cus_1",
      items: [{ kind: "dispute", externalId: "dp_old", chargeId: "ch_1", amount: 2900, currency: "usd", status: "lost", createdAt: 5000 }],
    })
    const disputes = await t.run(async (ctx) => (await ctx.db.query("billingAdjustments").collect()).filter((r) => r.kind === "dispute"))
    expect(disputes).toHaveLength(1)
    expect(disputes[0]).toMatchObject({ status: "lost", externalId: "dp_old" })
  })
})

describe("refunds and chargebacks through Polar", () => {
  it("shows a refund on the owner's billing screen", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    await t.mutation(internal.billing.applyAdjustments, {
      provider: "polar", customerId: "cus_1",
      items: [{ kind: "refund", externalId: "ref_1", chargeId: "ord_1", amount: 4900, currency: "usd", status: "succeeded", createdAt: Date.now() }],
    })
    const billing = await asUser(t, ids.owner).query(api.billing.get, { workspaceId: ids.ws })
    expect(billing?.adjustments).toMatchObject([{ kind: "refund", amount: 4900, status: "succeeded" }])
  })

  it("updates a chargeback rather than listing it twice", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    const dispute = (status: string) => t.mutation(internal.billing.applyAdjustments, {
      provider: "polar", customerId: "cus_1",
      items: [{ kind: "dispute" as const, externalId: "dis_1", chargeId: "ord_1", amount: 4900, currency: "usd", status, createdAt: Date.now() }],
    })
    await dispute("open")
    await dispute("lost")
    const billing = await asUser(t, ids.owner).query(api.billing.get, { workspaceId: ids.ws })
    expect(billing?.adjustments).toHaveLength(1)
    expect(billing?.adjustments[0]).toMatchObject({ status: "lost" })
  })

  it("keeps one workspace's refunds away from another's", async () => {
    vi.useFakeTimers()
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      const u = await ctx.db.insert("users", { name: "Someone else" })
      await ctx.db.insert("workspaces", { name: "Other", userId: u, joinCode: "ZZZ999", plan: "startup", polarCustomerId: "cus_2" })
    })
    await t.mutation(internal.billing.applyAdjustments, {
      provider: "polar", customerId: "cus_2",
      items: [{ kind: "refund", externalId: "ref_2", chargeId: "ord_2", amount: 100, currency: "usd", status: "succeeded", createdAt: Date.now() }],
    })
    const billing = await asUser(t, ids.owner).query(api.billing.get, { workspaceId: ids.ws })
    expect(billing?.adjustments).toHaveLength(0)
  })
})

describe("moving a workspace off a Stripe test subscription", () => {
  const withStripe = async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      await ctx.db.patch(ids.ws, { plan: "enterprise", stripeCustomerId: "cus_s", stripeSubscriptionId: "sub_s", billingProvider: "stripe", billingStatus: "active", polarCustomerId: undefined, polarSubscriptionId: undefined })
    })
    return { t, ids }
  }
  const run = async (key: string | undefined, f: (r: Awaited<ReturnType<typeof withStripe>>) => Promise<unknown>) => {
    const was = process.env.STRIPE_SECRET_KEY
    if (key === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = key
    try { return await f(await withStripe()) } finally { if (was === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = was }
  }

  it("clears the Stripe fields and returns the workspace to Free, so checkout goes through Polar", async () => {
    // Polar has to be set up for "goes through Polar" to be true: a workspace with no provider takes whichever one is configured
    const polar = { POLAR_ACCESS_TOKEN: "t", POLAR_PRODUCT_STARTUP_MONTH: "a", POLAR_PRODUCT_GROWTH_MONTH: "b", POLAR_PRODUCT_ENTERPRISE_MONTH: "c" }
    const was = Object.fromEntries(Object.keys(polar).map((k) => [k, process.env[k]]))
    Object.assign(process.env, polar)
    try { await run("sk_test_abc", async ({ t, ids }) => {
      const r = await t.mutation(internal.billing.detachTestStripe, { workspaceId: ids.ws })
      expect(r.done).toBe(true)
      const ws = await t.run(async (ctx) => await ctx.db.get(ids.ws))
      expect(ws).toMatchObject({ plan: "free" })
      expect(ws?.stripeSubscriptionId).toBeUndefined()
      expect(ws?.billingProvider).toBeUndefined()
      const billing = await asUser(t, ids.owner).query(api.billing.get, { workspaceId: ids.ws })
      expect(billing?.provider).toBe("polar")
    }) } finally { for (const [k, v] of Object.entries(was)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }
  })

  it("refuses when Stripe is on a live key, because that subscription may be real", async () => {
    await run("sk_live_abc", async ({ t, ids }) => {
      const r = await t.mutation(internal.billing.detachTestStripe, { workspaceId: ids.ws })
      expect(r.done).toBe(false)
      const ws = await t.run(async (ctx) => await ctx.db.get(ids.ws))
      expect(ws).toMatchObject({ plan: "enterprise", stripeSubscriptionId: "sub_s" })
    })
  })

  it("leaves a workspace that already pays through Polar alone", async () => {
    await run("sk_test_abc", async ({ t, ids }) => {
      await t.run(async (ctx) => { await ctx.db.patch(ids.ws, { polarSubscriptionId: "sub_p" }) })
      const r = await t.mutation(internal.billing.detachTestStripe, { workspaceId: ids.ws })
      expect(r.done).toBe(false)
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))?.plan).toBe("enterprise")
    })
  })
})

describe("cutting a workspace loose from a Stripe test subscription", () => {
  const polarEnv = { POLAR_ACCESS_TOKEN: "t", POLAR_PRODUCT_STARTUP_MONTH: "a", POLAR_PRODUCT_GROWTH_MONTH: "b", POLAR_PRODUCT_ENTERPRISE_MONTH: "c" }
  const withEnv = async (env: Record<string, string | undefined>, f: () => Promise<void>) => {
    const was = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]))
    for (const [k, v] of Object.entries(env)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
    try { await f() } finally { for (const [k, v] of Object.entries(was)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }
  }
  const stripeWorkspace = async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      await ctx.db.patch(ids.ws, { plan: "enterprise", stripeCustomerId: "cus_s", stripeSubscriptionId: "sub_s", billingProvider: "stripe", billingStatus: "active", polarCustomerId: undefined, polarSubscriptionId: undefined })
    })
    return { t, ids }
  }
  const stripeEvent = (t: ReturnType<typeof convexTest>, ws: Id<"workspaces">, status: string) =>
    t.mutation(internal.billing.applySubscription, {
      provider: "stripe", eventId: `evt-${status}-${Math.random()}`, workspaceId: ws,
      customerId: "cus_s", subscriptionId: "sub_s", status, plan: "enterprise", interval: "month", cancelAtPeriodEnd: false,
    })

  it("refuses when the Stripe key is missing, because nothing then proves the subscription is fake", async () => {
    await withEnv({ STRIPE_SECRET_KEY: undefined }, async () => {
      const { t, ids } = await stripeWorkspace()
      expect((await t.mutation(internal.billing.detachTestStripe, { workspaceId: ids.ws })).done).toBe(false)
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))).toMatchObject({ plan: "enterprise", stripeSubscriptionId: "sub_s" })
    })
  })

  it("ignores a later event from the old subscription, so it cannot attach itself again", async () => {
    await withEnv({ STRIPE_SECRET_KEY: "sk_test_abc", ...polarEnv }, async () => {
      const { t, ids } = await stripeWorkspace()
      await t.mutation(internal.billing.detachTestStripe, { workspaceId: ids.ws })
      expect(await stripeEvent(t, ids.ws, "active")).toBe("ignored")
      expect(await stripeEvent(t, ids.ws, "canceled")).toBe("ignored")
      const ws = await t.run(async (ctx) => await ctx.db.get(ids.ws))
      expect(ws).toMatchObject({ plan: "free" })
      expect(ws?.stripeSubscriptionId).toBeUndefined()
      expect(ws?.billingProvider).toBeUndefined()
    })
  })

  it("puts the workspace on Custom, and no billing event can change that afterwards", async () => {
    await withEnv({ STRIPE_SECRET_KEY: "sk_test_abc" }, async () => {
      const { t, ids } = await stripeWorkspace()
      expect((await t.mutation(internal.billing.giveCustomPlan, { workspaceId: ids.ws })).done).toBe(true)
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))).toMatchObject({ plan: "custom" })
      // the old subscription ending, and a brand-new one starting, both leave it alone
      expect(await stripeEvent(t, ids.ws, "canceled")).toBe("ignored")
      expect(await t.mutation(internal.billing.applySubscription, {
        provider: "polar", eventId: "polar:new", workspaceId: ids.ws, customerId: "cus_p", subscriptionId: "sub_p", status: "active", plan: "startup", interval: "month", cancelAtPeriodEnd: false,
      })).toBe("ignored")
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))?.plan).toBe("custom")
    })
  })

  it("sets Custom on a workspace with no Stripe history without needing any Stripe key", async () => {
    await withEnv({ STRIPE_SECRET_KEY: undefined }, async () => {
      const { t, ids } = await setup()
      await t.run(async (ctx) => { await ctx.db.patch(ids.ws, { plan: "free", polarCustomerId: undefined, polarSubscriptionId: undefined, billingProvider: undefined }) })
      expect((await t.mutation(internal.billing.giveCustomPlan, { workspaceId: ids.ws })).done).toBe(true)
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))?.plan).toBe("custom")
    })
  })

  it("will not set Custom over a live Stripe key, or over a workspace that pays through Polar", async () => {
    await withEnv({ STRIPE_SECRET_KEY: "sk_live_abc" }, async () => {
      const { t, ids } = await stripeWorkspace()
      expect((await t.mutation(internal.billing.giveCustomPlan, { workspaceId: ids.ws })).done).toBe(false)
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))?.plan).toBe("enterprise")
    })
    await withEnv({ STRIPE_SECRET_KEY: "sk_test_abc" }, async () => {
      const { t, ids } = await setup() // pays through Polar
      expect((await t.mutation(internal.billing.giveCustomPlan, { workspaceId: ids.ws })).done).toBe(false)
      expect((await t.run(async (ctx) => await ctx.db.get(ids.ws)))?.plan).toBe("startup")
    })
  })
})
