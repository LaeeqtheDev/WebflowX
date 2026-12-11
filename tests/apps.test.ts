import { describe, expect, it } from "vitest"
import { TEAM_APPS } from "../src/lib/apps"

describe("Apps catalog", () => {
  it("has unique apps, each with a page path and plain wording", () => {
    expect(new Set(TEAM_APPS.map((a) => a.id)).size).toBe(TEAM_APPS.length)
    for (const a of TEAM_APPS) {
      expect(a.path).toBe(a.id)
      expect(a.tagline.length).toBeGreaterThan(10)
      expect(a.tagline + a.detail).not.toMatch(/webhook|API|token|endpoint/i)
    }
  })
})
