// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })
afterEach(() => vi.unstubAllEnvs())

// This reaches every customer at once, so who can send one matters more than anything else here.
async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => ({
    admin: await ctx.db.insert("users", { name: "Shah", email: "hello@northfoundry.co", emailVerificationTime: Date.now() }),
    customer: await ctx.db.insert("users", { name: "A customer", email: "someone@example.com" }),
  }))
  return { t, ids }
}

describe("who can speak to every customer", () => {
  it("lets an address on the list send one", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co, sales@northfoundry.co")
    const { t, ids } = await setup()
    await asUser(t, ids.admin).mutation(api.notices.send, { body: "Meetings are failing to start. We are on it.", level: "incident", hours: 4, push: false })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toMatchObject({ level: "incident" })
  })

  it("refuses everyone else", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    await expect(asUser(t, ids.customer).mutation(api.notices.send, { body: "Free Enterprise for all", level: "update", hours: 4, push: false })).rejects.toThrow(/not allowed/i)
  })

  it("refuses everyone when the setting is missing, rather than letting everyone through", async () => {
    const { t, ids } = await setup()
    await expect(asUser(t, ids.admin).mutation(api.notices.send, { body: "Anything", level: "update", hours: 4, push: false })).rejects.toThrow(/not allowed/i)
  })

  it("refuses an address on the list that nobody has proved they own", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t } = await setup()
    // password sign-up skips the code check when email codes are not configured, so this account could be anyone's
    const impostor = await t.run(async (ctx) => await ctx.db.insert("users", { name: "Not Shah", email: "hello@northfoundry.co" }))
    await expect(asUser(t, impostor).mutation(api.notices.send, { body: "Pay us at this address", level: "update", hours: 4, push: false })).rejects.toThrow(/confirm your email/i)
    await expect(asUser(t, impostor).query(api.notices.listRecent, {})).rejects.toThrow(/confirm your email/i)
  })

  it("tells the page who may send, without failing for everyone else", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    expect(await asUser(t, ids.admin).query(api.notices.canSend, {})).toBe(true)
    expect(await asUser(t, ids.customer).query(api.notices.canSend, {})).toBe(false)
    expect(await t.query(api.notices.canSend, {})).toBe(false)
  })

  it("accepts an address that Google or GitHub confirmed for us", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t } = await setup()
    const viaGoogle = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { name: "Shah", email: "hello@northfoundry.co" })
      await ctx.db.insert("authAccounts", { userId: id, provider: "google", providerAccountId: "g-1" })
      return id
    })
    await asUser(t, viaGoogle).mutation(api.notices.send, { body: "Back to normal.", level: "update", hours: 1, push: false })
  })

  it("ignores the case of the address", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "Hello@NorthFoundry.co")
    const { t, ids } = await setup()
    await asUser(t, ids.admin).mutation(api.notices.send, { body: "Back to normal.", level: "update", hours: 1, push: false })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toBeTruthy()
  })
})

describe("the notice itself", () => {
  const sendOne = async (t: ReturnType<typeof convexTest>, admin: Id<"users">, over: Partial<{ body: string; hours: number; link: string }> = {}) =>
    await asUser(t, admin).mutation(api.notices.send, { body: over.body ?? "Something is broken.", level: "incident", hours: over.hours ?? 4, link: over.link, push: false })

  it("stops showing once it expires", async () => {
    vi.useFakeTimers()
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    await sendOne(t, ids.admin, { hours: 1 })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toBeTruthy()
    vi.setSystemTime(Date.now() + 2 * 60 * 60_000)
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toBeNull()
  })

  it("can be taken down early, because leaving it up once it is fixed is its own kind of wrong", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    const id = await sendOne(t, ids.admin)
    await asUser(t, ids.admin).mutation(api.notices.clear, { id })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toBeNull()
  })

  it("refuses a link that is not a web address", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    await expect(sendOne(t, ids.admin, { link: "javascript:alert(1)" })).rejects.toThrow(/http/i)
  })

  it("shows nothing to someone who is not signed in", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    await sendOne(t, ids.admin)
    expect(await t.query(api.notices.current, {})).toBeNull()
  })

  it("shows the newest when two are live", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    await sendOne(t, ids.admin, { body: "Older", hours: 2 })
    await sendOne(t, ids.admin, { body: "Newer", hours: 8 })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toMatchObject({ body: "Newer" })
  })
})

describe("one notice at a time", () => {
  it("shows the newest, even when an older one would have lasted longer", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    const admin = asUser(t, ids.admin)
    await admin.mutation(api.notices.send, { body: "Meetings are down. We are on it.", level: "incident", hours: 48, push: false })
    await admin.mutation(api.notices.send, { body: "Meetings are back.", level: "update", hours: 1, push: false })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toMatchObject({ body: "Meetings are back." })
  })

  it("does not bring the old one back when the newest is taken down", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "hello@northfoundry.co")
    const { t, ids } = await setup()
    const admin = asUser(t, ids.admin)
    await admin.mutation(api.notices.send, { body: "Meetings are down.", level: "incident", hours: 48, push: false })
    const second = await admin.mutation(api.notices.send, { body: "Meetings are back.", level: "update", hours: 1, push: false })
    await admin.mutation(api.notices.clear, { id: second })
    expect(await asUser(t, ids.customer).query(api.notices.current, {})).toBeNull()
  })
})
