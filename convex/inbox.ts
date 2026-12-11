// Email to task: each workspace can have an address (made up of a long random word). Mail sent to it becomes a task or a
// channel post. Mail arrives through Resend's inbound email: Resend calls /hooks/email (verified with its signing secret),
// and we fetch the message body with the account's API key. Switched on by two settings on the Convex deployment:
// INBOUND_EMAIL_DOMAIN (where addresses live) and RESEND_WEBHOOK_SECRET. Until they are set the screen says so.
import { v, ConvexError } from "convex/values"
import { internalAction, internalMutation, mutation, query } from "./_generated/server"
import { internal } from "./_generated/api"
import { Id } from "./_generated/dataModel"
import { requireActor, hasPermission, canAccessChannel } from "./permissions"
import { PLANS, getPlan } from "./limits"
import { consume } from "./rateLimit"
import { plainToDelta } from "./integrations"
import { fire } from "./rules"
import { MAX } from "./validate"

const PER_DAY = 100

const newToken = () => {
    const b = new Uint8Array(12)
    crypto.getRandomValues(b)
    return Array.from(b, (x) => x.toString(36).padStart(2, "0")).join("").slice(0, 20)
}
export const domain = () => (process.env.INBOUND_EMAIL_DOMAIN ?? "").trim().toLowerCase()
const addressOf = (token: string) => (domain() ? `${token}@${domain()}` : null)

// What the sender wrote, without long quoted replies and signatures; plain text only.
export const cleanBody = (raw: string) => {
    const lines = raw.replace(/\r/g, "").split("\n")
    const out: string[] = []
    for (const l of lines) {
        if (/^On .+ wrote:$/.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l.trim()) || l.trimEnd() === "--") break
        if (l.startsWith(">")) continue
        out.push(l)
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}

const senderAllowed = (list: string[] | undefined, from: string) => {
    if (!list || list.length === 0) return true
    const f = from.toLowerCase()
    return list.some((a) => (a.startsWith("@") ? f.endsWith(a) : f === a))
}

export const list = query({
    args: { workspaceId: v.id("workspaces") },
    handler: async (ctx, args) => {
        const a = await requireActor(ctx, args.workspaceId).catch(() => null)
        if (!a || !hasPermission(a.workspace, a.member, "editWorkspace")) return null
        const rows = await ctx.db.query("emailInboxes").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(20)
        const inboxes = await Promise.all(rows.map(async (r) => ({
            _id: r._id, name: r.name, mode: r.mode, enabled: r.enabled, allowedSenders: r.allowedSenders ?? [], address: addressOf(r.token),
            channelName: r.channelId ? (await ctx.db.get(r.channelId))?.name ?? null : null, lastReceivedAt: r.lastReceivedAt ?? null,
        })))
        return { ready: !!domain(), allowed: PLANS[getPlan(a.workspace.plan)].incomingHooks !== 0, limit: PLANS[getPlan(a.workspace.plan)].incomingHooks, inboxes }
    },
})

export const create = mutation({
    args: { workspaceId: v.id("workspaces"), name: v.string(), mode: v.union(v.literal("task"), v.literal("channel")), channelId: v.optional(v.id("channels")), allowedSenders: v.optional(v.array(v.string())) },
    handler: async (ctx, args) => {
        const { member, workspace } = await requireActor(ctx, args.workspaceId)
        if (!hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only admins can set up email inboxes")
        const plan = getPlan(workspace.plan)
        const limit = PLANS[plan].incomingHooks
        const have = await ctx.db.query("emailInboxes").withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId)).take(50)
        if (limit === 0 || (limit !== -1 && have.length >= limit)) throw new ConvexError(`LIMIT_REACHED:incomingHooks:${limit}:${plan}`)
        const name = args.name.trim().replace(/\s+/g, " ").slice(0, 60)
        if (!name) throw new ConvexError("Give the inbox a name")
        if (args.mode === "channel") {
            const ch = args.channelId ? await ctx.db.get(args.channelId) : null
            if (!ch || ch.workspaceId !== args.workspaceId || !canAccessChannel(workspace, member, ch)) throw new ConvexError("Pick a channel")
        }
        const allowed = (args.allowedSenders ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 20)
        if (allowed.some((s) => !/^@?[^\s@]+(\.[^\s@]+)+$|^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))) throw new ConvexError("Senders must be email addresses like ava@example.com, or a whole domain like @example.com")
        return await ctx.db.insert("emailInboxes", { workspaceId: args.workspaceId, name, mode: args.mode, channelId: args.mode === "channel" ? args.channelId : undefined, token: newToken(), enabled: true, createdBy: member._id, allowedSenders: allowed.length ? allowed : undefined })
    },
})

export const setEnabled = mutation({
    args: { id: v.id("emailInboxes"), enabled: v.boolean() },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id)
        if (!row) throw new ConvexError("Not found")
        const { member, workspace } = await requireActor(ctx, row.workspaceId)
        if (!hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only admins can change email inboxes")
        await ctx.db.patch(row._id, { enabled: args.enabled })
        return null
    },
})

