// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { ROOM_MAX } from "../convex/voice"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup(plan: "free" | "startup" = "free") {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const guest = await ctx.db.insert("users", { name: "Gus Guest" })
    const outsider = await ctx.db.insert("users", { name: "Eve Outsider" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan })
    const other = await ctx.db.insert("workspaces", { name: "Elsewhere", userId: outsider, joinCode: "XYZ789" })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const guestM = await ctx.db.insert("members", { userId: guest, workspaceId: ws, role: "guest" })
    await ctx.db.insert("members", { userId: outsider, workspaceId: other, role: "admin" })
    const general = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    const locked = await ctx.db.insert("channels", { name: "leaders", workspaceId: ws, isPrivate: true, memberIds: [ownerM] })
    return { owner, dev, guest, outsider, ws, ownerM, devM, guestM, general, locked }
  })
  return { t, ids }
}

const month = () => new Date().toISOString().slice(0, 7)

describe("voice rooms", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-12T10:00:00Z")) })
  afterEach(() => vi.useRealTimers())

  it("shows who is in the room, and an empty room costs nothing", async () => {
    const { t, ids } = await setup()
    const empty = await asUser(t, ids.owner).query(api.voice.who, { channelId: ids.general })
    expect(empty?.people).toEqual([])
    const { room } = await asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })
    expect(room).toBe(`voice-${ids.general}`)
    await asUser(t, ids.dev).mutation(api.voice.join, { channelId: ids.general })
    const full = await asUser(t, ids.owner).query(api.voice.who, { channelId: ids.general })
    expect(full?.people.map((p) => p.name).sort()).toEqual(["Dev Patel", "Olivia Owner"])
    await asUser(t, ids.dev).mutation(api.voice.leave, { channelId: ids.general })
    expect((await asUser(t, ids.owner).query(api.voice.who, { channelId: ids.general }))?.people).toHaveLength(1)
  })

  it("keeps guests, outsiders and private-channel strangers out", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.guest).mutation(api.voice.join, { channelId: ids.general })).rejects.toThrow(/can't join voice/)
    await expect(asUser(t, ids.outsider).mutation(api.voice.join, { channelId: ids.general })).rejects.toThrow(/can't join voice/)
    await expect(asUser(t, ids.dev).mutation(api.voice.join, { channelId: ids.locked })).rejects.toThrow(/can't join voice/)
    expect(await asUser(t, ids.outsider).query(api.voice.who, { channelId: ids.general })).toBeNull()
  })

  it("joining a second room leaves the first", async () => {
    const { t, ids } = await setup()
    const other = await t.run((ctx) => ctx.db.insert("channels", { name: "random", workspaceId: ids.ws }))
    await asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })
    await asUser(t, ids.owner).mutation(api.voice.join, { channelId: other })
    expect((await asUser(t, ids.dev).query(api.voice.who, { channelId: ids.general }))?.people).toHaveLength(0)
    expect((await asUser(t, ids.dev).query(api.voice.who, { channelId: other }))?.people).toHaveLength(1)
  })

  it("only someone who joined gets a token, and a stale seat expires", async () => {
    const { t, ids } = await setup()
    const room = `voice-${ids.general}`
    expect(await asUser(t, ids.owner).query(api.voice.authorizeRoom, { room })).toBeNull()
    await asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })
    expect(await asUser(t, ids.owner).query(api.voice.authorizeRoom, { room })).toMatchObject({ name: "Olivia Owner" })
    expect(await asUser(t, ids.owner).query(api.voice.authorizeRoom, { room: "meeting-abc" })).toBeNull()
    vi.advanceTimersByTime(90_000)
    expect(await asUser(t, ids.owner).query(api.voice.authorizeRoom, { room })).toBeNull()
    expect((await asUser(t, ids.dev).query(api.voice.who, { channelId: ids.general }))?.people).toHaveLength(0)
  })

  it("counts minutes from heartbeats, never more than two beats at a time", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })
    vi.advanceTimersByTime(25_000)
    await asUser(t, ids.owner).mutation(api.voice.heartbeat, { channelId: ids.general })
    vi.advanceTimersByTime(10 * 60_000) // laptop closed for ten minutes
    await asUser(t, ids.owner).mutation(api.voice.heartbeat, { channelId: ids.general })
    const used = await t.run(async (ctx) => (await ctx.db.query("voiceUsage").collect())[0])
    expect(used).toMatchObject({ month: month(), seconds: 25 + 50 })
  })

  it("stops at the plan's monthly minutes with a limit error the app can show", async () => {
    const { t, ids } = await setup("free")
    await t.run((ctx) => ctx.db.insert("voiceUsage", { workspaceId: ids.ws, month: month(), seconds: 120 * 60 - 20 }))
    await asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })
    vi.advanceTimersByTime(25_000)
    expect(await asUser(t, ids.owner).mutation(api.voice.heartbeat, { channelId: ids.general })).toEqual({ active: false, reason: "limit" })
    await expect(asUser(t, ids.dev).mutation(api.voice.join, { channelId: ids.general })).rejects.toThrow(/LIMIT_REACHED:voiceMinutes:120:free/)
    expect((await asUser(t, ids.dev).query(api.voice.who, { channelId: ids.general }))?.minutesLeft).toBe(0)
  })

  it("gives paid plans more minutes", async () => {
    const { t, ids } = await setup("startup")
    expect((await asUser(t, ids.owner).query(api.voice.who, { channelId: ids.general }))?.minutesLeft).toBe(3000)
  })

  it(`holds a room to ${ROOM_MAX} people`, async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      for (let i = 0; i < ROOM_MAX; i++) {
        const u = await ctx.db.insert("users", { name: `P${i}` })
        const m = await ctx.db.insert("members", { userId: u, workspaceId: ids.ws, role: "member" })
        await ctx.db.insert("voicePresence", { workspaceId: ids.ws, channelId: ids.general, memberId: m, joinedAt: Date.now(), lastSeen: Date.now() })
      }
    })
    await expect(asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })).rejects.toThrow(/room is full/)
    expect((await asUser(t, ids.owner).query(api.voice.who, { channelId: ids.general }))?.full).toBe(true)
  })
})

