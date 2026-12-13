import { describe, expect, it } from "vitest"
import { PLANS, getPlan, historyCutoff } from "../convex/limits"
import { PLANS as MARKETING_PLANS } from "../src/lib/marketing-content"

describe("getPlan", () => {
  it("falls back to free for unknown or missing plans", () => {
    expect(getPlan(undefined)).toBe("free")
    expect(getPlan("platinum")).toBe("free")
    expect(getPlan("growth")).toBe("growth")
    expect(getPlan("custom")).toBe("custom")
  })
})

describe("plan limits", () => {
  const order = ["free", "startup", "growth", "enterprise"] as const
  const numeric = ["members", "channels", "dbRows", "meetings", "aiSummaries", "storageMb", "workspaces"] as const

  it("never lowers a limit on a higher plan (-1 means unlimited)", () => {
    const rank = (n: number) => (n === -1 ? Infinity : n)
    for (const key of numeric) {
      for (let i = 1; i < order.length; i++) {
        expect(rank(PLANS[order[i]][key]), `${key}: ${order[i]} vs ${order[i - 1]}`).toBeGreaterThanOrEqual(rank(PLANS[order[i - 1]][key]))
      }
    }
  })

  it("keeps meetings and AI summaries capped even on Enterprise", () => {
    expect(PLANS.enterprise.meetings).toBeGreaterThan(0)
    expect(PLANS.enterprise.aiSummaries).toBeGreaterThan(0)
  })

  // A plan with no ceiling is a bill with no ceiling, so nothing we pay a supplier for by the
  // minute, the call or the token may ever be -1 (unlimited) on any plan, Custom included.
  it("puts a number on every metered allowance, on every plan", () => {
    const metered = ["meetings", "aiSummaries", "agentRuns", "voiceMinutes", "transcriptMinutes", "meetingMinutes", "meetingPeople", "aiEdits", "storageMb"] as const
    for (const plan of Object.keys(PLANS) as (keyof typeof PLANS)[]) {
      for (const key of metered) {
        expect(PLANS[plan][key], `${plan}.${key}`).toBeGreaterThan(0)
      }
    }
  })

  it("leaves Enterprise with real numbers, and puts Custom above it", () => {
    expect(PLANS.enterprise.members).toBe(500)
    expect(PLANS.enterprise.workspaces).toBeGreaterThan(0)
    expect(PLANS.enterprise.dbRows).toBeGreaterThan(0)
    // Custom is agreed with us, so it carries no advertised price
    expect(PLANS.custom.price).toBe(-1)
    expect(PLANS.custom.members).toBe(-1)
  })

  it("keeps guests and integrations off the Free plan", () => {
    expect(PLANS.free.guests).toBe(0)
    expect(PLANS.free.apiKeys).toBe(0)
    expect(PLANS.free.outgoingHooks).toBe(0)
  })

  it("matches the prices advertised on the public pages", () => {
    for (const p of MARKETING_PLANS) {
      const price = PLANS[p.name.toLowerCase() as keyof typeof PLANS].price
      // Custom shows no figure on the site, and carries -1 here
      if (p.price === "") expect(price).toBe(-1)
      else expect(price).toBe(Number(p.price))
    }
  })
})

describe("historyCutoff", () => {
  it("keeps full history on every plan", () => {
    for (const p of ["free", "startup", "growth", "enterprise", "custom", undefined]) expect(historyCutoff(p)).toBeNull()
  })
})

import { removedContentDays } from "../convex/limits"
describe("removedContentDays", () => {
  it("is 90 days on Free and unlimited on paid plans", () => {
    expect(removedContentDays("free")).toBe(90)
    expect(removedContentDays(undefined)).toBe(90)
    for (const p of ["startup", "growth", "enterprise", "custom"]) expect(removedContentDays(p)).toBeNull()
  })
})
