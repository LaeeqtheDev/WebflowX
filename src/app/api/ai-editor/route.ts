import { NextRequest, NextResponse } from "next/server"
import { fetchQuery } from "convex/nextjs"
import { api } from "../../../../convex/_generated/api"
import { getAuthToken, unauthorized, limited, tooMany } from "@/lib/api-guard"
import { AiError, complete, hasAi } from "../../../../convex/aiProviders"
import { recordAiUsage } from "@/lib/ai-usage"

const MAX_TEXT = 12_000

const SYSTEM_PROMPTS: Record<string, string> = {
    improve: "You are a writing assistant. Improve the writing quality, clarity and flow of the text. Keep the same meaning but make it more polished and professional. Return ONLY the improved text, no explanations.",
    summarize: "You are a writing assistant. Summarize the following text concisely. Return ONLY the summary, no explanations.",
    grammar: "You are a writing assistant. Fix all grammar, spelling and punctuation errors in the text. Return ONLY the corrected text, no explanations.",
    shorter: "You are a writing assistant. Make the following text shorter and more concise while keeping the key points. Return ONLY the shortened text, no explanations.",
    longer: "You are a writing assistant. Expand the following text with more detail and explanation while keeping the same tone. Return ONLY the expanded text, no explanations.",
    formal: "You are a writing assistant. Rewrite the following text in a formal, professional tone. Return ONLY the rewritten text, no explanations.",
    casual: "You are a writing assistant. Rewrite the following text in a casual, friendly conversational tone. Return ONLY the rewritten text, no explanations.",
    translate: "You are a writing assistant. Translate the following text to English. If it is already in English, return it as is. Return ONLY the translated text, no explanations.",
}

// room to fall back to another model before the platform cuts the request off
export const maxDuration = 60

export async function POST(req: NextRequest) {
    try {
        const authToken = await getAuthToken()
        if (!authToken) return unauthorized()
        const me = await fetchQuery(api.users.current, {}, { token: authToken })
        if (!me) return unauthorized()
        if (!(await limited(authToken, "ai-editor", me._id))) return tooMany()

        const body = await req.json().catch(() => null)
        const text = typeof body?.text === "string" ? body.text.slice(0, MAX_TEXT) : ""
        const command = body?.command

        if (!text || !command) {
            return NextResponse.json({ error: "Missing text or command" }, { status: 400 })
        }

        const systemPrompt = SYSTEM_PROMPTS[command]
        if (!systemPrompt) {
            return NextResponse.json({ error: "Invalid command" }, { status: 400 })
        }

        if (!hasAi()) {
            return NextResponse.json({ error: "AI service is not configured" }, { status: 500 })
        }

        const reply = await complete({
            tier: "large",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: text },
            ],
            // room for a rewrite as long as the original; a cut-off answer would replace someone's text with half of it
            maxTokens: Math.min(6_000, Math.max(1_500, Math.ceil(text.length / 2.5) + 800)),
            temperature: 0.4,
            requireComplete: true,
            timeoutMs: 25_000,
        })
        await recordAiUsage(authToken, reply)

        return NextResponse.json({ result: reply.message.content ?? "" })
    } catch (e) {
        if (e instanceof AiError && e.reason === "busy") return NextResponse.json({ error: "AI is busy, try again shortly" }, { status: 429 })
        console.error("AI editor failed", e)
        return NextResponse.json({ error: "AI request failed" }, { status: 502 })
    }
}
