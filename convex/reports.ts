// Reports the workspace owner asked for: who has access to what, what has been changing, and an
// automatic weekly copy of the workspace so there is always something recent to fall back on.
import { v, ConvexError } from "convex/values"
import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import { requireActor, isOwner, isAdminLike, permissionList, roleOf } from "./permissions"
import { logAudit } from "./audit"

/** Three months of copies, oldest dropped, so storage does not grow forever. */
export const KEEP_BACKUPS = 3
/** A snapshot stops here and says it is partial, rather than timing out on a huge workspace. */
export const BACKUP_ROW_CAP = 20_000

// ---------- who has access ----------

export const access = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!isAdminLike(workspace, member)) return null

        const members = await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", args.workspaceId)).take(1_000)
        const rows = await Promise.all(members.map(async (m) => {
            const user = await ctx.db.get(m.userId)
            const seen = await ctx.db.query("presence").withIndex("by_user_id", (q) => q.eq("userId", m.userId)).unique()
            const tf = await ctx.db.query("twoFactor").withIndex("by_user_id", (q) => q.eq("userId", m.userId)).unique()
            const custom = m.customRoleId ? workspace.customRoles?.find((r) => r.id === m.customRoleId) : undefined
            return {
                memberId: m._id,
                name: user?.name ?? "Unknown",
                email: user?.email ?? null,
                role: roleOf(workspace, m),
                customRole: custom?.name ?? null,
                permissions: permissionList(workspace, m),
                twoFactor: !!tf?.enabled,
                joined: m._creationTime,
                lastSeen: seen?.lastSeen ?? null,
            }
        }))
        rows.sort((a, b) => a.name.localeCompare(b.name))

        const now = Date.now()
        const month = 30 * 24 * 60 * 60_000
        return {
            rows,
            isOwner: isOwner(workspace, member),
            summary: {
                people: rows.filter((r) => r.role !== "guest").length,
                guests: rows.filter((r) => r.role === "guest").length,
                admins: rows.filter((r) => r.role === "owner" || r.role === "admin").length,
                withoutTwoFactor: rows.filter((r) => !r.twoFactor).length,
                // people who still have access but have not opened the app in a month
                dormant: rows.filter((r) => !r.lastSeen || now - r.lastSeen > month).length,
                require2fa: !!workspace.require2fa,
            },
        }
    },
})

// ---------- what has been changing ----------

const GROUPS: { key: string; label: string; match: (a: string) => boolean }[] = [
    { key: "people", label: "People joining and leaving", match: (a) => a.startsWith("member.") || a.startsWith("invite") },
    { key: "roles", label: "Roles and permissions", match: (a) => a.startsWith("role") || a.includes("permission") || a === "member.role" },
    { key: "channels", label: "Channels", match: (a) => a.startsWith("channel") },
    { key: "deletions", label: "Things deleted", match: (a) => a.includes("delete") || a.includes("remove") },
    { key: "workspace", label: "Workspace settings", match: (a) => a.startsWith("workspace") || a.startsWith("plan") || a.startsWith("security") },
]

export const activity = query({
    args: { workspaceId: v.id("workspaces"), days: v.optional(v.number()) },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!isAdminLike(workspace, member)) return null

        const days = Math.min(90, Math.max(7, Math.round(args.days ?? 30)))
        const since = Date.now() - days * 24 * 60 * 60_000
        const rows = await ctx.db.query("auditLog").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(1_000)
        const inRange = rows.filter((r) => r._creationTime >= since)

        const named = await Promise.all(inRange.slice(0, 50).map(async (r) => {
            const actor = await ctx.db.get(r.actorId)
            const user = actor ? await ctx.db.get(actor.userId) : null
            return { at: r._creationTime, action: r.action, detail: r.detail ?? null, by: user?.name ?? "Someone" }
        }))

        // who is making the changes, so an owner can see where the activity is coming from
        const byActor = new Map<string, number>()
        for (const r of inRange) byActor.set(r.actorId as string, (byActor.get(r.actorId as string) ?? 0) + 1)
        const top = await Promise.all([...byActor.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(async ([id, count]) => {
            const actor = await ctx.db.get(id as Id<"members">)
            const user = actor ? await ctx.db.get(actor.userId) : null
            return { name: user?.name ?? "Someone", count }
        }))

        return {
            days,
            total: inRange.length,
            capped: rows.length === 1_000 && inRange.length === 1_000,
            groups: GROUPS.map((g) => ({ key: g.key, label: g.label, count: inRange.filter((r) => g.match(r.action)).length })),
            top,
            recent: named,
        }
    },
})

// ---------- automatic weekly copy ----------

export const backups = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!isOwner(workspace, member)) return null
        const rows = await ctx.db.query("backups").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(KEEP_BACKUPS + 2)
        return {
            on: !!workspace.autoBackup,
            rows: await Promise.all(rows.map(async (b) => ({
                id: b._id,
                at: b._creationTime,
                bytes: b.bytes,
                partial: b.partial,
                counts: b.counts,
                url: await ctx.storage.getUrl(b.storageId),
            }))),
        }
    },
})

