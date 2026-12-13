import { describe, expect, it } from "vitest"
import { cleanAiText } from "../src/lib/plain-text"
import { plainTextOf } from "../src/lib/delta-text"

describe("cleanAiText", () => {
  it("removes bold, headings, backticks and turns bullets into dots", () => {
    expect(cleanAiText("**Data Encryption** - All data is safe\n## Steps\n* one\n- two\nUse `npm`")).toBe("Data Encryption - All data is safe\nSteps\n• one\n• two\nUse npm")
  })
  it("keeps numbered steps, plain text and maths intact", () => {
    expect(cleanAiText("1. Call them\n2. Write 3 * 4 = 12")).toBe("1. Call them\n2. Write 3 * 4 = 12")
  })
  it("collapses long blank runs", () => {
    expect(cleanAiText("a\n\n\n\nb")).toBe("a\n\nb")
  })
})

describe("plainTextOf", () => {
  it("reads the words out of a message body, so a toast never shows raw JSON", () => {
    const delta = JSON.stringify({ ops: [{ insert: "Maya Chen", attributes: { mention: "m1" } }, { insert: " can you look at this?\n" }] })
    expect(plainTextOf(delta)).toBe("Maya Chen can you look at this?")
  })
  it("hands back a plain string, which is what some notifications carry", () => {
    expect(plainTextOf("Send the invoice")).toBe("Send the invoice")
  })
  it("gives nothing for a broken body rather than throwing", () => {
    expect(plainTextOf("{not json")).toBe("")
    expect(plainTextOf("")).toBe("")
  })
})
