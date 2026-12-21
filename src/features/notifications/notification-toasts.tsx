"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useQuery } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { plainTextOf } from "@/lib/delta-text"
import { playNotificationSound } from "@/lib/notification-sound"

// What each kind of notification says in the corner. Short: the toast is a nudge, the Activity page is the record.
const LINE: Record<string, (who: string) => string> = {
    thread_reply: (who) => `${who} replied in a thread`,
    reaction: (who) => `${who} reacted to your message`,
    task_assigned: (who) => `${who} gave you a task`,
    task_comment: (who) => `${who} commented on a task`,
    note_added: (who) => `${who} added a note`,
    dm_received: (who) => `${who} sent you a message`,
    mention: (who) => `${who} mentioned you`,
    task_due: () => "A task is due",
    meeting_invite: (who) => `${who} invited you to a meeting`,
    voice_call: (who) => `${who} started a voice call`,
    doc_comment: (who) => `${who} commented on a document`,
    doc_mention: (who) => `${who} mentioned you in a document`,
    agent_nudge: () => "A reminder from your agents",
}

/**
 * A toast for anything that arrives while the app is open. Only for notifications created after this
 * screen loaded, so opening the app never fires a burst of toasts for things already read.
 */
export const NotificationToasts = () => {
    const workspaceId = useWorkspaceId()
    const me = useQuery(api.users.current)
    const on = me ? me.toastNotifications !== false : false
    const sound = me ? me.notificationSound !== false : false
    const notifications = useQuery(api.notifications.get, on ? { workspaceId } : "skip")
    const router = useRouter()

    // Everything in the first result is treated as already seen. After that, anything new gets a toast.
    // Deliberately no timestamps: server time and the browser clock disagree, and a browser running
    // ahead would silently swallow the next few toasts.
    const seeded = useRef(false)
    const shown = useRef(new Set<string>())

    useEffect(() => {
        if (!on || !notifications) return
        if (!seeded.current) {
            seeded.current = true
            for (const n of notifications) shown.current.add(n._id)
            return
        }
        // Looking at another tab or another window: the toast has to survive until they come back,
        // and a sound is the only part of this they will actually notice.
        const away = typeof document !== "undefined" && (document.visibilityState === "hidden" || !document.hasFocus())
        let chimed = false

        for (const n of [...notifications].reverse()) {
            if (shown.current.has(n._id) || n.read) continue
            shown.current.add(n._id)
            const who = n.sender?.user?.name ?? "Someone"
            const line = (LINE[n.type] ?? ((w: string) => `${w} sent you something`))(who)
            const open = (n.type === "dm_received" || n.type === "voice_call") && n.sender?._id
                ? `/dashboard/workspace/${workspaceId}/member/${n.sender._id}`
                : `/dashboard/workspace/${workspaceId}/activity`
            toast(line, {
                description: n.body ? plainTextOf(n.body).slice(0, 120) || undefined : undefined,
                // away: stay up until they come back and dismiss it, rather than disappearing unseen
                duration: away ? 60_000 : undefined,
                action: { label: "Open", onClick: () => router.push(open) },
            })
            // one chime however many arrived at once
            if (away && sound && !chimed) {
                chimed = true
                playNotificationSound()
            }
        }
    }, [notifications, on, sound, router, workspaceId])

    return null
}
