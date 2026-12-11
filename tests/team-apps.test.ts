// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const ava = await ctx.db.insert("users", { name: "Ava Chen" })
    const sam = await ctx.db.insert("users", { name: "Sam Lee" })
    const gus = await ctx.db.insert("users", { name: "Gus Guest" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan: "free" })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const avaM = await ctx.db.insert("members", { userId: ava, workspaceId: ws, role: "member" })
    const samM = await ctx.db.insert("members", { userId: sam, workspaceId: ws, role: "member" })
    const gusM = await ctx.db.insert("members", { userId: gus, workspaceId: ws, role: "guest" })
    return { owner, dev, ava, sam, gus, ws, ownerM, devM, avaM, samM, gusM }
  })
  return { t, ids }
}
const turnOn = async (t: ReturnType<typeof convexTest>, ids: { owner: Id<"users">; ws: Id<"workspaces"> }, app: string) => asUser(t, ids.owner).mutation(api.apps.setInstalled, { workspaceId: ids.ws, app, on: true })

describe("apps install", () => {
  it("only admins add or remove apps, and only known apps", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.dev).mutation(api.apps.setInstalled, { workspaceId: ids.ws, app: "ideas", on: true })).rejects.toThrow(/Only admins/)
    await expect(asUser(t, ids.owner).mutation(api.apps.setInstalled, { workspaceId: ids.ws, app: "nope", on: true })).rejects.toThrow(/Unknown app/)
    await turnOn(t, ids, "ideas"); await turnOn(t, ids, "ideas")
    expect(await asUser(t, ids.dev).query(api.apps.installed, { workspaceId: ids.ws })).toEqual({ apps: ["ideas"], canManage: false, isAdmin: false, fresh: true })
    await asUser(t, ids.owner).mutation(api.apps.setInstalled, { workspaceId: ids.ws, app: "ideas", on: false })
    expect((await asUser(t, ids.owner).query(api.apps.installed, { workspaceId: ids.ws }))?.apps).toEqual([])
  })

  it("an app that isn't added does nothing", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.dev).mutation(api.teamApps.ideasAdd, { workspaceId: ids.ws, title: "Hi" })).rejects.toThrow(/isn't switched on/)
    expect(await asUser(t, ids.dev).query(api.teamApps.ideasList, { workspaceId: ids.ws })).toBeNull()
  })
})

describe("idea board", () => {
  it("adds, votes once per person, toggles, and lets only admins set status", async () => {
    const { t, ids } = await setup()
    await turnOn(t, ids, "ideas")
    const id = await asUser(t, ids.dev).mutation(api.teamApps.ideasAdd, { workspaceId: ids.ws, title: "Friday demo hour", details: "30 minutes" })
    await asUser(t, ids.ava).mutation(api.teamApps.ideasVote, { id })
    let list = await asUser(t, ids.ava).query(api.teamApps.ideasList, { workspaceId: ids.ws })
    expect(list?.ideas[0]).toMatchObject({ title: "Friday demo hour", votes: 2, voted: true, mine: false, author: "Dev Patel" })
    await asUser(t, ids.ava).mutation(api.teamApps.ideasVote, { id })
    list = await asUser(t, ids.ava).query(api.teamApps.ideasList, { workspaceId: ids.ws })
    expect(list?.ideas[0]).toMatchObject({ votes: 1, voted: false })
    await expect(asUser(t, ids.dev).mutation(api.teamApps.ideasSetStatus, { id, status: "planned" })).rejects.toThrow(/Only admins/)
    await asUser(t, ids.owner).mutation(api.teamApps.ideasSetStatus, { id, status: "planned" })
    await expect(asUser(t, ids.gus).mutation(api.teamApps.ideasAdd, { workspaceId: ids.ws, title: "x" })).rejects.toThrow(/Guests/)
    await expect(asUser(t, ids.ava).mutation(api.teamApps.ideasRemove, { id })).rejects.toThrow(/author or an admin/)
    await asUser(t, ids.dev).mutation(api.teamApps.ideasRemove, { id })
    expect(await t.run(async (ctx) => ({ i: (await ctx.db.query("ideas").collect()).length, v: (await ctx.db.query("ideaVotes").collect()).length }))).toEqual({ i: 0, v: 0 })
  })
})