describe("voice calls in direct messages", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-12T10:00:00Z")) })
  afterEach(() => vi.useRealTimers())

  async function withDm() {
    const { t, ids } = await setup()
    const extra = await t.run(async (ctx) => {
      const third = await ctx.db.insert("users", { name: "Tess Third" })
      const thirdM = await ctx.db.insert("members", { userId: third, workspaceId: ids.ws, role: "member" })
      const dm = await ctx.db.insert("conversations", { workspaceId: ids.ws, memberOneId: ids.ownerM, memberTwoId: ids.devM })
      return { third, thirdM, dm }
    })
    return { t, ids, ...extra }
  }

  it("lets the two people in the conversation call each other, and nobody else", async () => {
    const { t, ids, dm, third } = await withDm()
    const { room } = await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm })
    expect(room).toBe(`voice-${dm}`)
    await asUser(t, ids.dev).mutation(api.voice.join, { conversationId: dm })
    const live = await asUser(t, ids.owner).query(api.voice.who, { conversationId: dm })
    expect(live?.people.map((p) => p.name).sort()).toEqual(["Dev Patel", "Olivia Owner"])
    expect(live?.full).toBe(true)
    // a workspace member who is not in this conversation, a guest and an outsider all get nothing
    await expect(asUser(t, third).mutation(api.voice.join, { conversationId: dm })).rejects.toThrow(/can't join voice/)
    await expect(asUser(t, ids.guest).mutation(api.voice.join, { conversationId: dm })).rejects.toThrow(/can't join voice/)
    await expect(asUser(t, ids.outsider).mutation(api.voice.join, { conversationId: dm })).rejects.toThrow(/can't join voice/)
    expect(await asUser(t, third).query(api.voice.who, { conversationId: dm })).toBeNull()
  })

  it("needs exactly one of a channel or a conversation", async () => {
    const { t, ids, dm } = await withDm()
    await expect(asUser(t, ids.owner).mutation(api.voice.join, {})).rejects.toThrow(/can't join voice/)
    await expect(asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general, conversationId: dm })).rejects.toThrow(/can't join voice/)
  })

  it("gives a token only to someone who joined this call", async () => {
    const { t, ids, dm, third } = await withDm()
    const room = `voice-${dm}`
    expect(await asUser(t, ids.owner).query(api.voice.authorizeRoom, { room })).toBeNull()
    await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm })
    expect(await asUser(t, ids.owner).query(api.voice.authorizeRoom, { room })).toMatchObject({ name: "Olivia Owner" })
    expect(await asUser(t, ids.dev).query(api.voice.authorizeRoom, { room })).toBeNull() // hasn't joined
    expect(await asUser(t, third).query(api.voice.authorizeRoom, { room })).toBeNull()
  })

  it("rings the other person once, and counts minutes like any room", async () => {
    const { t, ids, dm } = await withDm()
    await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm })
    await asUser(t, ids.owner).mutation(api.voice.leave, { conversationId: dm })
    await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm }) // starts again before they looked
    const rings = await t.run((ctx) => ctx.db.query("notifications").collect())
    expect(rings).toHaveLength(1)
    expect(rings[0]).toMatchObject({ type: "voice_call", recipientId: ids.devM, senderId: ids.ownerM, conversationId: dm, read: false })
    // joining the call yourself doesn't ring the person who is already in it
    await asUser(t, ids.dev).mutation(api.voice.join, { conversationId: dm })
    expect(await t.run((ctx) => ctx.db.query("notifications").collect())).toHaveLength(1)
    vi.advanceTimersByTime(25_000)
    await asUser(t, ids.owner).mutation(api.voice.heartbeat, { conversationId: dm })
    const used = await t.run(async (ctx) => (await ctx.db.query("voiceUsage").collect())[0])
    expect(used.seconds).toBe(25)
  })

  it("clears the call alert when the DM is opened, so the next call rings again", async () => {
    const { t, ids, dm } = await withDm()
    await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm })
    await asUser(t, ids.owner).mutation(api.voice.leave, { conversationId: dm })
    // the DM is open on their screen: this count is what tells it a call has just started
    expect(await asUser(t, ids.dev).query(api.notifications.unreadCallsIn, { workspaceId: ids.ws, conversationId: dm })).toBe(1)
    expect(await asUser(t, ids.owner).query(api.notifications.unreadCallsIn, { workspaceId: ids.ws, conversationId: dm })).toBe(0)
    const cleared = await asUser(t, ids.dev).mutation(api.notifications.markConversationRead, { workspaceId: ids.ws, conversationId: dm })
    expect(cleared).toBe(1)
    expect(await asUser(t, ids.dev).query(api.notifications.unreadCallsIn, { workspaceId: ids.ws, conversationId: dm })).toBe(0)
    expect((await t.run((ctx) => ctx.db.query("notifications").collect()))[0].read).toBe(true)
    await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm })
    expect(await t.run((ctx) => ctx.db.query("notifications").collect())).toHaveLength(2)
  })

  it("keeps channel rooms and DM calls separate, and joining one leaves the other", async () => {
    const { t, ids, dm } = await withDm()
    await asUser(t, ids.owner).mutation(api.voice.join, { channelId: ids.general })
    await asUser(t, ids.owner).mutation(api.voice.join, { conversationId: dm })
    expect((await asUser(t, ids.dev).query(api.voice.who, { channelId: ids.general }))?.people).toHaveLength(0)
    expect((await asUser(t, ids.dev).query(api.voice.who, { conversationId: dm }))?.people).toHaveLength(1)
  })
})
