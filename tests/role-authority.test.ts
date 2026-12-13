// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

// Roles decide what everyone else in the workspace can do, so writing them belongs to the person who
// owns the workspace. Admins use the roles; they do not get to rewrite their own limits.
async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const admin = await ctx.db.insert("users", { name: "Adam Admin" })
    const plain = await ctx.db.insert("users", { name: "Mo Member" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan: "growth" })
    await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const adminM = await ctx.db.insert("members", { userId: admin, workspaceId: ws, role: "admin" })
    const plainM = await ctx.db.insert("members", { userId: plain, workspaceId: ws, role: "member" })
    return { owner, admin, plain, ws, adminM, plainM }
  })
  return { t, ids }
}

describe("only the owner writes roles", () => {
  it("stops an admin creating, changing or deleting a custom role", async () => {
    const { t, ids } = await setup()
    const role = { workspaceId: ids.ws, name: "Dispatcher", baseRole: "member" as const, permissions: ["uploadFiles"] }
    await expect(asUser(t, ids.admin).mutation(api.permissions.saveCustomRole, role)).rejects.toThrow(/only the workspace owner/i)

    const id = await asUser(t, ids.owner).mutation(api.permissions.saveCustomRole, role)
    await expect(asUser(t, ids.admin).mutation(api.permissions.deleteCustomRole, { workspaceId: ids.ws, id })).rejects.toThrow(/only the workspace owner/i)
    await asUser(t, ids.owner).mutation(api.permissions.deleteCustomRole, { workspaceId: ids.ws, id })
    expect((await asUser(t, ids.owner).query(api.permissions.rolePermissions, { workspaceId: ids.ws }))?.customRoles).toHaveLength(0)
  })

  it("stops an admin changing what a role is allowed to do", async () => {
    const { t, ids } = await setup()
    const change = { workspaceId: ids.ws, role: "member" as const, permissions: ["deleteMessages"] }
    await expect(asUser(t, ids.admin).mutation(api.permissions.setRolePermissions, change)).rejects.toThrow(/only the workspace owner/i)
    await asUser(t, ids.owner).mutation(api.permissions.setRolePermissions, change)
    expect((await asUser(t, ids.owner).query(api.permissions.rolePermissions, { workspaceId: ids.ws }))?.member).toContain("deleteMessages")
  })

  it("still lets an admin give an existing role to someone", async () => {
    const { t, ids } = await setup()
    const id = await asUser(t, ids.owner).mutation(api.permissions.saveCustomRole, { workspaceId: ids.ws, name: "Dispatcher", baseRole: "member" as const, permissions: ["uploadFiles"] })
    await asUser(t, ids.admin).mutation(api.members.setCustomRole, { id: ids.plainM, customRoleId: id })
    expect(await asUser(t, ids.plain).query(api.permissions.mine, { workspaceId: ids.ws })).toMatchObject({ customRoleName: "Dispatcher" })
  })

  it("keeps making admins to the owner alone", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.admin).mutation(api.members.update, { id: ids.plainM, role: "admin" })).rejects.toThrow(/only the workspace owner/i)
    await asUser(t, ids.owner).mutation(api.members.update, { id: ids.plainM, role: "admin" })
    expect(await asUser(t, ids.plain).query(api.permissions.mine, { workspaceId: ids.ws })).toMatchObject({ isAdmin: true })
  })
})
