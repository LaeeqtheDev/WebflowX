// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { internal } from "../convex/_generated/api"
import { monthOf } from "../convex/aiSpend"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")

describe("what each workspace's AI costs us", () => {
  const setup = async () => {
    const t = convexTest(schema, modules)
    const ids = await t.run(async (ctx) => {
      const user = await ctx.db.insert("users", { name: "Owner" })
      const a = await ctx.db.insert("workspaces", { name: "A", userId: user, joinCode: "AAA111", plan: "startup" })
      const b = await ctx.db.insert("workspaces", { name: "B", userId: user, joinCode: "BBB222", plan: "startup" })
      return { a, b }
    })
    return { t, ids }
  }

  const spendOf = async (t: ReturnType<typeof convexTest>, workspaceId: Id<"workspaces">) =>
    await t.run(async (ctx) => (await ctx.db.query("aiSpend").collect()).find((r) => r.workspaceId === workspaceId && r.month === monthOf()) ?? null)

  it("adds calls up per workspace, and keeps two workspaces apart", async () => {
    const { t, ids } = await setup()
    await t.mutation(internal.aiSpend.add, { workspaceId: ids.a, tokens: 1_000, costUsd: 0.002 })
    await t.mutation(internal.aiSpend.add, { workspaceId: ids.a, tokens: 500, costUsd: 0.001 })
    await t.mutation(internal.aiSpend.add, { workspaceId: ids.b, tokens: 9_000, costUsd: 0.02 })

    expect(await spendOf(t, ids.a)).toMatchObject({ tokens: 1_500, calls: 2, costUsd: 0.003 })
    expect(await spendOf(t, ids.b)).toMatchObject({ tokens: 9_000, calls: 1, costUsd: 0.02 })
  })

  it("ignores a call that used nothing, so empty rows never pile up", async () => {
    const { t, ids } = await setup()
    await t.mutation(internal.aiSpend.add, { workspaceId: ids.a, tokens: 0, costUsd: 0 })
    expect(await spendOf(t, ids.a)).toBeNull()
  })

  it("never records a negative cost", async () => {
    const { t, ids } = await setup()
    await t.mutation(internal.aiSpend.add, { workspaceId: ids.a, tokens: 100, costUsd: -5 })
    expect(await spendOf(t, ids.a)).toMatchObject({ costUsd: 0 })
  })
})
