// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"

const modules = import.meta.glob("../convex/**/*.ts")
const asUser = (t: ReturnType<typeof convexTest>, id: Id<"users">) => t.withIdentity({ subject: `${id}|session` })

async function setup() {
  const t = convexTest(schema, modules)
  const ids = await t.run(async (ctx) => {
    const dev = await ctx.db.insert("users", { name: "Dev Patel" })
    const guest = await ctx.db.insert("users", { name: "Gus Guest" })
    const eve = await ctx.db.insert("users", { name: "Eve Outsider" })
    const ws = await ctx.db.insert("workspaces", { name: "Bright", userId: dev, joinCode: "ABC123" })
    const devM = await ctx.db.insert("members", { userId: dev, workspaceId: ws, role: "admin" })
    await ctx.db.insert("members", { userId: guest, workspaceId: ws, role: "guest" })
    const task = await ctx.db.insert("tasks", { title: "Email the venue", status: "todo", priority: "medium", workspaceId: ws, createdBy: devM })
    return { dev, guest, eve, ws, task }
  })
  return { t, ids }
}

const model = (status = 200) => {
  const fn = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Steps: 1. Write to them." } }], usage: { prompt_tokens: 500, completion_tokens: 50 } }), { status }))
  vi.stubGlobal("fetch", fn)
  return fn
}

describe("help me do this", () => {
  beforeEach(() => { vi.stubEnv("GROQ_API_KEY", "test-key") })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  const runs = (t: ReturnType<typeof convexTest>) => t.run((c) => c.db.query("agentRuns").collect())

  it("answers a member, counts one run and changes nothing", async () => {
    const { t, ids } = await setup()
    model()
    await expect(asUser(t, ids.dev).action(api.taskHelp.run, { taskId: ids.task })).resolves.toBe("Steps: 1. Write to them.")
    expect((await runs(t)).map((r) => r.status)).toEqual(["done"])
    expect(await t.run((c) => c.db.get(ids.task))).toMatchObject({ title: "Email the venue", status: "todo" })
  })

  it("refuses guests and outsiders without calling the model", async () => {
    const { t, ids } = await setup()
    const fn = model()
    for (const who of [ids.guest, ids.eve]) await expect(asUser(t, who).action(api.taskHelp.run, { taskId: ids.task })).rejects.toThrow(/can't get help/)
    expect(fn).not.toHaveBeenCalled()
  })

  // A brand-new free workspace is inside its first-two-weeks allowance (25 runs), which is above the
  // hourly throttle, so this checks the ordinary monthly wall from a fortnight later.
  it("stops at the monthly plan limit", async () => {
    const { t, ids } = await setup()
    model()
    vi.useFakeTimers()
    try {
      vi.setSystemTime(Date.now() + 15 * 24 * 60 * 60_000)
      for (let i = 0; i < 5; i++) await asUser(t, ids.dev).action(api.taskHelp.run, { taskId: ids.task })
      await expect(asUser(t, ids.dev).action(api.taskHelp.run, { taskId: ids.task })).rejects.toThrow(/LIMIT_REACHED:agentRuns:5:free/)
    } finally {
      vi.useRealTimers()
    }
  })

  it("doesn't charge a run when the AI fails", async () => {
    const { t, ids } = await setup()
    model(500)
    vi.spyOn(console, "error").mockImplementation(() => {})
    await expect(asUser(t, ids.dev).action(api.taskHelp.run, { taskId: ids.task })).rejects.toThrow(/busy/)
    expect(await runs(t)).toEqual([])
  })
})
