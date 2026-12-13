// What each workspace's AI has cost us, month by month.
//
// aiUsage (in aiBudget.ts) counts tokens against the account-wide daily budget, which is what stops us
// running past a supplier's free tier. It cannot answer the other question: which customer is expensive?
// This ledger does, so a $49 plan can be checked against what serving it actually costs.
import { v } from "convex/values"
import { internalMutation, MutationCtx, query, QueryCtx } from "./_generated/server"
import { Id } from "./_generated/dataModel"
import { requireActor, isAdminLike } from "./permissions"

export const monthOf = (at = Date.now()) => new Date(at).toISOString().slice(0, 7)

/** Adds one AI call to a workspace's month. Never throws: a missing figure must not fail the work it measures. */
export const addSpend = async (ctx: MutationCtx, workspaceId: Id<"workspaces"> | null | undefined, tokens: number, costUsd: number) => {
    if (!workspaceId || !(tokens > 0)) return
    const month = monthOf()
    const row = await ctx.db
        .query("aiSpend")
        .withIndex("by_workspace_month", (q) => q.eq("workspaceId", workspaceId).eq("month", month))
        .unique()
        .catch(() => null)
    const cost = Number.isFinite(costUsd) ? Math.max(0, costUsd) : 0
    if (row) await ctx.db.patch(row._id, { tokens: row.tokens + tokens, calls: row.calls + 1, costUsd: Math.round((row.costUsd + cost) * 1e6) / 1e6 })
    else await ctx.db.insert("aiSpend", { workspaceId, month, tokens, calls: 1, costUsd: Math.round(cost * 1e6) / 1e6 })
}

export const add = internalMutation({
    args: { workspaceId: v.id("workspaces"), tokens: v.number(), costUsd: v.number() },
    handler: async (ctx, args) => { await addSpend(ctx, args.workspaceId, args.tokens, args.costUsd); return null },
})

const read = async (ctx: QueryCtx, workspaceId: Id<"workspaces">, month: string) => {
    const row = await ctx.db
        .query("aiSpend")
        .withIndex("by_workspace_month", (q) => q.eq("workspaceId", workspaceId).eq("month", month))
        .unique()
        .catch(() => null)
    return { tokens: row?.tokens ?? 0, calls: row?.calls ?? 0, costUsd: row?.costUsd ?? 0 }
}

/** This workspace's AI use this month and last, for the Agents screen. Owner and admins only. */
export const mine = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const a = await requireActor(ctx, args.workspaceId).catch(() => null)
        if (!a || !isAdminLike(a.workspace, a.member)) return null
        const now = Date.now()
        const prev = new Date(now)
        prev.setUTCDate(1)
        prev.setUTCMonth(prev.getUTCMonth() - 1)
        return { month: await read(ctx, args.workspaceId, monthOf(now)), lastMonth: await read(ctx, args.workspaceId, monthOf(prev.getTime())) }
    },
})
