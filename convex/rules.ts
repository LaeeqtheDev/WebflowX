// Custom automation rules: "when this happens, do that". Admins write them in plain words on the Agents page.
// Triggers are things that already happen in the workspace; actions are a message in a channel or a new task.
// Rules never trigger other rules (what a rule posts or creates fires nothing), and each workspace has a daily cap.
import { v, ConvexError } from "convex/values"
import { internalMutation, mutation, query, MutationCtx, QueryCtx } from "./_generated/server"
import { internal } from "./_generated/api"
import { notifyMentions } from "./messageHelpers"
import { Id } from "./_generated/dataModel"
import { isAdmin, signedInMember } from "./agents"
import { checkLimit } from "./limits"
import { consume } from "./rateLimit"
import { canViewChannel } from "./permissions"
import { text } from "./validate"

export const TRIGGERS = ["task.created", "task.completed", "member.joined", "meeting.ended"] as const
export type RuleTrigger = (typeof TRIGGERS)[number]
const triggerV = v.union(...TRIGGERS.map((t) => v.literal(t)))
const actionV = v.union(v.literal("post"), v.literal("task"))

const MAX_NAME = 80
const MAX_TEXT = 500
const RUNS_PER_DAY = 300

type Ctx = QueryCtx | MutationCtx
type Vars = {
    task?: string; person?: string; meeting?: string; member?: string
    /** who {person} and {member} are, so the posted message can mention them properly */
    personId?: string; memberId?: string
}

// {task}, {person}, {meeting} and {member} in a rule's text are filled in from what happened
export const fill = (template: string, vars: Vars) =>
    template.replace(/\{(task|person|meeting|member)\}/g, (_, k: "task" | "person" | "meeting" | "member") => vars[k] ?? "")

/**
 * The same, but as a message body, with {person} and {member} turned into real mentions: highlighted,
 * and they open that person's profile when clicked. A plain name in a welcome message looked like a bug.
 */
export const fillDelta = (template: string, vars: Vars): string => {
    const ops: { insert: string; attributes?: { mention: string } }[] = []
    let last = 0
    for (const m of template.matchAll(/\{(task|person|meeting|member)\}/g)) {
        const key = m[1] as "task" | "person" | "meeting" | "member"
        const at = m.index ?? 0
        if (at > last) ops.push({ insert: template.slice(last, at) })
        const value = vars[key] ?? ""
        const id = key === "person" ? vars.personId : key === "member" ? vars.memberId : undefined
        if (value) ops.push(id ? { insert: value, attributes: { mention: id } } : { insert: value })
        last = at + m[0].length
    }
    if (last < template.length) ops.push({ insert: template.slice(last) })
    return JSON.stringify({ ops: [...ops.filter((o) => o.insert !== ""), { insert: "\n" }] })
}

const rulesFor = (ctx: Ctx, workspaceId: Id<"workspaces">, trigger: RuleTrigger) =>
    ctx.db.query("automationRules").withIndex("by_workspace_trigger", (q) => q.eq("workspaceId", workspaceId).eq("trigger", trigger)).take(50)

// Called from the places those things happen. Cheap when nobody has made a rule; the work itself runs on its own,
// so a broken rule can never stop someone finishing a task or leaving a meeting.
export async function fire(ctx: MutationCtx, workspaceId: Id<"workspaces">, trigger: RuleTrigger, vars: Vars) {
    const live = (await rulesFor(ctx, workspaceId, trigger)).filter((r) => r.enabled)
    if (live.length === 0) return
    await ctx.scheduler.runAfter(0, internal.rules.run, { ruleIds: live.map((r) => r._id), vars })
}

export const list = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const member = await signedInMember(ctx, args.workspaceId).catch(() => null)
        if (!member) return null
        const rows = await ctx.db.query("automationRules").withIndex("by_workspace_trigger", (q) => q.eq("workspaceId", args.workspaceId)).take(200)
        const rules = await Promise.all(rows.map(async (r) => {
            const channel = r.channelId ? await ctx.db.get(r.channelId) : null
            return { _id: r._id, name: r.name, trigger: r.trigger, action: r.action, text: r.text, enabled: r.enabled, channelId: channel?._id ?? null, channelName: channel?.name ?? null }
        }))
        const { limit } = await checkLimit(ctx, args.workspaceId, "rules", rows.length)
        return { admin: await isAdmin(ctx, member), rules, limit }
    },
})

