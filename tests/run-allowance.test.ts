// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { agentRunLimit } from "../convex/limits"

const modules = import.meta.glob("../convex/**/*.ts")

const workspaceWith = async (plan: "free" | "startup" | "growth" | "enterprise", people: number, guests = 0) => {
  const t = convexTest(schema, modules)
  const ws = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Owner" })
    const id = await ctx.db.insert("workspaces", { name: "Crew", userId: owner, joinCode: "ABC123", plan })
    for (let i = 0; i < people; i++) {
      const u = await ctx.db.insert("users", { name: `P${i}` })
      await ctx.db.insert("members", { userId: u, workspaceId: id, role: i === 0 ? "admin" : "member" })
    }
    for (let i = 0; i < guests; i++) {
      const u = await ctx.db.insert("users", { name: `G${i}` })
      await ctx.db.insert("members", { userId: u, workspaceId: id, role: "guest" })
    }
    return id
  })
  return { t, ws }
}

describe("agent runs grow with the group", () => {
  it("a brand-new free workspace gets the bigger first-two-weeks allowance", async () => {
    const { t, ws } = await workspaceWith("free", 1)
    expect(await t.run((c) => agentRunLimit(c, ws))).toEqual({ limit: 25, plan: "free", trialDaysLeft: 14 })
  })

  it("adds a few for every other person on paid plans, and guests don't count", async () => {
    const startup = await workspaceWith("startup", 5)
    expect((await startup.t.run((c) => agentRunLimit(c, startup.ws))).limit).toBe(50 + 2 * 4)
    const growth = await workspaceWith("growth", 3)
    expect((await growth.t.run((c) => agentRunLimit(c, growth.ws))).limit).toBe(200 + 4 * 2)
  })

  it("never grows past a full workspace", async () => {
    const { t, ws } = await workspaceWith("startup", 100)
    expect((await t.run((c) => agentRunLimit(c, ws))).limit).toBe(50 + 2 * 74)
  })

  // Free is a flat allowance once the first two weeks are over: every run costs us money, so a big free
  // workspace must not keep adding runs.
  it("drops Free to a flat allowance after the first two weeks, however many people joined", async () => {
    const free = await workspaceWith("free", 40, 5)
    vi.useFakeTimers()
    try {
      vi.setSystemTime(Date.now() + 15 * 24 * 60 * 60_000)
      expect(await free.t.run((c) => agentRunLimit(c, free.ws))).toEqual({ limit: 5, plan: "free", trialDaysLeft: 0 })
    } finally {
      vi.useRealTimers()
    }
  })

  it("leaves Enterprise as it is", async () => {
    const { t, ws } = await workspaceWith("enterprise", 20)
    expect((await t.run((c) => agentRunLimit(c, ws))).limit).toBe(1_000)
  })
})
