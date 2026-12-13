// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { WARN_AFTER_DAYS, DELETE_AFTER_WARNING_DAYS, MAX_MESSAGES } from "../convex/dormant"

const modules = import.meta.glob("../convex/**/*.ts")
const DAY = 24 * 60 * 60_000
// convex-test stamps _creationTime with the clock, so "old" is made by creating at BASE and then
// moving the clock forward, exactly as time passes in real life.
const BASE = new Date("2026-06-01T00:00:00Z").getTime()
const start = () => { vi.useFakeTimers(); vi.setSystemTime(BASE) }
const daysLater = (n: number) => vi.setSystemTime(BASE + n * DAY)
const JUST_AFTER_CREATION = BASE + 1_000

// This sweep deletes people's workspaces, so what it must NOT touch matters more than what it does.
async function make(t: ReturnType<typeof convexTest>, o: {
  plan?: "free" | "startup"; members?: number; messages?: number; createdAt?: number; touchedAt?: number
  isDemo?: boolean; warnedAt?: number; task?: boolean; doc?: boolean; note?: boolean; template?: boolean; rule?: boolean; file?: boolean; seenAt?: number
}) {
  return await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Owner", email: "owner@example.com" })
    const ws = await ctx.db.insert("workspaces", {
      name: "Quiet", userId: owner, joinCode: "ABC123", plan: o.plan ?? "free",
      ...(o.isDemo ? { isDemo: true } : {}), ...(o.warnedAt ? { dormantNoticeAt: o.warnedAt } : {}),
    })
    // convex-test sets _creationTime to now, so an "old" workspace is faked by moving the clock instead
    const channel = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const mems: Id<"members">[] = []
    for (let i = 0; i < (o.members ?? 1); i++) {
      const u = i === 0 ? owner : await ctx.db.insert("users", { name: `P${i}` })
      mems.push(await ctx.db.insert("members", { userId: u, workspaceId: ws, role: i === 0 ? "admin" : "member" }))
    }
    for (let i = 0; i < (o.messages ?? 0); i++) {
      await ctx.db.insert("messages", { body: `m${i}`, memberId: mems[0], workspaceId: ws, channelId: channel })
    }
    if (o.task) await ctx.db.insert("tasks", { workspaceId: ws, title: "Pay the insurance", status: "todo", priority: "medium", createdBy: mems[0] })
    if (o.doc) await ctx.db.insert("docs", { workspaceId: ws, title: "Notes from the call", createdBy: mems[0], type: "document", liveblocksRoomId: `r-${ws}` })
    if (o.note) await ctx.db.insert("notes", { workspaceId: ws, title: "Scratch", body: "", authorId: mems[0], type: "workspace" })
    if (o.template) await ctx.db.insert("docTemplates", { workspaceId: ws, createdBy: mems[0], name: "Weekly report", html: "<p>x</p>" })
    if (o.rule) await ctx.db.insert("automationRules", { workspaceId: ws, name: "Welcome", trigger: "member.joined", action: "post", text: "hi", enabled: true, createdBy: mems[0] })
    if (o.file) await ctx.db.insert("files", { workspaceId: ws, storageId: await ctx.storage.store(new Blob(["rates"])), uploadedBy: owner, kind: "file", size: 10, contentType: "application/pdf" })
    if (o.seenAt) await ctx.db.insert("presence", { userId: owner, lastSeen: o.seenAt })
    return ws
  })
}

const sweep = async (t: ReturnType<typeof convexTest>) => {
  await t.action(internal.dormant.sweep, {})
  await t.finishAllScheduledFunctions(vi.runAllTimers)
}
const alive = async (t: ReturnType<typeof convexTest>, ws: Id<"workspaces">) =>
  await t.run(async (ctx) => (await ctx.db.query("members").collect()).some((m) => m.workspaceId === ws))

