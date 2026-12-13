import { describe, expect, it } from "vitest"
import { MAX_MESSAGES, snapshotOf } from "../src/lib/offline-snapshot"

const message = (i: number) => ({ who: `Person ${i}`, text: `message ${i}`, at: 1_700_000_000_000 + i })

describe("the copy kept on the device for the offline page", () => {
  it("keeps only the most recent messages", () => {
    const s = snapshotOf({ workspace: "W", channel: "general", path: "/p", messages: Array.from({ length: 200 }, (_, i) => message(i)) })
    expect(s.messages).toHaveLength(MAX_MESSAGES)
    expect(s.messages.at(-1)?.text).toBe("message 199") // the newest, not the oldest
  })

  it("drops empty messages, so an attachment with no words is not a blank line", () => {
    const s = snapshotOf({ workspace: "W", channel: "general", path: "/p", messages: [message(1), { who: "A", text: "   ", at: 1 }] })
    expect(s.messages).toHaveLength(1)
  })

  it("cuts anything very long, so one pasted log cannot fill the device", () => {
    const s = snapshotOf({ workspace: "W", channel: "general", path: "/p", messages: [{ who: "A".repeat(500), text: "x".repeat(50_000), at: 1 }] })
    expect(s.messages[0].text.length).toBeLessThanOrEqual(600)
    expect(s.messages[0].who.length).toBeLessThanOrEqual(60)
    expect(s.channel.length).toBeLessThanOrEqual(80)
  })

  it("records when it was saved, so the page can say how old it is", () => {
    const before = Date.now()
    const s = snapshotOf({ workspace: "W", channel: "general", path: "/p", messages: [message(1)] })
    expect(s.savedAt).toBeGreaterThanOrEqual(before)
  })
})
