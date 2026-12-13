// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })
const MONTH = 31 * 24 * 60 * 60_000

async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner", email: "olivia@bright.co" })
    const admin = await ctx.db.insert("users", { name: "Adam Admin", email: "adam@bright.co" })
    const quiet = await ctx.db.insert("users", { name: "Quinn Quiet", email: "quinn@bright.co" })
    const outsider = await ctx.db.insert("users", { name: "Eve Outsider" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan: "growth" })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    await ctx.db.insert("members", { userId: admin, workspaceId: ws, role: "admin" })
    const quietM = await ctx.db.insert("members", { userId: quiet, workspaceId: ws, role: "member" })

    // two-step is on for Quinn only (a signed-in user with it on needs a verified session, which these tests have no need of)
    await ctx.db.insert("twoFactor", { userId: quiet, secret: "s", enabled: true, backupCodes: [] })
    await ctx.db.insert("presence", { userId: owner, lastSeen: Date.now() })
    await ctx.db.insert("presence", { userId: quiet, lastSeen: Date.now() - MONTH })

    const channel = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const conv = await ctx.db.insert("conversations", { workspaceId: ws, memberOneId: ownerM, memberTwoId: quietM })
    await ctx.db.insert("messages", { body: "morning all", memberId: ownerM, workspaceId: ws, channelId: channel })
    await ctx.db.insert("messages", { body: "a private word", memberId: ownerM, workspaceId: ws, conversationId: conv })
    await ctx.db.insert("tasks", { workspaceId: ws, title: "Check the loads", status: "todo", priority: "medium", createdBy: ownerM })
    await ctx.db.insert("auditLog", { workspaceId: ws, actorId: ownerM, action: "member.role", detail: "Quinn: member → moderator" })
    await ctx.db.insert("auditLog", { workspaceId: ws, actorId: ownerM, action: "channel.delete", detail: "old-stuff" })
    return { owner, admin, quiet, outsider, ws, ownerM, quietM }
  })
  return { t, ids }
}

describe("who has access", () => {
  it("lists everyone with their role, two-step and when they were last here", async () => {
    const { t, ids } = await setup()
    const report = await asUser(t, ids.owner).query(api.reports.access, { workspaceId: ids.ws })
    expect(report?.summary).toMatchObject({ people: 3, guests: 0, admins: 2, withoutTwoFactor: 2, dormant: 2 })
    const olivia = report?.rows.find((r) => r.name === "Olivia Owner")
    expect(olivia).toMatchObject({ role: "owner", twoFactor: false, email: "olivia@bright.co" })
    expect(olivia?.permissions.length).toBeGreaterThan(10)
    expect(report?.rows.find((r) => r.name === "Quinn Quiet")).toMatchObject({ role: "member", twoFactor: true })
  })

  it("is for the owner and admins only", async () => {
    const { t, ids } = await setup()
    expect(await asUser(t, ids.admin).query(api.reports.access, { workspaceId: ids.ws })).not.toBeNull()
    const plainReport = await t.run(async (ctx) => {
      const user = await ctx.db.insert("users", { name: "Mo Member" })
      await ctx.db.insert("members", { userId: user, workspaceId: ids.ws, role: "member" })
      return user
    })
    expect(await asUser(t, plainReport).query(api.reports.access, { workspaceId: ids.ws })).toBeNull()
    await expect(asUser(t, ids.outsider).query(api.reports.access, { workspaceId: ids.ws })).rejects.toThrow()
  })
})

describe("what has been changing", () => {
  it("groups the admin actions and names who made them", async () => {
    const { t, ids } = await setup()
    const report = await asUser(t, ids.owner).query(api.reports.activity, { workspaceId: ids.ws, days: 30 })
    expect(report?.total).toBe(2)
    expect(report?.groups.find((g) => g.key === "deletions")?.count).toBe(1)
    expect(report?.top[0]).toMatchObject({ name: "Olivia Owner", count: 2 })
    expect(report?.recent[0]).toMatchObject({ by: "Olivia Owner" })
  })
})

describe("automatic backup", () => {
  it("is the owner's to switch on, not an admin's", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.admin).mutation(api.reports.setAutoBackup, { workspaceId: ids.ws, on: true })).rejects.toThrow(/only the workspace owner/i)
    expect(await asUser(t, ids.admin).query(api.reports.backups, { workspaceId: ids.ws })).toBeNull()
    await asUser(t, ids.owner).mutation(api.reports.setAutoBackup, { workspaceId: ids.ws, on: true })
    expect(await asUser(t, ids.owner).query(api.reports.backups, { workspaceId: ids.ws })).toMatchObject({ on: true, rows: [] })
  })

  it("takes a copy that holds the work but never direct messages", async () => {
    const { t, ids } = await setup()
    await t.action(internal.reports.runBackup, { workspaceId: ids.ws })
    const list = await asUser(t, ids.owner).query(api.reports.backups, { workspaceId: ids.ws })
    expect(list?.rows).toHaveLength(1)
    expect(list?.rows[0]).toMatchObject({ partial: false, counts: { members: 3, channels: 1, tasks: 1, messages: 1 } })
    expect(list?.rows[0].bytes).toBeGreaterThan(0)

    const snapshot = await t.run(async (ctx) => {
      const row = await ctx.db.query("backups").first()
      const blob = row ? await ctx.storage.get(row.storageId) : null
      return blob ? JSON.parse(await blob.text()) : null
    })
    expect(snapshot.messages.map((m: { body: string }) => m.body)).toEqual(["morning all"])
    expect(snapshot.workspace.name).toBe("Bright")
    expect(snapshot.tasks[0]).toMatchObject({ title: "Check the loads", assignee: null })
  })

  it("keeps only the last three copies", async () => {
    const { t, ids } = await setup()
    for (let i = 0; i < 6; i++) await t.action(internal.reports.runBackup, { workspaceId: ids.ws })
    expect((await asUser(t, ids.owner).query(api.reports.backups, { workspaceId: ids.ws }))?.rows).toHaveLength(3)
    expect(await t.run(async (ctx) => (await ctx.db.query("backups").collect()).length)).toBe(3)
  })

  it("only visits workspaces that asked for one", async () => {
    const { t, ids } = await setup()
    await t.action(internal.reports.monthlyBackups, {})
    expect(await t.run(async (ctx) => (await ctx.db.query("backups").collect()).length)).toBe(0)
    await asUser(t, ids.owner).mutation(api.reports.setAutoBackup, { workspaceId: ids.ws, on: true })
    await t.action(internal.reports.monthlyBackups, {})
    expect(await t.run(async (ctx) => (await ctx.db.query("backups").collect()).length)).toBe(1)
  })
})
