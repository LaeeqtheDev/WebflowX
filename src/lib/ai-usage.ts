import { fetchMutation } from "convex/nextjs"
import { api } from "../../convex/_generated/api"
import { AiReply, usageProof } from "../../convex/aiProviders"

// Counts AI used by the web server's routes against the same daily budget the agents check.
// Never blocks the answer: if it can't be recorded, the person still gets their text.
export const recordAiUsage = async (token: string, reply: AiReply) => {
    try {
        const proof = await usageProof()
        if (proof) await fetchMutation(api.aiBudget.report, { proof, model: reply.model, tokens: reply.tokensIn + reply.tokensOut }, { token })
    } catch (e) {
        console.error("couldn't record AI usage", e)
    }
}