export const remove = mutation({
    args: { id: v.id("emailInboxes") },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id)
        if (!row) return null
        const { member, workspace } = await requireActor(ctx, row.workspaceId)
        if (!hasPermission(workspace, member, "editWorkspace")) throw new ConvexError("Only admins can change email inboxes")
        await ctx.db.delete(row._id)
        return null
    },
})

// Which inbox does this message belong to? Only returns something for an enabled inbox whose sender is allowed.
export const route = internalMutation({
    args: { addresses: v.array(v.string()), from: v.string() },
    handler: async (ctx, args) => {
        for (const raw of args.addresses) {
            const at = raw.toLowerCase().trim().replace(/^.*<|>$/g, "")
            const [local, host] = at.split("@")
            if (!local || (domain() && host !== domain())) continue
            const box = await ctx.db.query("emailInboxes").withIndex("by_token", (q) => q.eq("token", local)).unique()
            if (!box || !box.enabled) continue
            if (!senderAllowed(box.allowedSenders, args.from)) return { status: "sender" as const }
            if (!(await consume(ctx, `inbox:${box._id}`, PER_DAY, 24 * 60 * 60_000))) return { status: "limit" as const }
            return { status: "ok" as const, id: box._id }
        }
        return { status: "none" as const }
    },
})

export const deliver = internalMutation({
    args: { id: v.id("emailInboxes"), from: v.string(), subject: v.string(), body: v.string() },
    handler: async (ctx, args) => {
        const box = await ctx.db.get(args.id)
        if (!box || !box.enabled) return null
        const author = await ctx.db.get(box.createdBy)
        if (!author || author.workspaceId !== box.workspaceId) return null
        const subject = args.subject.trim().replace(/\s+/g, " ").slice(0, MAX.taskTitle) || "(no subject)"
        const body = cleanBody(args.body).slice(0, 4_000)
        if (box.mode === "task") {
            await ctx.db.insert("tasks", {
                workspaceId: box.workspaceId, title: subject, description: `From: ${args.from}${body ? `\n\n${body}` : ""}`.slice(0, MAX.taskDescription),
                status: "todo", priority: "medium", createdBy: author._id, updatedAt: Date.now(),
            })
            await fire(ctx, box.workspaceId, "task.created", { task: subject, person: args.from })
        } else if (box.channelId) {
            const ch = await ctx.db.get(box.channelId)
            if (!ch || ch.workspaceId !== box.workspaceId) return null
            await ctx.db.insert("messages", {
                memberId: author._id, workspaceId: box.workspaceId, channelId: box.channelId, integrationName: `Email: ${box.name}`.slice(0, 100),
                body: plainToDelta(`${subject}\nFrom: ${args.from}${body ? `\n\n${body}` : ""}`.slice(0, 4_000)),
            })
        }
        await ctx.db.patch(box._id, { lastReceivedAt: Date.now() })
        return null
    },
})

// Called by the webhook once the signature checks out: look the message up, then deliver it.
export const handle = internalAction({
    args: { emailId: v.string(), to: v.array(v.string()), from: v.string(), subject: v.string() },
    handler: async (ctx, args): Promise<string> => {
        const target: { status: "ok" | "sender" | "limit" | "none"; id?: Id<"emailInboxes"> } = await ctx.runMutation(internal.inbox.route, { addresses: args.to, from: args.from })
        if (target.status !== "ok" || !target.id) return target.status
        let text = ""
        const key = process.env.AUTH_RESEND_KEY
        if (key) {
            try {
                const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(args.emailId)}`, { headers: { Authorization: `Bearer ${key}` } })
                if (r.ok) {
                    const j = (await r.json()) as { text?: string | null; html?: string | null }
                    text = j.text ?? (j.html ?? "").replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, "").replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
                }
            } catch { /* the task is still made from the subject */ }
        }
        await ctx.runMutation(internal.inbox.deliver, { id: target.id, from: args.from, subject: args.subject, body: text })
        return "ok"
    },
})

// Svix-style signature check used by Resend webhooks (signed text: id.timestamp.body, key: the secret after "whsec_").
export const verifySignature = async (secret: string, id: string, timestamp: string, body: string, header: string, now = Date.now()) => {
    const ts = Number(timestamp)
    if (!id || !Number.isFinite(ts) || Math.abs(now / 1000 - ts) > 300) return false
    const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret
    let keyBytes: ArrayBuffer
    try { keyBytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)).buffer as ArrayBuffer } catch { return false }
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)))
    const expected = btoa(String.fromCharCode(...sig))
    return header.split(" ").some((part) => {
        const [ver, value] = part.split(",")
        if (ver !== "v1" || !value || value.length !== expected.length) return false
        let diff = 0
        for (let i = 0; i < expected.length; i++) diff |= value.charCodeAt(i) ^ expected.charCodeAt(i)
        return diff === 0
    })
}
