// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { nextRun } from "../convex/recurring"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup(plan: "free" | "startup" = "free") {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const ava = await ctx.db.insert("users", { name: "Ava Chen" })
    const guest = await ctx.db.insert("users", { name: "Gus Guest" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const avaM = await ctx.db.insert("members", { userId: ava, workspaceId: ws, role: "member" })
    await ctx.db.insert("members", { userId: guest, workspaceId: ws, role: "guest" })
    const general = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const locked = await ctx.db.insert("channels", { name: "leaders", workspaceId: ws, isPrivate: true, memberIds: [ownerM] })
    return { owner, dev, ava, guest, ws, ownerM, devM, avaM, general, locked }
  })
  return { t, ids }
}

describe("schedule maths", () => {
  it("finds the next matching time", () => {
    const monday9 = Date.UTC(2026, 11, 14, 9) // Mon 14 Dec 2026 09:00 UTC
    expect(nextRun("day", 9, undefined, undefined, monday9)).toBe(Date.UTC(2026, 11, 15, 9))
    expect(nextRun("week", 9, 1, undefined, monday9)).toBe(Date.UTC(2026, 11, 21, 9))
    expect(nextRun("week", 9, 3, undefined, monday9)).toBe(Date.UTC(2026, 11, 16, 9))
    expect(nextRun("month", 9, undefined, 1, monday9)).toBe(Date.UTC(2027, 0, 1, 9))
  })
})

describe("repeating tasks", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-14T09:30:00Z")) })
  afterEach(() => vi.useRealTimers())
  const base = (ws: Id<"workspaces">) => ({ workspaceId: ws, title: "Send the invoice", every: "week" as const, weekday: 1, hourUTC: 9, priority: "high" as const, enabled: true })

  it("makes a task with its checklist when it comes due, once per run", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.recurring.save, { ...base(ids.ws), assigneeId: ids.devM, checklist: ["Check hours", "Email client"] })
    await t.mutation(internal.recurring.tick, {})
    expect(await t.run((ctx) => ctx.db.query("tasks").collect())).toHaveLength(0) // next Monday, not yet
    vi.setSystemTime(new Date("2026-12-21T09:05:00Z"))
    await t.mutation(internal.recurring.tick, {})
    await t.mutation(internal.recurring.tick, {})
    const tasks = await t.run((ctx) => ctx.db.query("tasks").collect())
    expect(tasks).toHaveLength(1)
    expect(tasks[0]).toMatchObject({ title: "Send the invoice", status: "todo", assigneeId: ids.devM, priority: "high" })
    expect(tasks[0].checklist).toEqual([{ text: "Check hours", done: false }, { text: "Email client", done: false }])
    const row = (await t.run((ctx) => ctx.db.query("recurringTasks").collect()))[0]
    expect(row.nextRunAt).toBe(Date.UTC(2026, 11, 28, 9))
  })

  it("does nothing while switched off, and is for admins only, within the plan limit", async () => {
    const { t, ids } = await setup("free")
    await expect(asUser(t, ids.dev).mutation(api.recurring.save, base(ids.ws))).rejects.toThrow(/Only the owner and admins/)
    const id = await asUser(t, ids.owner).mutation(api.recurring.save, { ...base(ids.ws), enabled: false })
    vi.setSystemTime(new Date("2026-12-21T09:05:00Z"))
    await t.mutation(internal.recurring.tick, {})
    expect(await t.run((ctx) => ctx.db.query("tasks").collect())).toHaveLength(0)
    await asUser(t, ids.owner).mutation(api.recurring.setEnabled, { id, enabled: true })
    await asUser(t, ids.owner).mutation(api.recurring.save, { ...base(ids.ws), title: "Two" })
    await expect(asUser(t, ids.owner).mutation(api.recurring.save, { ...base(ids.ws), title: "Three" })).rejects.toThrow(/LIMIT_REACHED:recurring:2:free/)
  })

  it("lets the assignee tick a checklist but not a stranger", async () => {
    const { t, ids } = await setup()
    const taskId = await t.run((ctx) => ctx.db.insert("tasks", { workspaceId: ids.ws, title: "x", status: "todo", priority: "low", createdBy: ids.ownerM, assigneeId: ids.devM }))
    await asUser(t, ids.dev).mutation(api.tasks.setChecklist, { id: taskId, items: [{ text: " Pack ", done: true }, { text: "", done: false }] })
    expect((await t.run((ctx) => ctx.db.get(taskId)))?.checklist).toEqual([{ text: "Pack", done: true }])
    await expect(asUser(t, ids.ava).mutation(api.tasks.setChecklist, { id: taskId, items: [] })).rejects.toThrow(/assigned to or created by/)
  })
})

