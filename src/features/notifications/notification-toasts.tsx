"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useQuery } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"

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
    const notifications = useQuery(api.notifications.get, on ? { workspaceId } : "skip")
    const router = useRouter()

    const since = useRef<number | null>(null)
    const shown = useRef(new Set<string>())

    useEffect(() => {
        if (!on || !notifications) return
        // the first result after loading sets the line in the sand; nothing older than it is ever toasted
        if (since.current === null) {
            since.current = Date.now()
            for (const n of notifications) shown.current.add(n._id)
            return
        }
        for (const n of [...notifications].reverse()) {
            if (shown.current.has(n._id) || n._creationTime < since.current || n.read) continue
            shown.current.add(n._id)
            const who = n.sender?.user?.name ?? "Someone"
            const line = (LINE[n.type] ?? ((w: string) => `${w} sent you something`))(who)
            toast(line, {
                description: n.body ? n.body.slice(0, 120) : undefined,
                action: { label: "Open", onClick: () => router.push(`/dashboard/workspace/${workspaceId}/activity`) },
            })
        }
    }, [notifications, on, router, workspaceId])

    return null
}
