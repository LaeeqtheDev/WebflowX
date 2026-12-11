// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })
const body = JSON.stringify({ ops: [{ insert: "hi\n" }] })

async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan: "free" })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const general = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const convo = await ctx.db.insert("conversations", { workspaceId: ws, memberOneId: ownerM, memberTwoId: devM })
    return { owner, dev, ws, ownerM, devM, general, convo }
  })
  return { t, ids }
}

describe("workspace insights", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-12T10:00:00Z")) })
  afterEach(() => vi.useRealTimers())

  it("is for owners and admins only", async () => {
    const { t, ids } = await setup()
    expect(await asUser(t, ids.dev).query(api.insights.get, { workspaceId: ids.ws })).toEqual({ allowed: false })
    expect(await t.query(api.insights.get, { workspaceId: ids.ws })).toBeNull()
  })

  it("counts people's channel messages, not DMs, agents or integrations", async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      for (let i = 0; i < 3; i++) await ctx.db.insert("messages", { body, memberId: ids.devM, workspaceId: ids.ws, channelId: ids.general })
      await ctx.db.insert("messages", { body, memberId: ids.ownerM, workspaceId: ids.ws, channelId: ids.general })
      await ctx.db.insert("messages", { body, memberId: ids.ownerM, workspaceId: ids.ws, channelId: ids.general, agent: true })
      await ctx.db.insert("messages", { body, memberId: ids.ownerM, workspaceId: ids.ws, channelId: ids.general, integrationName: "GitHub" })
      await ctx.db.insert("messages", { body, memberId: ids.ownerM, workspaceId: ids.ws, conversationId: ids.convo })
    })
    const r = await asUser(t, ids.owner).query(api.insights.get, { workspaceId: ids.ws })
    if (!r || !r.allowed) throw new Error("expected insights")
    expect(r.messages.now).toBe(4)
    expect(r.channels.busiest).toEqual([{ name: "general", count: 4 }])
    expect(r.hours.reduce((a, b) => a + b, 0)).toBe(4)
    expect(r.hours[6 * 24 + 10]).toBe(4) // Saturday 10:00 UTC
    expect(r.people).toMatchObject({ active: 2, total: 2, silent: 0 })
    expect(r.series).toHaveLength(30)
  })

  it("summarises task flow, workload and meetings", async () => {
    const { t, ids } = await setup()
    const day = 86_400_000
    await t.run(async (ctx) => {
      const base = { workspaceId: ids.ws, createdBy: ids.ownerM, priority: "medium" as const }
      await ctx.db.insert("tasks", { ...base, title: "a", status: "done", assigneeId: ids.devM, updatedAt: Date.now() })
      await ctx.db.insert("tasks", { ...base, title: "b", status: "todo", dueDate: Date.now() - day })
      await ctx.db.insert("tasks", { ...base, title: "c", status: "in_progress" })
      await ctx.db.insert("meetings", { workspaceId: ids.ws, roomName: "r1", title: "Sync", createdBy: ids.ownerM, startedAt: Date.now() - 3_600_000, endedAt: Date.now() - 1_800_000 })
      await ctx.db.insert("meetings", { workspaceId: ids.ws, roomName: "r2", title: "Sample", createdBy: ids.ownerM, startedAt: Date.now() - 3_600_000, endedAt: Date.now(), sample: true })
      await ctx.db.insert("voiceUsage", { workspaceId: ids.ws, month: "2026-12", seconds: 125 })
    })
    const r = await asUser(t, ids.owner).query(api.insights.get, { workspaceId: ids.ws })
    if (!r || !r.allowed) throw new Error("expected insights")
    expect(r.flow).toMatchObject({ created: 3, finished: 1, overdue: 1 })
    expect(r.flow.avgDaysToFinish).toBe(0)
    expect(r.workload).toEqual([])
    expect(r.unassigned).toBe(2)
    expect(r.meetings).toEqual({ count: 1, minutes: 30 })
    expect(r.people.total).toBe(2)
    expect(JSON.stringify(r)).not.toContain("voice")
  })

  it("switches range, compares with the period before and lists what is late", async () => {
    const { t, ids } = await setup()
    const day = 86_400_000
    await t.run(async (ctx) => {
      await ctx.db.insert("messages", { body, memberId: ids.devM, workspaceId: ids.ws, channelId: ids.general })
      const base = { workspaceId: ids.ws, createdBy: ids.ownerM, priority: "medium" as const, status: "todo" as const }
      await ctx.db.insert("tasks", { ...base, title: "Send the quote", assigneeId: ids.devM, dueDate: Date.now() - 3 * day })
    })
    const get = async (days?: number) => {
      const r = await asUser(t, ids.owner).query(api.insights.get, { workspaceId: ids.ws, days })
      if (!r || !r.allowed) throw new Error("expected insights")
      return r
    }
    expect((await get(7)).series).toHaveLength(7)
    expect((await get(90)).series).toHaveLength(90)
    expect((await get(5)).series).toHaveLength(30) // anything else falls back to 30
    const r = await get(30)
    expect(r.messages).toEqual({ now: 1, before: 0 })
    expect(r.workload).toEqual([{ name: "Dev Patel", open: 1, late: 1 }])
    expect(r.overdueList).toEqual([{ title: "Send the quote", daysLate: 3, who: "Dev Patel" }])
  })
})