describe("polls", () => {
  it("posts a poll message, counts votes, switches single-choice votes and closes", async () => {
    const { t, ids } = await setup()
    const pollId = await asUser(t, ids.dev).mutation(api.embeds.createPoll, { workspaceId: ids.ws, channelId: ids.general, question: "Where do we eat?", options: ["Pizza", "Sushi", "Tacos"], multi: false })
    const msg = (await t.run((ctx) => ctx.db.query("messages").collect()))[0]
    expect(msg.embed).toEqual({ kind: "poll", id: pollId })
    await asUser(t, ids.dev).mutation(api.embeds.vote, { pollId, option: 0 })
    await asUser(t, ids.ava).mutation(api.embeds.vote, { pollId, option: 0 })
    await asUser(t, ids.ava).mutation(api.embeds.vote, { pollId, option: 1 }) // changes her vote
    let p = await asUser(t, ids.owner).query(api.embeds.getPoll, { id: pollId })
    expect(p).toMatchObject({ counts: [1, 1, 0], voters: 2, mine: [], canClose: true })
    await asUser(t, ids.dev).mutation(api.embeds.vote, { pollId, option: 0 }) // tap again: takes it back
    p = await asUser(t, ids.dev).query(api.embeds.getPoll, { id: pollId })
    expect(p).toMatchObject({ counts: [0, 1, 0], mine: [] })
    await asUser(t, ids.dev).mutation(api.embeds.closePoll, { pollId })
    await expect(asUser(t, ids.ava).mutation(api.embeds.vote, { pollId, option: 2 })).rejects.toThrow(/closed/)
    await expect(asUser(t, ids.ava).mutation(api.embeds.closePoll, { pollId })).rejects.toThrow(/Only the person who made/)
  })

  it("allows several choices on a multi poll, and refuses bad polls, guests and hidden channels", async () => {
    const { t, ids } = await setup()
    const pollId = await asUser(t, ids.dev).mutation(api.embeds.createPoll, { workspaceId: ids.ws, channelId: ids.general, question: "Days?", options: ["Mon", "Tue"], multi: true })
    await asUser(t, ids.ava).mutation(api.embeds.vote, { pollId, option: 0 })
    await asUser(t, ids.ava).mutation(api.embeds.vote, { pollId, option: 1 })
    expect((await asUser(t, ids.ava).query(api.embeds.getPoll, { id: pollId }))?.mine.sort()).toEqual([0, 1])
    const q = { workspaceId: ids.ws, channelId: ids.general, question: "Q", multi: false }
    await expect(asUser(t, ids.dev).mutation(api.embeds.createPoll, { ...q, options: ["only one"] })).rejects.toThrow(/at least two/)
    await expect(asUser(t, ids.dev).mutation(api.embeds.createPoll, { ...q, options: ["A", "a"] })).rejects.toThrow(/different/)
    await expect(asUser(t, ids.guest).mutation(api.embeds.createPoll, { ...q, options: ["A", "B"] })).rejects.toThrow(/Guests/)
    await expect(asUser(t, ids.dev).mutation(api.embeds.createPoll, { ...q, channelId: ids.locked, options: ["A", "B"] })).rejects.toThrow(/Channel not found/)
    await expect(asUser(t, ids.dev).mutation(api.embeds.vote, { pollId, option: 9 })).rejects.toThrow(/doesn't exist/)
  })
})

describe("announcements", () => {
  it("tracks who has read it, for the author and admins only", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.dev).mutation(api.embeds.createAnnouncement, { workspaceId: ids.ws, channelId: ids.general, title: "New route", body: "Use I-40" })).rejects.toThrow(/Only the owner and admins/)
    const id = await asUser(t, ids.owner).mutation(api.embeds.createAnnouncement, { workspaceId: ids.ws, channelId: ids.general, title: "New route", body: "Use I-40" })
    let a = await asUser(t, ids.owner).query(api.embeds.getAnnouncement, { id })
    expect(a).toMatchObject({ isAuthor: true, read: true, tracking: { total: 2, read: 0 } })
    expect(a?.tracking?.waiting.sort()).toEqual(["Ava Chen", "Dev Patel"])
    expect(await asUser(t, ids.dev).query(api.embeds.getAnnouncement, { id })).toMatchObject({ read: false, tracking: null })
    await asUser(t, ids.dev).mutation(api.embeds.markRead, { id })
    await asUser(t, ids.dev).mutation(api.embeds.markRead, { id })
    a = await asUser(t, ids.owner).query(api.embeds.getAnnouncement, { id })
    expect(a?.tracking).toMatchObject({ total: 2, read: 1, waiting: ["Ava Chen"] })
    expect(await asUser(t, ids.dev).query(api.embeds.getAnnouncement, { id })).toMatchObject({ read: true })
  })

  it("is removed along with its message", async () => {
    const { t, ids } = await setup()
    const id = await asUser(t, ids.owner).mutation(api.embeds.createAnnouncement, { workspaceId: ids.ws, channelId: ids.general, title: "Hi", body: "" })
    const msg = (await t.run((ctx) => ctx.db.query("messages").collect()))[0]
    await asUser(t, ids.owner).mutation(api.messages.remove, { id: msg._id })
    expect(await t.run((ctx) => ctx.db.get(id))).toBeNull()
  })

  it("leaves no votes or read marks behind when the workspace is deleted", async () => {
    const { t, ids } = await setup()
    const pollId = await asUser(t, ids.dev).mutation(api.embeds.createPoll, { workspaceId: ids.ws, channelId: ids.general, question: "Lunch?", options: ["Pizza", "Sushi"], multi: false })
    await asUser(t, ids.ava).mutation(api.embeds.vote, { pollId, option: 0 })
    const annId = await asUser(t, ids.owner).mutation(api.embeds.createAnnouncement, { workspaceId: ids.ws, channelId: ids.general, title: "Hi", body: "" })
    await asUser(t, ids.dev).mutation(api.embeds.markRead, { id: annId })
    await t.mutation(internal.workspaces.purge, { id: ids.ws })
    const left = await t.run(async (ctx) => ({
      polls: (await ctx.db.query("polls").collect()).length, votes: (await ctx.db.query("pollVotes").collect()).length,
      ann: (await ctx.db.query("announcements").collect()).length, reads: (await ctx.db.query("announcementReads").collect()).length,
    }))
    expect(left).toEqual({ polls: 0, votes: 0, ann: 0, reads: 0 })
  })
})