describe("closing free workspaces nobody ever used", () => {
  it("warns before it ever deletes anything", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, {})
    daysLater(WARN_AFTER_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true) // the first pass only writes to the owner
  })

  it("deletes one only after the warning, and only once the wait is over", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { warnedAt: JUST_AFTER_CREATION })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(false)
  })

  it("never touches a workspace with a second person in it", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { members: 2, warnedAt: JUST_AFTER_CREATION })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true)
  })

  it("never touches one somebody actually talked in", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { messages: MAX_MESSAGES + 1, warnedAt: JUST_AFTER_CREATION })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true)
  })

  it("never touches a paying workspace", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { plan: "startup", warnedAt: JUST_AFTER_CREATION })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true)
  })

  it("never touches an example workspace, which cleans itself up", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { isDemo: true, warnedAt: JUST_AFTER_CREATION })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true)
  })

  it("forgets the warning when the owner comes back", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { warnedAt: JUST_AFTER_CREATION })
    // they open it and post a week after we wrote to them
    daysLater(7)
    await t.run(async (ctx) => {
      const channel = (await ctx.db.query("channels").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", ws)).first())!
      const member = (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", ws)).first())!
      await ctx.db.insert("messages", { body: "back", memberId: member._id, workspaceId: ws, channelId: channel._id })
    })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true)
    expect(await t.run(async (ctx) => (await ctx.db.get(ws))?.dormantNoticeAt)).toBeFalsy()
  })

  it("never touches one holding anything somebody made, however old", async () => {
    for (const kind of ["task", "doc", "note", "template", "rule", "file"] as const) {
      start()
      const t = convexTest(schema, modules)
      const ws = await make(t, { [kind]: true, warnedAt: JUST_AFTER_CREATION })
      daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
      await sweep(t)
      expect(await alive(t, ws), `a workspace with a ${kind} was deleted`).toBe(true)
    }
  })

  it("keeps one whose owner has been seen since we wrote to them", async () => {
    start()
    const t = convexTest(schema, modules)
    // opening the workspace leaves no record of its own, so presence is what tells us they came back
    const ws = await make(t, { warnedAt: JUST_AFTER_CREATION, seenAt: BASE + 3 * DAY })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    await sweep(t)
    expect(await alive(t, ws)).toBe(true)
    expect(await t.run(async (ctx) => (await ctx.db.get(ws))?.dormantNoticeAt)).toBeFalsy()
  })

  it("will not delete one that someone joined between deciding and doing", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, { warnedAt: JUST_AFTER_CREATION })
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    // the sweep has already decided; someone joins before the delete runs
    await t.run(async (ctx) => {
      const u = await ctx.db.insert("users", { name: "Latecomer" })
      await ctx.db.insert("members", { userId: u, workspaceId: ws, role: "member" })
    })
    await t.mutation(internal.dormant.drop, { id: ws })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await alive(t, ws)).toBe(true)
  })

  it("gets through more workspaces than one pass holds", async () => {
    start()
    const t = convexTest(schema, modules)
    const made: Id<"workspaces">[] = []
    for (let i = 0; i < 3; i++) made.push(await make(t, { warnedAt: JUST_AFTER_CREATION }))
    daysLater(WARN_AFTER_DAYS + DELETE_AFTER_WARNING_DAYS + 1)
    // a page at a time, following the cursor, reaches every one of them
    let cursor: string | null | undefined = null
    for (let i = 0; i < 5; i++) {
      const r: { cursor: string | null } = await t.query(internal.dormant.candidates, { cursor })
      cursor = r.cursor
      if (!cursor) break
    }
    expect(cursor).toBeNull()
    await sweep(t)
    for (const ws of made) expect(await alive(t, ws)).toBe(false)
  })

  it("leaves a young workspace alone", async () => {
    start()
    const t = convexTest(schema, modules)
    const ws = await make(t, {})
    await sweep(t)
    expect(await t.run(async (ctx) => (await ctx.db.get(ws))?.dormantNoticeAt)).toBeFalsy()
    expect(await alive(t, ws)).toBe(true)
  })
})
