import { describe, expect, it } from "vitest"
import { nextRun, nextRunIn, nextRunOf } from "../convex/recurring"

// What a repeating task reads on the clock of the person who set it, at the instant it fires.
const reads = (t: number, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }).format(new Date(t))

const WINTER = Date.UTC(2027, 0, 10)  // January
const SUMMER = Date.UTC(2027, 5, 10)  // June

describe("repeating tasks keep their hour when the clocks change", () => {
  it("fires at 9 in London in both winter and summer", () => {
    for (const from of [WINTER, SUMMER]) {
      const t = nextRunIn("week", 9, 1, undefined, "Europe/London", from)!
      expect(reads(t, "Europe/London")).toMatch(/Mon.*09:00/)
    }
  })

  it("fires at 9 in New York in both winter and summer", () => {
    for (const from of [WINTER, SUMMER]) {
      const t = nextRunIn("day", 9, undefined, undefined, "America/New_York", from)!
      expect(reads(t, "America/New_York")).toMatch(/09:00/)
    }
  })

  it("is the same instant in a zone with no clock change", () => {
    const winter = nextRunIn("day", 9, undefined, undefined, "Asia/Karachi", WINTER)!
    const summer = nextRunIn("day", 9, undefined, undefined, "Asia/Karachi", SUMMER)!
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
    const t = nextRunIn("month", 7, undefined, 15, "America/New_York", SUMMER)!
    expect(t).toBeGreaterThan(SUMMER)
    expect(reads(t, "America/New_York")).toMatch(/15\/06.*07:00/)
  })

  it("gives up on a zone it does not know, rather than guessing", () => {
    expect(nextRunIn("day", 9, undefined, undefined, "Mars/Olympus_Mons", WINTER)).toBeNull()
  })

  it("falls back on the hour that was stored in UTC, not the local one", () => {
    // 9am New York was saved as 14:00 UTC. If the zone cannot be used, 14:00 UTC is the only figure
    // left that still means anything; falling back on "9" would fire five hours early.
    const rule = { every: "day" as const, hourUTC: 14, timeZone: "Mars/Olympus_Mons", localHour: 9 }
    expect(nextRunOf(rule, WINTER)).toBe(nextRun("day", 14, undefined, undefined, WINTER))
    expect(new Date(nextRunOf(rule, WINTER)).getUTCHours()).toBe(14)
  })

  it("never fires early on the morning the clocks go forward", () => {
    // 02:00 does not exist in New York on 14 March 2027: the clock jumps 01:59 to 03:00.
    const springForward = Date.UTC(2027, 2, 13, 12)
    const t = nextRunIn("day", 2, undefined, undefined, "America/New_York", springForward)!
    expect(reads(t, "America/New_York")).toMatch(/14\/03.*03:00/) // the next hour that exists, not 01:00
  })

  it("uses the usual default when a stored day of the week is out of range", () => {
    // a bad value must not leave the rule firing every seven days at whatever time the tick ran
    const t = nextRunIn("week", 9, 7, undefined, "Europe/London", WINTER)!
    expect(reads(t, "Europe/London")).toMatch(/Mon.*09:00/)
  })
})