describe("kudos wall", () => {
  it("sends kudos to a teammate, notifies them, blocks self and guests, ranks the most thanked", async () => {
    const { t, ids } = await setup()
    await turnOn(t, ids, "kudos")
    await asUser(t, ids.dev).mutation(api.teamApps.kudosGive, { workspaceId: ids.ws, toId: ids.avaM, message: "Great catch on the invoice", badge: "🚀" })
    await asUser(t, ids.owner).mutation(api.teamApps.kudosGive, { workspaceId: ids.ws, toId: ids.avaM, message: "Thanks!", badge: "bad-badge" })
    await expect(asUser(t, ids.dev).mutation(api.teamApps.kudosGive, { workspaceId: ids.ws, toId: ids.devM, message: "me", badge: "🙌" })).rejects.toThrow(/someone else/)
    await expect(asUser(t, ids.dev).mutation(api.teamApps.kudosGive, { workspaceId: ids.ws, toId: ids.gusM, message: "hi", badge: "🙌" })).rejects.toThrow(/Pick a teammate/)
    await expect(asUser(t, ids.gus).mutation(api.teamApps.kudosGive, { workspaceId: ids.ws, toId: ids.avaM, message: "hi", badge: "🙌" })).rejects.toThrow(/Guests/)
    const note = await t.run((ctx) => ctx.db.query("notifications").collect())
    expect(note).toHaveLength(2)
    expect(note[0]).toMatchObject({ recipientId: ids.avaM })
    const r = await asUser(t, ids.ava).query(api.teamApps.kudosList, { workspaceId: ids.ws })
    expect(r?.top).toEqual([{ name: "Ava Chen", count: 2 }])
    expect(r?.feed.map((k) => k.badge).sort()).toEqual(["🙌", "🚀"])
    expect(r?.people.map((p) => p.name)).toEqual(["Dev Patel", "Olivia Owner", "Sam Lee"])
  })
})

describe("team pulse", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-12T10:00:00Z")) })
  afterEach(() => vi.useRealTimers())

  it("one answer per person per week, changeable, and the average only shows with enough answers and only to admins", async () => {
    const { t, ids } = await setup()
    await turnOn(t, ids, "pulse")
    await expect(asUser(t, ids.dev).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 9 })).rejects.toThrow(/1 to 5/)
    await asUser(t, ids.dev).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 2 })
    await asUser(t, ids.dev).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 4 })
    await asUser(t, ids.ava).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 5 })
    expect((await t.run((ctx) => ctx.db.query("pulses").collect())).length).toBe(2)
    let admin = await asUser(t, ids.owner).query(api.teamApps.pulseGet, { workspaceId: ids.ws })
    expect(admin?.history.at(-1)).toMatchObject({ answers: 2, average: null }) // too few to show
    await asUser(t, ids.sam).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 3 })
    admin = await asUser(t, ids.owner).query(api.teamApps.pulseGet, { workspaceId: ids.ws })
    expect(admin?.history.at(-1)).toMatchObject({ answers: 3, average: 4 })
    const member = await asUser(t, ids.dev).query(api.teamApps.pulseGet, { workspaceId: ids.ws })
    expect(member).toMatchObject({ mine: 4, canSee: false, history: [] })
    expect(JSON.stringify(admin)).not.toContain(ids.devM)
  })

  it("shows up in Insights only when the app is on and enough people answered", async () => {
    const { t, ids } = await setup()
    const get = async () => { const r = await asUser(t, ids.owner).query(api.insights.get, { workspaceId: ids.ws }); if (!r || !r.allowed) throw new Error("x"); return r }
    expect((await get()).pulse).toBeNull()
    await turnOn(t, ids, "pulse")
    for (const u of [ids.dev, ids.ava, ids.sam]) await asUser(t, u).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 4 })
    expect((await get()).pulse).toMatchObject({ average: 4, answers: 3 })
  })
})

describe("workspace delete", () => {
  it("removes ideas, votes, kudos and pulse answers", async () => {
    const { t, ids } = await setup()
    for (const a of ["ideas", "kudos", "pulse"]) await turnOn(t, ids, a)
    await asUser(t, ids.dev).mutation(api.teamApps.ideasAdd, { workspaceId: ids.ws, title: "Idea" })
    await asUser(t, ids.dev).mutation(api.teamApps.kudosGive, { workspaceId: ids.ws, toId: ids.avaM, message: "ty", badge: "🙌" })
    await asUser(t, ids.dev).mutation(api.teamApps.pulseSubmit, { workspaceId: ids.ws, score: 3 })
    await t.mutation(internal.workspaces.purge, { id: ids.ws })
    const left = await t.run(async (ctx) => [(await ctx.db.query("ideas").collect()).length, (await ctx.db.query("ideaVotes").collect()).length, (await ctx.db.query("kudos").collect()).length, (await ctx.db.query("pulses").collect()).length])
    expect(left).toEqual([0, 0, 0, 0])
  })
})
