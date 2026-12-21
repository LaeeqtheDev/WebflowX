// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { fill } from "../convex/rules"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup(plan: "free" | "startup" = "free") {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan })
    const other = await ctx.db.insert("workspaces", { name: "Elsewhere", userId: owner, joinCode: "XYZ789" })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const general = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const foreign = await ctx.db.insert("channels", { name: "elsewhere", workspaceId: other })
    return { owner, dev, ws, ownerM, devM, general, foreign }
  })
  return { t, ids }
}

const rule = (ws: Id<"workspaces">, over: Record<string, unknown> = {}) => ({
  workspaceId: ws, name: "Celebrate", trigger: "task.completed" as const, action: "post" as const, text: "{person} finished {task}", enabled: true, ...over,
})

describe("automation rules", () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it("fills in the words in curly brackets", () => {
    expect(fill("{person} finished {task} in {meeting}{nope}", { person: "Ava", task: "Invoices" })).toBe("Ava finished Invoices in {nope}")
  })

  it("posts into a channel when a task is completed, as the rule's author", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws), channelId: ids.general })
    const taskId = await asUser(t, ids.dev).mutation(api.tasks.create, { workspaceId: ids.ws, title: "Send invoices", status: "todo", priority: "medium" })
    await asUser(t, ids.dev).mutation(api.tasks.update, { id: taskId, status: "done" })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const msgs = await t.run((ctx) => ctx.db.query("messages").collect())
    expect(msgs).toHaveLength(1)
    expect(msgs[0]).toMatchObject({ channelId: ids.general, memberId: ids.ownerM, agent: true, integrationName: "WebflowX Agent" })
    // the person is a real mention in the posted message, so it highlights and opens their profile
    expect(JSON.parse(msgs[0].body).ops).toEqual([
      { insert: "Dev Patel", attributes: { mention: ids.devM } },
      { insert: " finished " },
      { insert: "Send invoices" },
      { insert: "\n" },
    ])
  })

  it("tells a new person about a welcome post as the agent, not as the admin who set the rule up", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "Welcome new people", trigger: "member.joined", text: "Welcome, {member}!" }), channelId: ids.general })
    await t.run(async (ctx) => {
      const { fire } = await import("../convex/rules")
      await fire(ctx, ids.ws, "member.joined", { member: "Dev Patel", memberId: ids.devM })
    })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const msg = (await t.run((ctx) => ctx.db.query("messages").collect()))[0]
    expect(msg).toMatchObject({ agent: true, integrationName: "WebflowX Agent" })
    expect(msg.integrationName).not.toMatch(/automation/i)
    const seen = await asUser(t, ids.dev).query(api.notifications.get, { workspaceId: ids.ws })
    expect(seen).toHaveLength(1)
    expect(seen[0].sender?.user?.name).toBe("WebflowX Agent")
    expect(seen[0].sender?.user?.image).toBeUndefined()
    // a person's own mention still shows that person
    const ownerMsg = await t.run((ctx) => ctx.db.insert("messages", { memberId: ids.ownerM, workspaceId: ids.ws, channelId: ids.general, body: "{}" }))
    await t.run((ctx) => ctx.db.insert("notifications", { workspaceId: ids.ws, recipientId: ids.devM, senderId: ids.ownerM, type: "mention", read: false, messageId: ownerMsg, channelId: ids.general }))
    const all = await asUser(t, ids.dev).query(api.notifications.get, { workspaceId: ids.ws })
    expect(all.find((n) => n.messageId === ownerMsg)?.sender?.user?.name).toBe("Olivia Owner")
  })

  it("still shows the agent when the admin who set the automation up has been removed", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "Welcome new people", trigger: "member.joined", text: "Welcome, {member}!" }), channelId: ids.general })
    await t.run(async (ctx) => {
      const { fire } = await import("../convex/rules")
      await fire(ctx, ids.ws, "member.joined", { member: "Dev Patel", memberId: ids.devM })
    })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    await t.run((ctx) => ctx.db.delete(ids.ownerM)) // what removing a member does to their member row; the post stays
    const seen = await asUser(t, ids.dev).query(api.notifications.get, { workspaceId: ids.ws })
    expect(seen).toHaveLength(1)
    expect(seen[0].sender?.user?.name).toBe("WebflowX Agent")
  })

  it("creates a follow-up task when a meeting ends, and rules never trigger rules", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "Recap", trigger: "meeting.ended", action: "task", text: "Send recap for {meeting}" }) })
    await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "Loop", trigger: "task.created", action: "task", text: "again" }) })
    const meetingId = await t.run((ctx) => ctx.db.insert("meetings", { workspaceId: ids.ws, roomName: "r1", title: "Weekly sync", createdBy: ids.ownerM, startedAt: Date.now(), activeMembers: [ids.ownerM] }))
    await asUser(t, ids.owner).mutation(api.meetings.endForEveryone, { id: meetingId })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const tasks = await t.run((ctx) => ctx.db.query("tasks").collect())
    expect(tasks.map((x) => x.title)).toEqual(["Send recap for Weekly sync"])
  })

  it("does nothing while a rule is switched off", async () => {
    const { t, ids } = await setup()
    const id = await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws), channelId: ids.general })
    await asUser(t, ids.owner).mutation(api.rules.setEnabled, { id, enabled: false })
    const taskId = await asUser(t, ids.dev).mutation(api.tasks.create, { workspaceId: ids.ws, title: "A", status: "todo", priority: "low" })
    await asUser(t, ids.dev).mutation(api.tasks.update, { id: taskId, status: "done" })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await t.run((ctx) => ctx.db.query("messages").collect())).toHaveLength(0)
  })

  it("is for admins only, and a rule cannot post into another workspace's channel", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.dev).mutation(api.rules.save, { ...rule(ids.ws), channelId: ids.general })).rejects.toThrow(/Only the owner and admins/)
    await expect(asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws), channelId: ids.foreign })).rejects.toThrow(/Pick a channel/)
    await expect(asUser(t, ids.owner).mutation(api.rules.save, rule(ids.ws))).rejects.toThrow(/Pick a channel/)
  })

  // Two rules with the same name both fire, so the channel gets the message twice.
  it("refuses a second rule with the same name, however it is capitalised or spaced", async () => {
    const { t, ids } = await setup()
    const id = await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "Welcome new people" }), channelId: ids.general })
    await expect(asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "  welcome NEW people " }), channelId: ids.general }))
      .rejects.toThrow(/already have a rule called "Welcome new people"/)
    expect((await asUser(t, ids.owner).query(api.rules.list, { workspaceId: ids.ws }))?.rules).toHaveLength(1)

    // editing the rule that owns the name is still fine
    await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "Welcome new people" }), id, channelId: ids.general, text: "Hello {member}" })
    const after = await asUser(t, ids.owner).query(api.rules.list, { workspaceId: ids.ws })
    expect(after?.rules).toHaveLength(1)
    expect(after?.rules[0]).toMatchObject({ text: "Hello {member}" })
  })

  it("stops at the plan's rule limit", async () => {
    const { t, ids } = await setup("free")
    for (let i = 0; i < 3; i++) await asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: `R${i}` }), channelId: ids.general })
    await expect(asUser(t, ids.owner).mutation(api.rules.save, { ...rule(ids.ws, { name: "R4" }), channelId: ids.general })).rejects.toThrow(/LIMIT_REACHED:rules:3:free/)
    const view = await asUser(t, ids.dev).query(api.rules.list, { workspaceId: ids.ws })
    expect(view).toMatchObject({ admin: false, limit: 3 })
    expect(view?.rules).toHaveLength(3)
  })
})
