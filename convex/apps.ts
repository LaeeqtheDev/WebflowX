// Team apps: small add-ons an admin switches on for the workspace with one click.
import { v, ConvexError } from "convex/values"
import { mutation, query, QueryCtx, MutationCtx } from "./_generated/server"
import { Id } from "./_generated/dataModel"
import { requireActor, hasPermission, isAdminLike } from "./permissions"

export const APP_IDS = ["ideas", "kudos", "pulse"] as const
export type AppId = (typeof APP_IDS)[number]

// Throws unless the app is switched on for this workspace (used by every team-app function).
export const requireApp = async (ctx: QueryCtx | MutationCtx, workspaceId: Id<"workspaces">, app: AppId) => {
    const actor = await requireActor(ctx, workspaceId)
    if (!(actor.workspace.apps ?? []).includes(app)) throw new ConvexError("This app isn't switched on for the workspace")
    return actor
}

export const installed = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const a = await requireActor(ctx, args.workspaceId).catch(() => null)
        if (!a) return null
        // "fresh" decides whether the set-up-my-workspace packs are offered at all: a workspace already
        // in use doesn't need them, and nobody should be able to pour a template into a busy workspace.
        const channels = await ctx.db.query("channels").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId)).take(4)
        const tasks = await ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId)).take(3)
        return {
            apps: (a.workspace.apps ?? []).filter((x) => (APP_IDS as readonly string[]).includes(x)),
            canManage: hasPermission(a.workspace, a.member, "editWorkspace"),
            isAdmin: isAdminLike(a.workspace, a.member),
            fresh: channels.length <= 2 && tasks.length === 0,
        }
    },
})

export const setInstalled = mutation({
    args: { workspaceId: v.id("workspaces"), app: v.string(), on: v.boolean() },
    handler: async (ctx, args) => {
        const { workspace, member } = await requireActor(ctx, args.workspaceId)
        if (!hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only admins can add or remove apps")
        if (!(APP_IDS as readonly string[]).includes(args.app)) throw new ConvexError("Unknown app")
        const now = new Set(workspace.apps ?? [])
        if (args.on) now.add(args.app); else now.delete(args.app)
        await ctx.db.patch(args.workspaceId, { apps: [...now] })
        return null
    },
})
