// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

// Video and live captions are billed to us by the minute, so the plan's caps are checked on the server,
// where the join token and the caption credential are handed out.
async function setup(plan: "free" | "growth" = "free", startedAt = Date.now()) {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const outsider = await ctx.db.insert("users", { name: "Eve Outsider" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const meeting = await ctx.db.insert("meetings", {
      workspaceId: ws, roomName: "room-1", title: "Shift handover", createdBy: ownerM, startedAt, activeMembers: [ownerM],
    })
    return { owner, dev, outsider, ws, ownerM, devM, meeting }
  })
  return { t, ids }
}

describe("meeting caps", () => {
  it("lets a member in while the call is inside the plan's length and size", async () => {
    const { t, ids } = await setup("free")
    const who = await asUser(t, ids.dev).query(api.meetings.authorizeRoom, { roomName: "room-1" })
    expect(who?.capMinutes).toBe(40)
    expect(who?.maxPeople).toBe(5)
    expect(who?.minutesLeft).toBeGreaterThan(38)
  })

  it("refuses once the call has run past the plan's meeting length", async () => {
    const { t, ids } = await setup("free", Date.now() - 41 * 60_000)
    expect(await asUser(t, ids.dev).query(api.meetings.authorizeRoom, { roomName: "room-1" })).toBeNull()
    // the same call is still fine on a plan with longer meetings
    const growth = await setup("growth", Date.now() - 41 * 60_000)
    expect((await asUser(growth.t, growth.ids.dev).query(api.meetings.authorizeRoom, { roomName: "room-1" }))?.minutesLeft).toBeGreaterThan(130)
  })

  it("refuses a new person once the call is full, but lets someone already in it back", async () => {
    const { t, ids } = await setup("free")
    await t.run(async (ctx) => {
      const extras: Id<"members">[] = []
      for (let i = 0; i < 5; i++) {
        const u = await ctx.db.insert("users", { name: `P${i}` })
        extras.push(await ctx.db.insert("members", { userId: u, workspaceId: ids.ws, role: "member" }))
      }
      await ctx.db.patch(ids.meeting, { activeMembers: extras })
    })
    expect(await asUser(t, ids.dev).query(api.meetings.authorizeRoom, { roomName: "room-1" })).toBeNull()
    await t.run(async (ctx) => {
      const m = await ctx.db.get(ids.meeting)
      await ctx.db.patch(ids.meeting, { activeMembers: [...(m?.activeMembers ?? []), ids.devM] })
    })
    expect(await asUser(t, ids.dev).query(api.meetings.authorizeRoom, { roomName: "room-1" })).not.toBeNull()
  })
})

describe("live caption allowance", () => {
  it("charges every credential to the workspace and stops at the plan's minutes", async () => {
    const { t, ids } = await setup("free")
    const first = await asUser(t, ids.owner).mutation(api.meetings.claimTranscriptMinutes, { roomName: "room-1" })
    expect(first).toMatchObject({ allowed: true, cap: 60, plan: "free" })
    expect(first.allowed && first.minutesLeft).toBe(55)

    await t.run(async (ctx) => {
      const row = await ctx.db.query("transcriptUsage").first()
      if (row) await ctx.db.patch(row._id, { minutes: 60 })
    })
    const after = await asUser(t, ids.owner).mutation(api.meetings.claimTranscriptMinutes, { roomName: "room-1" })
    expect(after).toMatchObject({ allowed: false, reason: "limit", cap: 60 })
  })

  it("gives nothing to someone outside the workspace", async () => {
    const { t, ids } = await setup("free")
    expect(await asUser(t, ids.outsider).mutation(api.meetings.claimTranscriptMinutes, { roomName: "room-1" })).toMatchObject({ allowed: false, reason: "auth" })
    expect(await t.run(async (ctx) => (await ctx.db.query("transcriptUsage").collect()).length)).toBe(0)
  })
})
