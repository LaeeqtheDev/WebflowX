import { describe, expect, it } from "vitest"
import { APPS } from "../src/lib/apps"
import { PLAN_LIMITS } from "../src/lib/plans"

describe("Apps catalog", () => {
  it("has unique apps, each with steps", () => {
    expect(new Set(APPS.map((a) => a.id)).size).toBe(APPS.length)
    for (const a of APPS) {
      expect(a.steps.length).toBeGreaterThan(0)
      expect(a.tagline.length).toBeGreaterThan(10)
    }
  })

  it("only names plans that exist, and matches what each tool really needs", () => {
    const need = { apiKey: "startup", incoming: "startup", github: "growth", outgoing: "growth" } as const
    const label = (k: string) => (k === "startup" ? "Startup and up" : "Growth and up")
    for (const a of APPS) {
      if (a.uses === "calendar") { expect(a.plan).toBe("All plans"); continue }
      expect(a.plan).toBe(label(need[a.uses]))
    }
    const hooks = { startup: PLAN_LIMITS.startup, growth: PLAN_LIMITS.growth }
    expect(hooks.startup.apiKeys).toBeGreaterThan(0)
    expect(hooks.startup.incomingHooks).toBeGreaterThan(0)
    expect(hooks.startup.githubHooks).toBe(0)
    expect(hooks.growth.githubHooks).toBeGreaterThan(0)
    expect(hooks.startup.outgoingHooks).toBe(0)
    expect(hooks.growth.outgoingHooks).toBeGreaterThan(0)
  })
})
