// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

// (the test database only matches the last word of a message, so these messages all end in the searched word)
const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })
const delta = (text: string) => JSON.stringify({ ops: [{ insert: `${text}\n` }] })

async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const invited = await ctx.db.insert("users", { name: "Ines Invited" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan: "startup" })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const invitedM = await ctx.db.insert("members", { userId: invited, workspaceId: ws, role: "member" })
    const open = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const locked = await ctx.db.insert("channels", { name: "leadership", workspaceId: ws, isPrivate: true, memberIds: [ownerM, invitedM] })
    await ctx.db.insert("messages", { memberId: ownerM, workspaceId: ws, channelId: open, body: delta("the open quarterly roadmap") })
    await ctx.db.insert("messages", { memberId: ownerM, workspaceId: ws, channelId: locked, body: delta("the confidential leadership roadmap") })
    return { owner, dev, invited, ws, open, locked }
  })
  return { t, ids }
}

describe("search and locked channels", () => {
  it("lists a locked channel only for the people let into it", async () => {
    const { t, ids } = await setup()
    const names = async (u: Id<"users">) => (await asUser(t, u).query(api.channels.get, { workspaceId: ids.ws })).map((c) => c.name).sort()
    expect(await names(ids.owner)).toEqual(["general", "leadership"])
    expect(await names(ids.invited)).toEqual(["general", "leadership"])
    expect(await names(ids.dev)).toEqual(["general"])
  })

  it("marks locked channels so the search box can show the lock", async () => {
    const { t, ids } = await setup()
    const list = await asUser(t, ids.invited).query(api.channels.get, { workspaceId: ids.ws })
    expect(list.find((c) => c.name === "leadership")?.isPrivate).toBe(true)
    expect(list.find((c) => c.name === "general")?.isPrivate).toBeFalsy()
  })

  it("finds messages in a locked channel only for people let into it", async () => {
    const { t, ids } = await setup()
    const hits = async (u: Id<"users">) => (await asUser(t, u).query(api.messages.search, { workspaceId: ids.ws, query: "roadmap" })).map((m) => m.channelId).sort()
    expect(await hits(ids.invited)).toEqual([ids.open, ids.locked].sort())
    expect(await hits(ids.dev)).toEqual([ids.open])
  })
})
