// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

// The Members screen now offers rank changes and removal in place, so the rules behind those buttons
// are worth pinning down: the screen only ever offers what the server will actually allow.
async function setup() {
  vi.useFakeTimers()
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const admin = await ctx.db.insert("users", { name: "Adam Admin" })
    const other = await ctx.db.insert("users", { name: "Ada Second-Admin" })
    const plain = await ctx.db.insert("users", { name: "Mo Member" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan: "growth" })
    await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const adminM = await ctx.db.insert("members", { userId: admin, workspaceId: ws, role: "admin" })
    const otherM = await ctx.db.insert("members", { userId: other, workspaceId: ws, role: "admin" })
    const plainM = await ctx.db.insert("members", { userId: plain, workspaceId: ws, role: "member" })
    return { owner, admin, other, plain, ws, adminM, otherM, plainM }
  })
  return { t, ids }
}

describe("what an admin may do to other people", () => {
  it("cannot promote someone to admin, or demote another admin", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.admin).mutation(api.members.update, { id: ids.plainM, role: "admin" })).rejects.toThrow(/only the workspace owner/i)
    await expect(asUser(t, ids.admin).mutation(api.members.update, { id: ids.otherM, role: "member" })).rejects.toThrow(/only the workspace owner/i)
  })

  it("cannot remove another admin, because they are the same rank", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.admin).mutation(api.members.remove, { id: ids.otherM })).rejects.toThrow(/same or a higher role/i)
  })

  it("can still change and remove anyone below them", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.admin).mutation(api.members.update, { id: ids.plainM, role: "moderator" })
    expect(await asUser(t, ids.plain).query(api.permissions.mine, { workspaceId: ids.ws })).toMatchObject({ role: "moderator" })
    await asUser(t, ids.admin).mutation(api.members.remove, { id: ids.plainM })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await asUser(t, ids.plain).query(api.permissions.mine, { workspaceId: ids.ws })).toBeNull()
  })

  it("lets an admin leave on their own, which is why their row keeps a leave button", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.admin).mutation(api.members.remove, { id: ids.adminM })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await asUser(t, ids.admin).query(api.permissions.mine, { workspaceId: ids.ws })).toBeNull()
  })

  it("lets an ordinary member leave too", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.plain).mutation(api.members.remove, { id: ids.plainM })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await asUser(t, ids.plain).query(api.permissions.mine, { workspaceId: ids.ws })).toBeNull()
  })

  it("leaves the owner alone, whoever asks", async () => {
    const { t, ids } = await setup()
    const ownerM = await t.run(async (ctx) =>
      (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", ids.ws)).collect()).find((m) => m.userId === ids.owner)!._id)
    await expect(asUser(t, ids.admin).mutation(api.members.update, { id: ownerM, role: "member" })).rejects.toThrow(/owner's role can't be changed/i)
    await expect(asUser(t, ids.admin).mutation(api.members.remove, { id: ownerM })).rejects.toThrow(/owner can't be removed/i)
    await expect(asUser(t, ids.owner).mutation(api.members.remove, { id: ownerM })).rejects.toThrow(/owner can't be removed/i)
  })

  it("lets the owner do all of it", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.members.update, { id: ids.plainM, role: "admin" })
    expect(await asUser(t, ids.plain).query(api.permissions.mine, { workspaceId: ids.ws })).toMatchObject({ isAdmin: true })
    await asUser(t, ids.owner).mutation(api.members.update, { id: ids.otherM, role: "member" })
    await asUser(t, ids.owner).mutation(api.members.remove, { id: ids.otherM })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await asUser(t, ids.other).query(api.permissions.mine, { workspaceId: ids.ws })).toBeNull()
  })
})
