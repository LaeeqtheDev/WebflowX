// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { cleanBody, verifySignature } from "../convex/inbox"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup(plan: "free" | "startup" = "startup") {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", { name: "Olivia Owner" })
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: owner, joinCode: "ABC123", plan })
    const ownerM = await ctx.db.insert("members", { userId: owner, workspaceId: ws, role: "admin" })
    await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "member" })
    const general = await ctx.db.insert("channels", { name: "general", workspaceId: ws })
    return { owner, dev, ws, ownerM, general }
  })
  return { t, ids }
}

const sign = async (secretB64: string, id: string, ts: string, body: string) => {
  const key = await crypto.subtle.importKey("raw", Uint8Array.from(atob(secretB64), (c) => c.charCodeAt(0)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)))
  return `v1,${btoa(String.fromCharCode(...sig))}`
}

describe("webhook signature", () => {
  const secret = btoa("super-secret-key-1234")
  const now = Date.UTC(2026, 11, 14, 9) 
  const ts = String(Math.floor(now / 1000))
  it("accepts a correct signature and rejects wrong, old or missing ones", async () => {
    const good = await sign(secret, "msg_1", ts, "{}")
    expect(await verifySignature(`whsec_${secret}`, "msg_1", ts, "{}", good, now)).toBe(true)
    expect(await verifySignature(`whsec_${secret}`, "msg_1", ts, "{}", `v1,AAAA ${good}`, now)).toBe(true)
    expect(await verifySignature(`whsec_${secret}`, "msg_1", ts, "{ }", good, now)).toBe(false)
    expect(await verifySignature(`whsec_${secret}`, "msg_2", ts, "{}", good, now)).toBe(false)
    expect(await verifySignature(`whsec_${secret}`, "msg_1", ts, "{}", "", now)).toBe(false)
    expect(await verifySignature(`whsec_${secret}`, "msg_1", ts, "{}", good, now + 10 * 60_000)).toBe(false)
  })
})

describe("cleanBody", () => {
  it("drops quoted replies and signatures", () => {
    expect(cleanBody("Hi team\nPlease send the quote.\n\nOn Mon, Dec 14, Ava wrote:\n> old stuff")).toBe("Hi team\nPlease send the quote.")
    expect(cleanBody("Hello\n> quoted\nBye\n-- \nSig")).toBe("Hello\nBye")
  })
})

describe("email inboxes", () => {
  beforeEach(() => { vi.stubEnv("INBOUND_EMAIL_DOMAIN", "in.example.com") })
  afterEach(() => vi.unstubAllEnvs())

  it("only admins on a paid plan can create one, and the address shows once the domain is set", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.dev).mutation(api.inbox.create, { workspaceId: ids.ws, name: "Orders", mode: "task" })).rejects.toThrow()
    await asUser(t, ids.owner).mutation(api.inbox.create, { workspaceId: ids.ws, name: "Orders", mode: "task" })
    const list = await asUser(t, ids.owner).query(api.inbox.list, { workspaceId: ids.ws })
    expect(list?.ready).toBe(true)
    expect(list?.inboxes[0].address).toMatch(/^[a-z0-9]{20}@in\.example\.com$/)
    expect(await asUser(t, ids.dev).query(api.inbox.list, { workspaceId: ids.ws })).toBeNull()
    const free = await setup("free")
    await expect(asUser(free.t, free.ids.owner).mutation(api.inbox.create, { workspaceId: free.ids.ws, name: "Orders", mode: "task" })).rejects.toThrow(/LIMIT_REACHED/)
  })

  it("turns mail into a task, honours the sender list, and can be paused", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.inbox.create, { workspaceId: ids.ws, name: "Orders", mode: "task", allowedSenders: ["@client.com"] })
    const token = (await asUser(t, ids.owner).query(api.inbox.list, { workspaceId: ids.ws }))!.inboxes[0].address!.split("@")[0]
    const to = [`${token}@in.example.com`]
    expect(await t.mutation(internal.inbox.route, { addresses: ["nobody@in.example.com"], from: "a@client.com" })).toEqual({ status: "none" })
    expect(await t.mutation(internal.inbox.route, { addresses: [`${token}@other.com`], from: "a@client.com" })).toEqual({ status: "none" })
    expect(await t.mutation(internal.inbox.route, { addresses: to, from: "spam@evil.com" })).toEqual({ status: "sender" })
    const ok = await t.mutation(internal.inbox.route, { addresses: to, from: "A@Client.com" })
    expect(ok.status).toBe("ok")
    if (ok.status !== "ok") return
    await t.mutation(internal.inbox.deliver, { id: ok.id, from: "a@client.com", subject: "Need a quote", body: "Please quote 3 pallets.\n\nOn Mon Ava wrote:\n> hi" })
    const tasks = await t.run((ctx) => ctx.db.query("tasks").collect())
    expect(tasks).toHaveLength(1)
    expect(tasks[0].title).toBe("Need a quote")
    expect(tasks[0].description).toContain("a@client.com")
    expect(tasks[0].description).toContain("3 pallets")
    expect(tasks[0].description).not.toContain("wrote")
    await asUser(t, ids.owner).mutation(api.inbox.setEnabled, { id: ok.id, enabled: false })
    expect(await t.mutation(internal.inbox.route, { addresses: to, from: "a@client.com" })).toEqual({ status: "none" })
  })

  it("posts into a channel and stops at the daily limit", async () => {
    const { t, ids } = await setup()
    await asUser(t, ids.owner).mutation(api.inbox.create, { workspaceId: ids.ws, name: "Leads", mode: "channel", channelId: ids.general })
    const token = (await asUser(t, ids.owner).query(api.inbox.list, { workspaceId: ids.ws }))!.inboxes[0].address!.split("@")[0]
    const r = await t.mutation(internal.inbox.route, { addresses: [`${token}@in.example.com`], from: "x@y.com" })
    if (r.status !== "ok") throw new Error("expected ok")
    await t.mutation(internal.inbox.deliver, { id: r.id, from: "x@y.com", subject: "New lead", body: "Call me" })
    const msgs = await t.run((ctx) => ctx.db.query("messages").collect())
    expect(msgs).toHaveLength(1)
    expect(msgs[0].channelId).toBe(ids.general)
    let last = "ok"
    for (let i = 0; i < 105; i++) last = (await t.mutation(internal.inbox.route, { addresses: [`${token}@in.example.com`], from: "x@y.com" })).status
    expect(last).toBe("limit")
  })
})
