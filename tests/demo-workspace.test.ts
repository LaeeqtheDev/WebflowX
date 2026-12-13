// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { DEMO_SETS } from "../convex/demoContent"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

const newUser = async (t: ReturnType<typeof convexTest>, name = "Sam Signup") =>
  await t.run(async (ctx) => ctx.db.insert("users", { name }))

describe("the example workspace", () => {
  it("is filled in, and matches the template they picked", async () => {
    const t = convexTest(schema, modules)
    const user = await newUser(t)
    const wsId = await asUser(t, user).mutation(api.demoWorkspace.create, { template: "agency" })

    const made = await t.run(async (ctx) => {
      const ws = await ctx.db.get(wsId)
      const channels = await ctx.db.query("channels").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wsId)).collect()
      const tasks = await ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", wsId)).collect()
      const messages = await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wsId)).collect()
      const meetings = await ctx.db.query("meetings").withIndex("by_workspace_id", (q) => q.eq("workspaceId", wsId)).collect()
      const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wsId)).collect()
      return { ws, channels, tasks, messages, meetings, members }
    })

    expect(made.ws?.isDemo).toBe(true)
    expect(made.ws?.name).toBe(DEMO_SETS.agency.name)
    expect(made.channels.map((c) => c.name).sort()).toEqual(["clients", "delivery", "design", "general"])
    expect(made.tasks).toHaveLength(DEMO_SETS.agency.tasks.length)
    // a call that already turned itself into work: the meeting, its summary and the recap message
    expect(made.meetings[0]?.summary).toContain("Action items")
    expect(made.messages.some((m) => m.body.startsWith("Recap:"))).toBe(true)
    expect(made.members).toHaveLength(DEMO_SETS.agency.cast.length + 1)
    // one overdue task, so the board does not look suspiciously tidy
    expect(made.tasks.some((x) => x.dueDate && x.dueDate < Date.now())).toBe(true)
  })

  it("falls back to the dispatch example when they skipped the question", async () => {
    const t = convexTest(schema, modules)
    const user = await newUser(t)
    const wsId = await asUser(t, user).mutation(api.demoWorkspace.create, {})
    expect(await t.run(async (ctx) => (await ctx.db.get(wsId))?.name)).toBe(DEMO_SETS.dispatch.name)
  })

  it("gives one example each, not a new one every time", async () => {
    const t = convexTest(schema, modules)
    const user = await newUser(t)
    const first = await asUser(t, user).mutation(api.demoWorkspace.create, {})
    const second = await asUser(t, user).mutation(api.demoWorkspace.create, { template: "agency" })
    expect(second).toBe(first)
  })

  it("does not use up their one free workspace", async () => {
    const t = convexTest(schema, modules)
    const user = await newUser(t)
    await asUser(t, user).mutation(api.demoWorkspace.create, {})
    // Free allows one workspace; the example must not be the one
    const real = await asUser(t, user).mutation(api.workspaces.create, { name: "My real team" })
    expect(await t.run(async (ctx) => (await ctx.db.get(real))?.isDemo)).toBeFalsy()
  })

  it("is given a week to live once they have a workspace of their own, then clears itself up", async () => {
    const t = convexTest(schema, modules)
    const user = await newUser(t)
    const demo = await asUser(t, user).mutation(api.demoWorkspace.create, {})
    expect(await t.run(async (ctx) => (await ctx.db.get(demo))?.demoEndsAt)).toBeFalsy()

    await asUser(t, user).mutation(api.workspaces.create, { name: "My real team" })
    const endsAt = await t.run(async (ctx) => (await ctx.db.get(demo))?.demoEndsAt)
    expect(endsAt).toBeTypeOf("number")

    // nothing happens while the week is still running
    expect(await t.mutation(internal.demoWorkspace.pruneExpired, {})).toBe(0)
    expect(await t.run(async (ctx) => (await ctx.db.get(demo)))).not.toBeNull()

    vi.useFakeTimers()
    try {
      vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60_000)
      expect(await t.mutation(internal.demoWorkspace.pruneExpired, {})).toBe(1)
    } finally {
      vi.useRealTimers()
    }
    expect(await t.run(async (ctx) => await ctx.db.get(demo))).toBeNull()
    expect(await t.run(async (ctx) => (await ctx.db.query("messages").collect()).length)).toBe(0)
    expect(await t.run(async (ctx) => (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", demo)).collect()).length)).toBe(0)
  })

  it("can be deleted by its owner and nobody else", async () => {
    const t = convexTest(schema, modules)
    const user = await newUser(t)
    const other = await newUser(t, "Nosy Neighbour")
    const demo = await asUser(t, user).mutation(api.demoWorkspace.create, {})
    await expect(asUser(t, other).mutation(api.demoWorkspace.remove, { workspaceId: demo })).rejects.toThrow(/isn't yours/i)

    const real = await asUser(t, user).mutation(api.workspaces.create, { name: "My real team" })
    await expect(asUser(t, user).mutation(api.demoWorkspace.remove, { workspaceId: real })).rejects.toThrow(/isn't an example/i)
    expect(await asUser(t, user).mutation(api.demoWorkspace.remove, { workspaceId: demo })).toBe(true)
  })
})
