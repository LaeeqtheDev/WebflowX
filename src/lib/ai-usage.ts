import { fetchMutation } from "convex/nextjs"
import { api } from "../../convex/_generated/api"
import { AiReply, usageProof } from "../../convex/aiProviders"
import type { Id } from "../../convex/_generated/dataModel"

// Counts AI used by the web server's routes against the same daily budget the agents check.
// Never blocks the answer: if it can't be recorded, the person still gets their text.
// `where` also charges this call to one workspace's month, so we can see whose AI use costs what.
export const recordAiUsage = async (token: string, reply: AiReply, where?: { workspaceId?: Id<"workspaces">; meetingId?: Id<"meetings"> }) => {
    try {
        const proof = await usageProof()
        if (proof) await fetchMutation(api.aiBudget.report, { proof, model: reply.model, tokens: reply.tokensIn + reply.tokensOut, tokensIn: reply.tokensIn, tokensOut: reply.tokensOut, ...where }, { token })
    } catch (e) {
        console.error("couldn't record AI usage", e)
    }
}
