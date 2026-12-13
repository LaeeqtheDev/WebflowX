// A finished workspace someone can look around before building their own. Everything in it is written in
// demoContent.ts, so it costs no AI, appears instantly, and shows the same thing every time.
//
// It is kept apart from real work on purpose: it never counts toward the plan, never bills, is labelled
// "(example)", and clears itself up a week after the person makes a workspace of their own.
import { v, ConvexError } from "convex/values"
import { internalMutation, mutation, MutationCtx } from "./_generated/server"
import type { Id } from "./_generated/dataModel"
import { auth } from "./auth"
import { throttle } from "./rateLimit"
import { demoSetFor, DEMO_FOR_TEMPLATE } from "./demoContent"

const HOUR = 60 * 60_000
/** How long the example sticks around once they have a workspace of their own. */
export const DEMO_GRACE_DAYS = 7

export const create = mutation({
    args: { kind: v.optional(v.string()), template: v.optional(v.string()) },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new ConvexError("Please sign in")
        await throttle(ctx, userId, "demo-create", 3, 60 * 60_000, "example workspaces")

        // One example each: if they come back for it, they get the one they already have.
        const mine = await ctx.db.query("members").withIndex("byUserId", (q) => q.eq("userId", userId)).take(50)
        for (const m of mine) {
            const ws = await ctx.db.get(m.workspaceId)
            if (ws?.isDemo) return ws._id
        }

        const set = demoSetFor(args.kind ?? (args.template ? DEMO_FOR_TEMPLATE[args.template] : undefined))
        const workspaceId = await ctx.db.insert("workspaces", {
            name: set.name,
            userId,
            joinCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
            plan: "free",
            isDemo: true,
        })
        const me = await ctx.db.insert("members", { userId, workspaceId, role: "admin" })

        const cast: Record<string, Id<"members">> = {}
        for (const who of set.cast) {
            const existing = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", who.email)).unique()
            const id = existing?._id ?? (await ctx.db.insert("users", { name: who.name, email: who.email, ...(who.title ? { title: who.title } : {}) }))
            cast[who.name] = await ctx.db.insert("members", { userId: id, workspaceId, role: "member" })
        }
        const memberFor = (name: string) => cast[name] ?? me

        const channels: Record<string, Id<"channels">> = {}
        for (const c of set.channels) {
            channels[c.name] = await ctx.db.insert("channels", { name: c.name, workspaceId, description: c.description })
        }
        const channelFor = (name: string) => channels[name] ?? Object.values(channels)[0]

        for (const m of set.messages) {
            await ctx.db.insert("messages", {
                body: m.body,
                memberId: m.who === "me" ? me : memberFor(m.who),
                workspaceId,
                channelId: channelFor(m.channel),
            })
        }

        // The point of the whole thing: a call that turned itself into work.
        const now = Date.now()
        await ctx.db.insert("meetings", {
            workspaceId,
            roomName: `example-${workspaceId}`,
            title: set.meeting.title,
            createdBy: me,
            startedAt: now - 50 * 60_000,
            endedAt: now - 32 * 60_000,
            activeMembers: [],
            summary: set.meeting.summary.join("\n"),
        })
        await ctx.db.insert("messages", { body: set.recap.lines.join("\n"), memberId: me, workspaceId, channelId: channelFor(set.recap.channel) })

        for (const t of set.tasks) {
            await ctx.db.insert("tasks", {
                workspaceId,
                title: t.title,
                status: t.status,
                priority: t.priority,
                createdBy: me,
                assigneeId: memberFor(t.who),
                ...(t.dueInHours === null ? {} : { dueDate: now + t.dueInHours * HOUR }),
            })
        }

        await ctx.db.insert("notes", { workspaceId, type: "workspace", title: set.note.title, body: set.note.body, authorId: me })
        return workspaceId
    },
})

const wipe = async (ctx: MutationCtx, wid: Id<"workspaces">) => {
    const drop = async (rows: { _id: Id<"messages"> | Id<"tasks"> | Id<"notes"> | Id<"meetings"> | Id<"channels"> | Id<"members"> }[]) => {
        for (const row of rows) await ctx.db.delete(row._id)
    }
    await drop(await ctx.db.query("messages").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wid)).take(1_000))
    await drop(await ctx.db.query("tasks").withIndex("by_workspace_id", (q) => q.eq("workspaceId", wid)).take(1_000))
    await drop(await ctx.db.query("notes").withIndex("by_workspace_id", (q) => q.eq("workspaceId", wid)).take(1_000))
    await drop(await ctx.db.query("meetings").withIndex("by_workspace_id", (q) => q.eq("workspaceId", wid)).take(1_000))
    await drop(await ctx.db.query("channels").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wid)).take(1_000))
    await drop(await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", wid)).take(1_000))
    await ctx.db.delete(wid)
}

/** Throws the example away. It holds nothing real, so there is no are-you-sure dance. */
export const remove = mutation({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new ConvexError("Please sign in")
        const workspace = await ctx.db.get(args.workspaceId)
        if (!workspace?.isDemo) throw new ConvexError("That isn't an example workspace")
        if (workspace.userId !== userId) throw new ConvexError("That example isn't yours")
        await wipe(ctx, args.workspaceId)
        return true
    },
})

/**
 * Called when someone creates a workspace of their own: the example gets a date to go, rather than
 * vanishing from under them while they are still looking at it.
 */
export const startGrace = async (ctx: MutationCtx, userId: Id<"users">) => {
    const mine = await ctx.db.query("members").withIndex("byUserId", (q) => q.eq("userId", userId)).take(50)
    for (const m of mine) {
        const ws = await ctx.db.get(m.workspaceId)
        if (ws?.isDemo && !ws.demoEndsAt) {
            await ctx.db.patch(ws._id, { demoEndsAt: Date.now() + DEMO_GRACE_DAYS * 24 * HOUR })
        }
    }
}

/** Daily sweep: examples whose week is up are removed. */
export const pruneExpired = internalMutation({
    args: {},
    handler: async (ctx) => {
        const all = await ctx.db.query("workspaces").take(5_000)
        const due = all.filter((w) => w.isDemo && w.demoEndsAt && w.demoEndsAt <= Date.now())
        for (const w of due) await wipe(ctx, w._id)
        return due.length
    },
})
