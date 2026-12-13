import { v } from "convex/values"
import { internalMutation, internalQuery, mutation, MutationCtx, QueryCtx } from "./_generated/server"
import { auth } from "./auth"
import { Candidate, candidates, Tier, usageProof } from "./aiProviders"
import { costOf } from "./agentRunner"
import { addSpend } from "./aiSpend"

// Daily token budgets per model, shared by every workspace: the free tiers limit the whole account. Agents check
// what's left across every configured model before they start, and switch to their plain, no-AI versions when it's
// nearly gone instead of failing halfway through. Override the defaults with AI_DAILY_TOKENS_LARGE / _SMALL (each
// Groq model) and AI_DAILY_TOKENS_CF_LARGE / _CF_SMALL (Cloudflare) when the account's limits are higher.
export const today = () => new Date().toISOString().slice(0, 10)

const usedByModel = async (ctx: QueryCtx) => {
    const rows = await ctx.db.query("aiUsage").withIndex("by_day_model", (q) => q.eq("day", today())).take(40)
    return new Map(rows.map((r) => [r.model, r.tokens]))
}
const remaining = (list: Candidate[], used: Map<string, number>) => list.reduce((n, c) => n + Math.max(0, c.dailyTokens - (used.get(c.model) ?? 0)), 0)

// tokens left today for this size of model
export const left = internalQuery({
    args: { tier: v.union(v.literal("large"), v.literal("small")) },
    handler: async (ctx, args) => remaining(candidates(args.tier), await usedByModel(ctx)),
})

export const addUsage = async (ctx: MutationCtx, model: string, tokens: number) => {
    if (!model || tokens <= 0) return
    const day = today()
    const row = await ctx.db.query("aiUsage").withIndex("by_day_model", (q) => q.eq("day", day).eq("model", model)).unique()
    if (row) await ctx.db.patch(row._id, { tokens: row.tokens + tokens, calls: row.calls + 1 })
    else await ctx.db.insert("aiUsage", { day, model, tokens, calls: 1 })
}

export const add = internalMutation({
    args: { model: v.string(), tokens: v.number() },
    handler: async (ctx, args) => { await addUsage(ctx, args.model, args.tokens); return null },
})

// The writing assistant and meeting summaries run on the web server; it reports what they used here.
// workspaceId (or the meeting it belongs to) also charges it to that workspace's own month, so we can
// see which customer our AI bill comes from. Either is checked against the caller's membership first.
export const report = mutation({
    args: {
        proof: v.string(), model: v.string(), tokens: v.number(),
        // sent separately where the caller has them: input and output are priced very differently,
        // and charging the whole lot at the output rate overstates what a workspace cost us
        tokensIn: v.optional(v.number()), tokensOut: v.optional(v.number()),
        workspaceId: v.optional(v.id("workspaces")),
        meetingId: v.optional(v.id("meetings")),
    },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return false
        const expected = await usageProof()
        if (!expected || args.proof !== expected) return false
        if (![...candidates("large"), ...candidates("small")].some((c) => c.model === args.model)) return false
        if (!Number.isFinite(args.tokens)) return false
        const tokens = Math.min(Math.round(args.tokens), 100_000)
        await addUsage(ctx, args.model, tokens)

        let workspaceId = args.workspaceId ?? null
        if (!workspaceId && args.meetingId) workspaceId = (await ctx.db.get(args.meetingId))?.workspaceId ?? null
        if (workspaceId) {
            const member = await ctx.db
                .query("members")
                .withIndex("byWorkspaceId_user_id", (q) => q.eq("workspaceId", workspaceId!).eq("userId", userId))
                .unique()
                .catch(() => null)
            const split = Number.isFinite(args.tokensIn) && Number.isFinite(args.tokensOut)
                ? { in: Math.max(0, Math.round(args.tokensIn!)), out: Math.max(0, Math.round(args.tokensOut!)) }
                : { in: 0, out: tokens } // no split given: price it all at the dearer rate rather than guess low
            if (member) await addSpend(ctx, workspaceId, tokens, costOf(args.model, split.in, split.out))
        }
        return true
    },
})

// what's been used today, for the Agents screen (admins)
export const usedToday = internalQuery({
    args: {},
    handler: async (ctx) => {
        const used = await usedByModel(ctx)
        const of = (tier: Tier) => {
            const list = candidates(tier)
            return { used: list.reduce((n, c) => n + (used.get(c.model) ?? 0), 0), limit: list.reduce((n, c) => n + c.dailyTokens, 0) }
        }
        const large = of("large"), small = of("small")
        return { large: large.used, small: small.used, largeLimit: large.limit, smallLimit: small.limit }
    },
})