export const save = mutation({
    args: {
        workspaceId: v.id("workspaces"), id: v.optional(v.id("automationRules")),
        name: v.string(), trigger: triggerV, action: actionV, channelId: v.optional(v.id("channels")), text: v.string(), enabled: v.boolean(),
    },
    handler: async (ctx, args) => {
        const member = await signedInMember(ctx, args.workspaceId)
        if (!member || !(await isAdmin(ctx, member))) throw new ConvexError("Only the owner and admins can change automations")
        const name = text(args.name, MAX_NAME, "Name", { required: true, collapse: true })
        const body = text(args.text, MAX_TEXT, args.action === "post" ? "Message" : "Task title", { required: true })
        if (args.action === "task" && body.length > 200) throw new ConvexError("Task title is too long (max 200 characters)")
        if (args.action === "post") {
            const channel = args.channelId ? await ctx.db.get(args.channelId) : null
            if (!channel || channel.workspaceId !== args.workspaceId || !(await canViewChannel(ctx, channel._id, member.userId))) throw new ConvexError("Pick a channel for the message")
        }
        const fields = { name, trigger: args.trigger, action: args.action, channelId: args.action === "post" ? args.channelId : undefined, text: body, enabled: args.enabled }

        // Two rules with the same name are almost always a double save or a ready-made rule added twice,
        // and both of them fire, so the channel gets the message twice. Refuse it and say which one it is.
        const existing = await ctx.db.query("automationRules").withIndex("by_workspace_trigger", (q) => q.eq("workspaceId", args.workspaceId)).take(500)
        const clash = existing.find((r) => r._id !== args.id && r.name.trim().toLowerCase() === name.toLowerCase())
        if (clash) throw new ConvexError(`You already have a rule called "${clash.name}". Edit that one, or give this a different name.`)

        if (args.id) {
            const row = await ctx.db.get(args.id)
            if (!row || row.workspaceId !== args.workspaceId) throw new ConvexError("Rule not found")
            await ctx.db.patch(args.id, fields)
            return args.id
        }
        const { allowed, limit, plan } = await checkLimit(ctx, args.workspaceId, "rules", existing.length)
        if (!allowed) throw new ConvexError(`LIMIT_REACHED:rules:${limit}:${plan}`)
        return await ctx.db.insert("automationRules", { workspaceId: args.workspaceId, createdBy: member._id, ...fields })
    },
})

export const setEnabled = mutation({
    args: { id: v.id("automationRules"), enabled: v.boolean() },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id)
        const member = row ? await signedInMember(ctx, row.workspaceId) : null
        if (!row || !member || !(await isAdmin(ctx, member))) throw new ConvexError("Only the owner and admins can change automations")
        await ctx.db.patch(args.id, { enabled: args.enabled })
        return null
    },
})

export const remove = mutation({
    args: { id: v.id("automationRules") },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id)
        const member = row ? await signedInMember(ctx, row.workspaceId) : null
        if (!row || !member || !(await isAdmin(ctx, member))) throw new ConvexError("Only the owner and admins can change automations")
        await ctx.db.delete(args.id)
        return null
    },
})

export const run = internalMutation({
    args: { ruleIds: v.array(v.id("automationRules")), vars: v.object({ task: v.optional(v.string()), person: v.optional(v.string()), meeting: v.optional(v.string()), member: v.optional(v.string()), personId: v.optional(v.string()), memberId: v.optional(v.string()) }) },
    handler: async (ctx, args) => {
        for (const id of args.ruleIds) {
            const rule = await ctx.db.get(id)
            if (!rule || !rule.enabled) continue
            if (!(await consume(ctx, `rules:${rule.workspaceId}`, RUNS_PER_DAY, 24 * 60 * 60_000))) return null
            // the rule acts as the admin who made it; if they have left, it quietly does nothing
            const author = await ctx.db.get(rule.createdBy)
            if (!author || author.workspaceId !== rule.workspaceId) continue
            const out = fill(rule.text, args.vars).trim()
            if (!out) continue
            if (rule.action === "post" && rule.channelId) {
                const channel = await ctx.db.get(rule.channelId)
                if (!channel || channel.workspaceId !== rule.workspaceId) continue
                const body = fillDelta(rule.text.slice(0, 2_000), args.vars)
                const messageId = await ctx.db.insert("messages", {
                    memberId: author._id, body, workspaceId: rule.workspaceId, channelId: rule.channelId,
                    integrationName: `Automation: ${rule.name}`.slice(0, 100), agent: true,
                })
                // A rule writes its message straight into the table, which skipped the step that turns an
                // @mention into a notification. So the welcome rule greeted someone by name and they
                // never heard about it.
                await notifyMentions(ctx, {
                    workspaceId: rule.workspaceId,
                    senderId: author._id,
                    messageId,
                    channelId: rule.channelId,
                    body,
                    alreadyNotified: new Set<string>(),
                })
            } else if (rule.action === "task") {
                await ctx.db.insert("tasks", {
                    workspaceId: rule.workspaceId, title: out.slice(0, 200), status: "todo", priority: "medium", createdBy: author._id, updatedAt: Date.now(),
                })
            }
        }
        return null
    },
})
