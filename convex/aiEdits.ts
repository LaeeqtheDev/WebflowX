// The writing assistant ("improve this", "make it shorter") spends AI tokens we pay for on every use,
// so each one is claimed against the workspace's monthly allowance before the request is made.
import { v } from "convex/values"
import { mutation, query } from "./_generated/server"
import { findMember } from "./access"
import { auth } from "./auth"
import { PLANS, getPlan } from "./limits"

const month = (t = Date.now()) => new Date(t).toISOString().slice(0, 7)

export const claim = mutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return { allowed: false as const, reason: "auth" as const }
        const member = await findMember(ctx, args.workspaceId, userId)
        const workspace = await ctx.db.get(args.workspaceId)
        if (!member || !workspace) return { allowed: false as const, reason: "auth" as const }

        const plan = getPlan(workspace.plan)
        const cap = PLANS[plan].aiEdits
        const row = await ctx.db.query("aiEditUsage").withIndex("by_workspace_month", (q) => q.eq("workspaceId", args.workspaceId).eq("month", month())).unique()
        const used = row?.count ?? 0
        if (cap !== -1 && used >= cap) return { allowed: false as const, reason: "limit" as const, cap, plan }

        if (row) await ctx.db.patch(row._id, { count: used + 1 })
        else await ctx.db.insert("aiEditUsage", { workspaceId: args.workspaceId, month: month(), count: 1 })
        return { allowed: true as const, left: cap === -1 ? -1 : cap - used - 1, cap, plan }
    },
})

// Shown on the usage screen so an admin can see how much of the allowance is gone.
export const used = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) return null
        const member = await findMember(ctx, args.workspaceId, userId)
        const workspace = await ctx.db.get(args.workspaceId)
        if (!member || !workspace) return null
        const row = await ctx.db.query("aiEditUsage").withIndex("by_workspace_month", (q) => q.eq("workspaceId", args.workspaceId).eq("month", month())).unique()
        return { used: row?.count ?? 0, cap: PLANS[getPlan(workspace.plan)].aiEdits }
    },
})
