// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup(plan: "free" | "startup" = "free") {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const outsider = await ctx.db.insert("users", { name: "Eve Outsider" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan })
    await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    return { owner, outsider, ws }
  })
  return { t, ids }
}

describe("writing assistant allowance", () => {
  it("counts each use and stops at the plan's monthly allowance", async () => {
    const { t, ids } = await setup("free")
    const first = await asUser(t, ids.owner).mutation(api.aiEdits.claim, { workspaceId: ids.ws })
    expect(first).toMatchObject({ allowed: true, cap: 20, plan: "free" })
    expect(first.allowed && first.left).toBe(19)

    await t.run(async (ctx) => {
      const row = await ctx.db.query("aiEditUsage").first()
      if (row) await ctx.db.patch(row._id, { count: 20 })
    })
    expect(await asUser(t, ids.owner).mutation(api.aiEdits.claim, { workspaceId: ids.ws })).toMatchObject({ allowed: false, reason: "limit", cap: 20 })
  })

  it("gives a paid plan a bigger allowance", async () => {
    const { t, ids } = await setup("startup")
    expect(await asUser(t, ids.owner).mutation(api.aiEdits.claim, { workspaceId: ids.ws })).toMatchObject({ allowed: true, cap: 300, plan: "startup" })
  })

  it("refuses someone who is not in the workspace, and counts nothing", async () => {
    const { t, ids } = await setup("free")
    expect(await asUser(t, ids.outsider).mutation(api.aiEdits.claim, { workspaceId: ids.ws })).toMatchObject({ allowed: false, reason: "auth" })
    expect(await t.run(async (ctx) => (await ctx.db.query("aiEditUsage").collect()).length)).toBe(0)
  })

  it("shows an admin what is left", async () => {
    const { t, ids } = await setup("free")
    await asUser(t, ids.owner).mutation(api.aiEdits.claim, { workspaceId: ids.ws })
    expect(await asUser(t, ids.owner).query(api.aiEdits.used, { workspaceId: ids.ws })).toEqual({ used: 1, cap: 20 })
    expect(await asUser(t, ids.outsider).query(api.aiEdits.used, { workspaceId: ids.ws })).toBeNull()
  })
})
