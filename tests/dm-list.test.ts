// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const me = await ctx.db.insert("users", { name: "Me" })
    const ws = await ctx.db.insert("workspaces", { name: "W", userId: me, joinCode: "ABC123", plan: "startup" })
    const mine = await ctx.db.insert("members", { userId: me, workspaceId: ws, role: "admin" })

    const make = async (name: string, at: number) => {
      const u = await ctx.db.insert("users", { name })
      const m = await ctx.db.insert("members", { userId: u, workspaceId: ws, role: "member" })
      const conv = await ctx.db.insert("conversations", { workspaceId: ws, memberOneId: mine, memberTwoId: m })
      const msg = await ctx.db.insert("messages", { body: `from ${name}`, memberId: m, workspaceId: ws, conversationId: conv })
      // convex-test stamps creation time with the clock, so the order is set by hand here
      await ctx.db.patch(msg, {})
      return { conv, member: m, at }
    }
    const august = await make("August", 1)
    const today = await make("Today", 2)
    return { me, ws, mine, august, today }
  })
  return { t, ids }
}

describe("the direct message list", () => {
  it("puts the most recent conversation first", async () => {
    const { t, ids } = await setup()
    const list = await asUser(t, ids.me).query(api.conversations.getAll, { workspaceId: ids.ws })
    const names = list.map((c) => c.otherMember?.user?.name)
    // the newest message was sent to "Today", so that conversation leads
    expect(names[0]).toBe("Today")
    expect(names[1]).toBe("August")
  })

  it("sorts a conversation nobody has written in by when it was started", async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      const u = await ctx.db.insert("users", { name: "Silent" })
      const m = await ctx.db.insert("members", { userId: u, workspaceId: ids.ws, role: "member" })
      await ctx.db.insert("conversations", { workspaceId: ids.ws, memberOneId: ids.mine, memberTwoId: m })
    })
    const list = await asUser(t, ids.me).query(api.conversations.getAll, { workspaceId: ids.ws })
    expect(list[0].otherMember?.user?.name).toBe("Silent") // started most recently of all
  })
})

describe("opening a direct message", () => {
  const unreadFor = async (t: ReturnType<typeof convexTest>, member: Id<"members">) =>
    await t.run(async (ctx) => (await ctx.db.query("notifications").collect()).filter((n) => n.recipientId === member && !n.read).length)

  it("clears that conversation's unread marks, and leaves everything else alone", async () => {
    const { t, ids } = await setup()
    await t.run(async (ctx) => {
      await ctx.db.insert("notifications", { workspaceId: ids.ws, recipientId: ids.mine, senderId: ids.today.member, type: "dm_received", read: false, conversationId: ids.today.conv })
      await ctx.db.insert("notifications", { workspaceId: ids.ws, recipientId: ids.mine, senderId: ids.august.member, type: "dm_received", read: false, conversationId: ids.august.conv })
      // a mention is not a direct message and must survive
      await ctx.db.insert("notifications", { workspaceId: ids.ws, recipientId: ids.mine, senderId: ids.august.member, type: "mention", read: false })
    })
    expect(await unreadFor(t, ids.mine)).toBe(3)

    const cleared = await asUser(t, ids.me).mutation(api.notifications.markConversationRead, { workspaceId: ids.ws, conversationId: ids.today.conv })
    expect(cleared).toBe(1)
    expect(await unreadFor(t, ids.mine)).toBe(2) // the other DM and the mention are untouched
  })

  it("does nothing for someone who is not in the workspace", async () => {
    const { t, ids } = await setup()
    const outsider = await t.run(async (ctx) => await ctx.db.insert("users", { name: "Outsider" }))
    expect(await asUser(t, outsider).mutation(api.notifications.markConversationRead, { workspaceId: ids.ws, conversationId: ids.today.conv })).toBe(0)
  })
})
