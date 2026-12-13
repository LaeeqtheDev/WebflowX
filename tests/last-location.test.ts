// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest"
import { forgetLocation, lastLocation, rememberLocation } from "@/lib/last-location"

const PATH = "/dashboard/workspace/abc123/channel/def456"

describe("last location", () => {
  beforeEach(() => localStorage.clear())

  it("remembers a channel for the account that was there, and forgets it", () => {
    rememberLocation(PATH, "user1")
    expect(lastLocation("user1")).toBe(PATH)
    forgetLocation()
    expect(lastLocation("user1")).toBeNull()
  })

  // Two people on one computer, or one person with a second account: the remembered page belongs to
  // whoever was signed in, and must not send the next account into a workspace it cannot open.
  it("gives nothing to a different account, or when nobody is signed in", () => {
    rememberLocation(PATH, "user1")
    expect(lastLocation("user2")).toBeNull()
    expect(lastLocation()).toBeNull()
  })

  it("ignores an entry saved before paths were tied to an account", () => {
    localStorage.setItem("wfx:last-path", PATH)
    expect(lastLocation("user1")).toBeNull()
  })

  it("only ever stores a channel path inside the app (no open redirects)", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/dashboard/workspace/a/channel/b/../../x", "/other", "javascript:alert(1)", "/dashboard/workspace/a/tasks"]) {
      rememberLocation(bad, "user1")
      expect(lastLocation("user1")).toBeNull()
    }
    localStorage.setItem("wfx:last-path", JSON.stringify({ path: "https://evil.com", userId: "user1" }))
    expect(lastLocation("user1")).toBeNull()
    localStorage.setItem("wfx:last-path", "not json")
    expect(lastLocation("user1")).toBeNull()
  })
})
