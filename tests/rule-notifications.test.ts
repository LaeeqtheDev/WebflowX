// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

// A rule writes its message straight into the table, which skipped the step that turns an @mention
// into a notification: the welcome rule greeted someone by name and they never heard about it.
async function setup() {
  vi.useFakeTimers()
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia" })
    const joiner = await ctx.db.insert("users", { name: "Areeba Khan" })
    const ws = await ctx.db.insert("workspaces", { name: "North Foundry", userId: owner, joinCode: "ABC123", plan: "growth" })
    const admin = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const channel = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    await ctx.db.insert("automationRules", {
      workspaceId: ws, name: "Welcome new people", trigger: "member.joined", action: "post",
      channelId: channel, text: "Welcome aboard, {member}! 🎉", enabled: true, createdBy: admin,
    })
    const rule = (await ctx.db.query("automationRules").collect())[0]._id
    return { owner, joiner, ws, admin, channel, rule }
  })
  return { t, ids }
}

const notificationsFor = async (t: ReturnType<typeof convexTest>, member: Id<"members">) =>
  await t.run(async (ctx) => (await ctx.db.query("notifications").collect()).filter((n) => n.recipientId === member))

describe("the welcome rule", () => {
  it("tells the person it welcomed", async () => {
    const { t, ids } = await setup()
    const joined = await t.run(async (ctx) => await ctx.db.insert("members", { userId: ids.joiner, workspaceId: ids.ws, role: "member" }))

    await t.mutation(internal.rules.run, { ruleIds: [ids.rule], vars: { member: "Areeba Khan", memberId: joined } })
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    const mine = await notificationsFor(t, joined)
    expect(mine, "the new member was greeted by name and told nothing").toHaveLength(1)
    expect(mine[0].type).toBe("mention")
  })

  it("posts the welcome as a real mention, not just their name", async () => {
    const { t, ids } = await setup()
    const joined = await t.run(async (ctx) => await ctx.db.insert("members", { userId: ids.joiner, workspaceId: ids.ws, role: "member" }))
    await t.mutation(internal.rules.run, { ruleIds: [ids.rule], vars: { member: "Areeba Khan", memberId: joined } })
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    const posted = await t.run(async (ctx) => (await ctx.db.query("messages").collect())[0])
    const ops = JSON.parse(posted.body).ops as { insert: string; attributes?: { mention?: string } }[]
    expect(ops.find((o) => o.attributes?.mention === joined)).toBeTruthy()
  })

  it("does not notify anyone it did not mention", async () => {
    const { t, ids } = await setup()
    const joined = await t.run(async (ctx) => await ctx.db.insert("members", { userId: ids.joiner, workspaceId: ids.ws, role: "member" }))
    await t.mutation(internal.rules.run, { ruleIds: [ids.rule], vars: { member: "Areeba Khan", memberId: joined } })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await notificationsFor(t, ids.admin)).toHaveLength(0)
    expect(await asUser(t, ids.joiner).query(api.notifications.get, { workspaceId: ids.ws })).toHaveLength(1)
  })
})
