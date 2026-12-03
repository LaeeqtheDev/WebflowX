import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { candidates, complete, hasAi } from "../convex/aiProviders"

const ok = (content: string, finish = "stop") => new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }], usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 })
const no = (status: number) => new Response("nope", { status })
const ask = (over: Partial<Parameters<typeof complete>[0]> = {}) => complete({ tier: "large", messages: [{ role: "user", content: "hi" }], ...over })

// each call answers with the next reply; returns what was asked for
const serve = (...replies: Response[]) => {
  const calls: { url: string; model: string; body: Record<string, unknown> }[] = []
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body)
    calls.push({ url, model: body.model, body })
    return replies[calls.length - 1] ?? no(500)
  })
  return calls
}

describe("AI providers", () => {
  beforeEach(() => {
    vi.stubEnv("GROQ_API_KEY", "g")
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "acct")
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "c")
    vi.stubEnv("GROQ_AGENT_MODEL", "")
    vi.stubEnv("GROQ_SMALL_MODEL", "")
    vi.spyOn(console, "error").mockImplementation(() => {})
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

  it("lists only configured providers and no retired models", () => {
    const all = [...candidates("large"), ...candidates("small")].map((c) => c.model)
    expect(all.join()).not.toMatch(/llama/)
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "")
    expect(candidates("large").every((c) => c.provider === "groq")).toBe(true)
    vi.stubEnv("GROQ_API_KEY", "")
    expect(hasAi()).toBe(false)
  })

  it("moves on when a model is rate limited or gone, ending at Cloudflare", async () => {
    const calls = serve(no(429), no(404), ok("from cloudflare"))
    const reply = await ask()
    expect(reply).toMatchObject({ model: "@cf/openai/gpt-oss-120b", tokensIn: 10, tokensOut: 5 })
    expect(calls.map((c) => c.model)).toEqual(["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "@cf/openai/gpt-oss-120b"])
    expect(calls[2].url).toContain("/accounts/acct/ai/v1/chat/completions")
  })

  it("skips a provider whose key is refused", async () => {
    const calls = serve(no(401), ok("fine"))
    await ask()
    expect(calls.map((c) => c.model)).toEqual(["openai/gpt-oss-120b", "@cf/openai/gpt-oss-120b"])
  })

  it("sends requests too big for Groq's per-minute limit to Cloudflare first", async () => {
    const calls = serve(ok("fine"))
    await ask({ messages: [{ role: "user", content: "x".repeat(40_000) }] })
    expect(calls[0].model).toBe("@cf/openai/gpt-oss-120b")
  })

  it("won't hand back a cut-off rewrite, and strips a model's thinking", async () => {
    serve(ok("half of", "length"), ok("<think>hmm</think>whole"))
    expect((await ask({ requireComplete: true })).message.content).toBe("whole")
  })

  it("says it's busy when everything is rate limited", async () => {
    serve(no(429), no(429), no(429))
    await expect(ask()).rejects.toMatchObject({ reason: "busy" })
  })
})
