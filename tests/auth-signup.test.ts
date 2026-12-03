// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { beforeAll, describe, expect, it, vi } from "vitest"
import { convexTest } from "convex-test"
import { exportJWK, exportPKCS8, generateKeyPair } from "jose"
import schema from "../convex/schema"
import { api } from "../convex/_generated/api"

const modules = import.meta.glob("../convex/**/*.ts")
const email = "new.person@example.com"
const password = "correct-horse-battery-9"

// runs the real sign-up and sign-in functions, so an auth library upgrade can't silently break them
describe("password accounts", () => {
  beforeAll(async () => {
    const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true })
    vi.stubEnv("JWT_PRIVATE_KEY", await exportPKCS8(privateKey))
    vi.stubEnv("JWKS", JSON.stringify({ keys: [{ use: "sig", ...(await exportJWK(publicKey)) }] }))
    vi.stubEnv("SITE_URL", "http://localhost:3000")
    vi.stubEnv("CONVEX_SITE_URL", "https://test.convex.site")
    vi.stubEnv("AUTH_RESEND_KEY", "")
  })

  it("signs up, signs in again, and refuses a wrong password", async () => {
    const t = convexTest(schema, modules)
    const run = (flow: "signUp" | "signIn", pass: string) =>
      t.action(api.auth.signIn, { provider: "password", params: { email, password: pass, name: "New Person", flow } })

    expect((await run("signUp", password)).tokens?.token).toBeTruthy()
    expect((await run("signIn", password)).tokens?.token).toBeTruthy()
    await expect(run("signIn", "not-the-password")).rejects.toThrow()

    const users = await t.run((ctx) => ctx.db.query("users").collect())
    expect(users.map((u) => u.email)).toEqual([email])
  }, 30_000)
})
