import { NextRequest, NextResponse } from "next/server"
import { fetchQuery, fetchMutation } from "convex/nextjs"
import { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { getAuthToken, unauthorized, limited, tooMany } from "@/lib/api-guard"
import { AiError, complete, hasAi, NO_KEY } from "../../../../convex/aiProviders"
import { recordAiUsage } from "@/lib/ai-usage"

const MAX_TRANSCRIPT = 60_000
const SHORT_TRANSCRIPT = 16_000

// room to fall back to another model before the platform cuts the request off
export const maxDuration = 60

export async function POST(req: NextRequest) {
    try {
        const authToken = await getAuthToken()
        if (!authToken) return unauthorized()
        const me = await fetchQuery(api.users.current, {}, { token: authToken })
        if (!me) return unauthorized()
        if (!(await limited(authToken, "ai-summary", me._id))) return tooMany()

        const body = await req.json().catch(() => null)
        const meetingId = typeof body?.meetingId === "string" ? (body.meetingId as Id<"meetings">) : null
        if (!meetingId) {
            return NextResponse.json({ error: "Missing meeting" }, { status: 400 })
        }
        // The plan's monthly limit is enforced here too: a summary needs a credit claimed in Convex just before.
        const hasClaim = await fetchQuery(api.meetings.hasSummaryClaim, { id: meetingId }, { token: authToken }).catch(() => false)
        if (!hasClaim) {
            return NextResponse.json({ error: "No AI summary credit available for this meeting" }, { status: 403 })
        }
        const raw = body?.transcript
        if (typeof raw !== "string") {
            return NextResponse.json({ error: "Transcript is too short or empty" }, { status: 400 })
        }
        const transcript = raw.slice(0, MAX_TRANSCRIPT)

        if (transcript.trim().length < 10) {
            return NextResponse.json(
                { error: "Transcript is too short or empty" }, 
                { status: 400 }
            )
        }

        if (!hasAi()) {
            console.error(NO_KEY)
            return NextResponse.json({ error: "AI service is not configured. Please add the AI keys to the server settings." }, { status: 500 })
        }

        const messagesFor = (text: string) => [
            {
                role: "system",
                content: `You are a professional meeting summarizer. Your task is to analyze meeting transcripts and create clear, actionable summaries. Be concise but thorough. Focus on extracting key decisions, action items, and important discussion points.`
            },
            {
                role: "user",
                content: `Please analyze this meeting transcript and provide a structured summary.

TRANSCRIPT:
${text}

Provide the summary in this exact format:

📋 Meeting Summary

🎯 Key Points
- List the main topics discussed (3-5 bullet points)

✅ Decisions Made
- List any decisions that were made (if none, write "No explicit decisions recorded")

📌 Action Items
- List any tasks or next steps mentioned with owners if known (if none, write "No action items identified")

💡 Overall Summary
Write a 2-3 sentence overview of the meeting's purpose and outcome.`
            }
        ]

        const ask = (text: string) => complete({ tier: "large", messages: messagesFor(text), maxTokens: 1_800, temperature: 0.3, timeoutMs: 25_000 })
        let reply
        let shortened = false
        try {
            reply = await ask(transcript)
        } catch (e) {
            // a long meeting can be more than the free tiers take at once: summarise its start and end
            if (!(e instanceof AiError) || !["too_big", "busy", "failed"].includes(e.reason) || transcript.length <= SHORT_TRANSCRIPT) throw e
            shortened = true
            reply = await ask(`${transcript.slice(0, SHORT_TRANSCRIPT / 2)}\n\n[... middle of the meeting left out ...]\n\n${transcript.slice(-SHORT_TRANSCRIPT / 2)}`)
        }
        await recordAiUsage(authToken, reply, { meetingId })

        const text = reply.message.content
        if (!text) {
            return NextResponse.json({ error: "AI did not generate a summary" }, { status: 500 })
        }
        const summary = shortened ? `${text}\n\nNote: this meeting was too long to read in full, so the summary covers its start and end.` : text

        await fetchMutation(api.meetings.consumeSummaryClaim, { id: meetingId }, { token: authToken }).catch(() => undefined)

        return NextResponse.json({ summary })
    } catch (e: unknown) {
        console.error("AI Summary API error:", e)
        if (e instanceof AiError && e.reason === "busy") return NextResponse.json({ error: "The AI service is busy. Please try again in a moment." }, { status: 429 })
        if (e instanceof AiError && e.reason === "refused") return NextResponse.json({ error: "The AI key is invalid. Check the AI keys in the server settings." }, { status: 500 })
        return NextResponse.json(
            { error: "Failed to generate summary" }, 
            { status: 500 }
        )
    }
}
