import { describe, expect, it } from "vitest"
import { cleanAiText } from "../src/lib/plain-text"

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
