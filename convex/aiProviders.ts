// One place for every AI call: Groq's free tier first, Cloudflare Workers AI as the fallback.
// Used by the Convex agents and by the Next.js AI routes, so it must not import anything Convex-specific.
//
// Keys (set the same ones on the Convex deployment and on Vercel):
//   GROQ_API_KEY
//   CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN   (optional, but without them there is no second provider)

export type Tier = "large" | "small"
export type ProviderName = "groq" | "cloudflare"
export type Candidate = { provider: ProviderName; model: string; url: string; key: string; dailyTokens: number }
export type AiMessage = { role: string; content: string | null; tool_calls?: unknown[]; tool_call_id?: string }
export type AiToolCall = { id: string; type: "function"; function: { name: string; arguments: string } }
export type AiReply = {
    message: { content: string | null; tool_calls?: AiToolCall[] }
    model: string
    tokensIn: number
    tokensOut: number
}

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
const cloudflareUrl = (account: string) => `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`
// Groq's free tier allows about 8,000 tokens a minute per model: bigger requests try Cloudflare first
const GROQ_REQUEST_CEILING = 7_500
const TIMEOUT_MS = 45_000

const num = (value: string | undefined, fallback: number) => (value && Number.isFinite(Number(value)) ? Number(value) : fallback)

// Models in the order they're tried. Only configured providers appear.
export const candidates = (tier: Tier): Candidate[] => {
    const env = process.env
    const out: Candidate[] = []
    const groq = (model: string, dailyTokens: number) => {
        if (env.GROQ_API_KEY && !out.some((c) => c.model === model)) out.push({ provider: "groq", model, url: GROQ_URL, key: env.GROQ_API_KEY, dailyTokens })
    }
    const cloudflare = (model: string, dailyTokens: number) => {
        if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN) {
            out.push({ provider: "cloudflare", model, url: cloudflareUrl(env.CLOUDFLARE_ACCOUNT_ID), key: env.CLOUDFLARE_API_TOKEN, dailyTokens })
        }
    }
    // Cloudflare's free 10,000 neurons a day are shared by both of its models, so each gets about half
    if (tier === "small") {
        const limit = num(env.AI_DAILY_TOKENS_SMALL, 190_000)
        if (env.GROQ_SMALL_MODEL) groq(env.GROQ_SMALL_MODEL, limit)
        groq("openai/gpt-oss-20b", limit)
        cloudflare("@cf/openai/gpt-oss-20b", num(env.AI_DAILY_TOKENS_CF_SMALL, 240_000))
    } else {
        const limit = num(env.AI_DAILY_TOKENS_LARGE, 180_000)
        if (env.GROQ_AGENT_MODEL) groq(env.GROQ_AGENT_MODEL, limit)
        groq("openai/gpt-oss-120b", limit)
        groq("qwen/qwen3.8-27b", limit)
        cloudflare("@cf/openai/gpt-oss-120b", num(env.AI_DAILY_TOKENS_CF_LARGE, 120_000))
    }
    return out
}

export const hasAi = () => candidates("large").length > 0
export const NO_KEY = "The AI key isn't set up yet (GROQ_API_KEY, or CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN)."

export class AiError extends Error {
    constructor(message: string, public reason: "no_key" | "refused" | "busy" | "too_big" | "failed") { super(message) }
}

// rough: about 3.5 characters to a token
const estimate = (body: unknown) => Math.ceil(JSON.stringify(body).length / 3.5)

export type Request = {
    tier: Tier
    messages: AiMessage[]
    tools?: unknown[]
    maxTokens?: number
    temperature?: number
    /** a cut-off answer is useless (rewriting someone's text): try the next model instead */
    requireComplete?: boolean
    /** per model tried; web routes use a short one so fallbacks fit inside the request */
    timeoutMs?: number
}

export const complete = async (req: Request): Promise<AiReply> => {
    let list = candidates(req.tier)
    if (!list.length) throw new AiError(NO_KEY, "no_key")
    const maxTokens = req.maxTokens ?? 1_500
    if (estimate([req.messages, req.tools ?? []]) + maxTokens > GROQ_REQUEST_CEILING) {
        list = [...list.filter((c) => c.provider !== "groq"), ...list.filter((c) => c.provider === "groq")]
    }
    const refused = new Set<ProviderName>()
    const failures: { status: number; detail: string }[] = []
    for (const c of list) {
        if (refused.has(c.provider)) continue
        const abort = new AbortController()
        const timer = setTimeout(() => abort.abort(), req.timeoutMs ?? TIMEOUT_MS)
        try {
            const res = await fetch(c.url, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` },
                signal: abort.signal,
                body: JSON.stringify({
                    model: c.model,
                    // Cloudflare wants a string even on a message that only calls tools
                    messages: c.provider === "cloudflare" ? req.messages.map((m) => ({ ...m, content: m.content ?? "" })) : req.messages,
                    // an empty tool list is rejected by the API, so plain completions send none
                    ...(req.tools?.length ? { tools: req.tools, tool_choice: "auto" } : {}),
                    // gpt-oss thinks before it answers; keep that short so it doesn't eat the answer's tokens
                    ...(c.provider === "groq" && c.model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
                    temperature: req.temperature ?? 0.2,
                    max_tokens: maxTokens,
                }),
            })
            if (!res.ok) {
                const detail = (await res.text().catch(() => "")).slice(0, 160)
                failures.push({ status: res.status, detail })
                console.error(`AI ${c.provider} ${c.model} answered ${res.status}: ${detail}`)
                // a bad key fails every model of that provider
                if (res.status === 401 || res.status === 403) refused.add(c.provider)
                continue
            }
            const data = await res.json()
            const choice = data.choices?.[0]
            const calls = choice?.message?.tool_calls as AiToolCall[] | undefined
            const content = typeof choice?.message?.content === "string" ? choice.message.content.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim() : ""
            if ((!content && !calls?.length) || (req.requireComplete && choice?.finish_reason === "length")) {
                failures.push({ status: 0, detail: "empty or cut-off answer" })
                continue
            }
            return {
                message: { content: content || null, tool_calls: calls?.length ? calls : undefined },
                model: c.model,
                tokensIn: Number(data.usage?.prompt_tokens) || 0,
                tokensOut: Number(data.usage?.completion_tokens) || 0,
            }
        } catch (e) {
            failures.push({ status: 0, detail: e instanceof Error ? e.message : "network error" })
            console.error(`AI ${c.provider} ${c.model} didn't answer`, e)
        } finally {
            clearTimeout(timer)
        }
    }
    const saw = (status: number) => failures.some((f) => f.status === status)
    if (saw(429)) throw new AiError("The AI service is busy, try again in a minute", "busy")
    if (saw(413)) throw new AiError("That's too long for the AI to read in one go", "too_big")
    if (failures.length && failures.every((f) => f.status === 401 || f.status === 403)) throw new AiError("The AI key was refused", "refused")
    const last = failures[failures.length - 1]
    throw new AiError(last ? `The AI service answered ${last.status || ""} ${last.detail}`.trim() : "The AI service didn't answer", "failed")
}

// Proof that a usage report comes from our own server (which holds the same AI key as Convex), not from a browser
export const usageProof = async () => {
    const secret = process.env.GROQ_API_KEY || process.env.CLOUDFLARE_API_TOKEN
    if (!secret) return null
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`webflowx-ai-usage:${secret}`))
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("")
}