export const setAutoBackup = mutation({
    args: { workspaceId: v.id("workspaces"), on: v.boolean() },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!isOwner(workspace, member)) throw new ConvexError("Only the workspace owner can change backups")
        await ctx.db.patch(args.workspaceId, { autoBackup: args.on })
        await logAudit(ctx, args.workspaceId, member._id, "workspace.backup", args.on ? "Monthly backup on" : "Monthly backup off")
        return args.on
    },
})

/** Takes one now, so the owner does not have to wait a week to see that it works. */
export const backupNow = mutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!isOwner(workspace, member)) throw new ConvexError("Only the workspace owner can take a backup")
        await ctx.scheduler.runAfter(0, internal.reports.runBackup, { workspaceId: args.workspaceId })
        return true
    },
})

export const listForBackup = internalQuery({
    args: {},
    handler: async (ctx) => {
        // by index: reading every workspace and filtering stopped at 5,000, so past that some would have been skipped silently
        const on = await ctx.db.query("workspaces").withIndex("by_auto_backup", (q) => q.eq("autoBackup", true)).take(5_000)
        return on.map((w) => w._id)
    },
})

export const collect = internalQuery({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const workspace = await ctx.db.get(args.workspaceId)
        if (!workspace) return null
        let budget = BACKUP_ROW_CAP
        const take = async <T>(rows: Promise<T[]>): Promise<T[]> => {
            const r = await rows
            budget -= r.length
            return r
        }
        const wid = args.workspaceId
        const members = await take(ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wid)).take(Math.max(0, Math.min(1_000, budget))))
        const channels = await take(ctx.db.query("channels").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wid)).take(Math.max(0, Math.min(500, budget))))
        const tasks = await take(ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", wid)).take(Math.max(0, Math.min(5_000, budget))))
        const messages = await take(ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wid)).order("desc").take(Math.max(0, Math.min(10_000, budget))))

        const names = new Map<string, string>()
        for (const m of members) {
            const u = await ctx.db.get(m.userId)
            names.set(m._id as string, u?.name ?? "Unknown")
        }
        const channelName = new Map(channels.map((c) => [c._id as string, c.name]))

        return {
            workspace: { id: wid as string, name: workspace.name, plan: workspace.plan ?? "free", takenAt: new Date().toISOString() },
            members: members.map((m) => ({ name: names.get(m._id as string) ?? "Unknown", role: m.role, joined: new Date(m._creationTime).toISOString() })),
            channels: channels.map((c) => ({ name: c.name, locked: !!c.isPrivate, readOnly: !!c.readOnly })),
            tasks: tasks.map((t) => ({ title: t.title, status: t.status, priority: t.priority ?? null, due: t.dueDate ? new Date(t.dueDate).toISOString() : null, assignee: t.assigneeId ? names.get(t.assigneeId as string) ?? null : null })),
            messages: messages.filter((m) => m.channelId && !m.conversationId).map((m) => ({
                channel: m.channelId ? channelName.get(m.channelId as string) ?? null : null,
                by: names.get(m.memberId as string) ?? "Unknown",
                at: new Date(m._creationTime).toISOString(),
                body: m.body,
            })),
            partial: budget <= 0,
        }
    },
})

export const saveBackup = internalMutation({
    args: { workspaceId: v.id("workspaces"), storageId: v.id("_storage"), bytes: v.number(), partial: v.boolean(), counts: v.object({ members: v.number(), channels: v.number(), tasks: v.number(), messages: v.number() }) },
    handler: async (ctx, args) => {
        await ctx.db.insert("backups", { workspaceId: args.workspaceId, storageId: args.storageId, bytes: args.bytes, partial: args.partial, counts: args.counts })
        // keep only the most recent few, and delete the files of the ones that fall off
        const all = await ctx.db.query("backups").withIndex("by_workspace_id", (q) => q.eq("workspaceId", args.workspaceId)).order("desc").take(50)
        for (const old of all.slice(KEEP_BACKUPS)) {
            await ctx.storage.delete(old.storageId).catch(() => undefined)
            await ctx.db.delete(old._id)
        }
    },
})

export const runBackup = internalAction({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const data = await ctx.runQuery(internal.reports.collect, { workspaceId: args.workspaceId })
        if (!data) return
        const json = JSON.stringify(data, null, 2)
        const blob = new Blob([json], { type: "application/json" })
        const storageId = await ctx.storage.store(blob)
        await ctx.runMutation(internal.reports.saveBackup, {
            workspaceId: args.workspaceId,
            storageId,
            bytes: blob.size,
            partial: data.partial,
            counts: { members: data.members.length, channels: data.channels.length, tasks: data.tasks.length, messages: data.messages.length },
        })
    },
})

/** Runs the monthly pass, one workspace at a time so a big account cannot stall the rest. */
export const monthlyBackups = internalAction({
    args: {},
    handler: async (ctx) => {
        const ids = (await ctx.runQuery(internal.reports.listForBackup, {})) as Id<"workspaces">[]
        for (const workspaceId of ids) {
            try { await ctx.runAction(internal.reports.runBackup, { workspaceId }) } catch { /* one failure must not stop the others */ }
        }
    },
})
