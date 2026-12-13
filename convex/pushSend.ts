"use node"
import { v } from "convex/values"
import { internalAction } from "./_generated/server"
import { internal } from "./_generated/api"
import webpush from "web-push"

// Sends one notification to every device the person has subscribed. Quietly does nothing when push isn't configured.
export const send = internalAction({
    args: { notificationId: v.id("notifications") },
    handler: async (ctx, args): Promise<void> => {
        const pub = process.env.VAPID_PUBLIC_KEY
        const priv = process.env.VAPID_PRIVATE_KEY
        if (!pub || !priv) return
        const p = await ctx.runMutation(internal.push.prepare, { notificationId: args.notificationId })
        if (!p) return

        webpush.setVapidDetails("mailto:support@northfoundry.co", pub, priv)
        const dead: string[] = []
        await Promise.all(
            p.subs.map(async (s) => {
                try {
                    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.authKey } }, p.payload, { TTL: 3600, urgency: "normal" })
                } catch (err) {
                    const code = (err as { statusCode?: number }).statusCode
                    if (code === 404 || code === 410) dead.push(s.endpoint)
                }
            })
        )
        if (dead.length) await ctx.runMutation(internal.push.removeEndpoints, { endpoints: dead })
    },
})

/**
 * One notice to everyone who has turned push on.
 *
 * Unlike a normal notification this is not about anything in a workspace, so it skips the usual
 * "are they looking at the app right now" check: an incident is worth interrupting for. Sent in
 * batches so a failing device cannot hold up the rest, and dead endpoints are forgotten as usual.
 */
export const broadcast = internalAction({
    args: { noticeId: v.id("platformNotices"), cursor: v.optional(v.string()) },
    handler: async (ctx, args): Promise<void> => {
        const pub = process.env.VAPID_PUBLIC_KEY
        const priv = process.env.VAPID_PRIVATE_KEY
        if (!pub || !priv) return
        webpush.setVapidDetails("mailto:support@northfoundry.co", pub, priv)

        let cursor: string | null = args.cursor ?? null
        for (let page = 0; page < 50; page++) {
            const batch: { payload: string; subs: { endpoint: string; p256dh: string; authKey: string }[]; cursor: string | null } =
                await ctx.runMutation(internal.push.noticeBatch, { noticeId: args.noticeId, cursor })
            if (!batch.subs.length && !batch.cursor) return
            const dead: string[] = []
            await Promise.all(batch.subs.map(async (s) => {
                try {
                    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.authKey } }, batch.payload)
                } catch (err) {
                    const code = (err as { statusCode?: number }).statusCode
                    if (code === 404 || code === 410) dead.push(s.endpoint)
                }
            }))
            if (dead.length) await ctx.runMutation(internal.push.removeEndpoints, { endpoints: dead })
            cursor = batch.cursor
            if (!cursor) return
        }
        // 50 pages is as much as one run should do. More people than that is not a reason to stop: carry on
        // from where this one left off, so the last subscriber hears about the outage too.
        if (cursor) await ctx.scheduler.runAfter(0, internal.pushSend.broadcast, { noticeId: args.noticeId, cursor })
    },
})
