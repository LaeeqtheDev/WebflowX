import { describe, expect, it } from "vitest"
import { PACKS, packCount } from "../src/lib/packs"
import { TEAM_APPS } from "../src/lib/apps"

describe("starter packs", () => {
  it("has unique keys and fits the Free plan channel limit", () => {
    expect(new Set(PACKS.map((p) => p.key)).size).toBe(PACKS.length)
    for (const p of PACKS) expect(p.channels.length).toBeLessThanOrEqual(4)
  })
  it("only uses real apps, valid channel names and non-empty content", () => {
    const apps = new Set(TEAM_APPS.map((a) => a.id))
    for (const p of PACKS) {
      for (const a of p.apps) expect(apps.has(a)).toBe(true)
      for (const c of p.channels) expect(c).toMatch(/^[a-z0-9-]+$/)
      expect(p.tasks.length).toBeGreaterThan(0)
      expect(p.note.title.length).toBeGreaterThan(0)
      for (const r of p.rules) expect(r.text.length).toBeGreaterThan(0)
      expect(packCount(p).channels).toBe(p.channels.length)
    }
  })
})
