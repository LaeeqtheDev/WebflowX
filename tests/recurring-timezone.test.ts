import { describe, expect, it } from "vitest"
import { nextRun, nextRunIn } from "../convex/recurring"

// What a repeating task reads on the clock of the person who set it, at the instant it fires.
const reads = (t: number, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }).format(new Date(t))

const WINTER = Date.UTC(2027, 0, 10)  // January
const SUMMER = Date.UTC(2027, 5, 10)  // June

describe("repeating tasks keep their hour when the clocks change", () => {
  it("fires at 9 in London in both winter and summer", () => {
    for (const from of [WINTER, SUMMER]) {
      const t = nextRunIn("week", 9, 1, undefined, "Europe/London", from)
      expect(reads(t, "Europe/London")).toMatch(/Mon.*09:00/)
    }
  })

  it("fires at 9 in New York in both winter and summer", () => {
    for (const from of [WINTER, SUMMER]) {
      const t = nextRunIn("day", 9, undefined, undefined, "America/New_York", from)
      expect(reads(t, "America/New_York")).toMatch(/09:00/)
    }
  })

  it("is the same instant in a zone with no clock change", () => {
    const winter = nextRunIn("day", 9, undefined, undefined, "Asia/Karachi", WINTER)
    const summer = nextRunIn("day", 9, undefined, undefined, "Asia/Karachi", SUMMER)
    expect(new Date(winter).getUTCHours()).toBe(4) // 9am PKT is 04:00 UTC all year
    expect(new Date(summer).getUTCHours()).toBe(4)
  })

  it("the old UTC-only schedule drifts, which is the bug this replaces", () => {
    const winter = nextRun("day", 9, undefined, undefined, WINTER)
    const summer = nextRun("day", 9, undefined, undefined, SUMMER)
    expect(reads(winter, "Europe/London")).toMatch(/09:00/)
    expect(reads(summer, "Europe/London")).toMatch(/10:00/) // an hour late for half the year
  })

  it("lands on the right day of the month, and always in the future", () => {
    const t = nextRunIn("month", 7, undefined, 15, "America/New_York", SUMMER)
    expect(t).toBeGreaterThan(SUMMER)
    expect(reads(t, "America/New_York")).toMatch(/15\/06.*07:00/)
  })

  it("falls back to the plain UTC schedule for a zone it does not know", () => {
    const t = nextRunIn("day", 9, undefined, undefined, "Mars/Olympus_Mons", WINTER)
    expect(t).toBe(nextRun("day", 9, undefined, undefined, WINTER))
  })
})
