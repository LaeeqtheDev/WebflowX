"use client"

import { useState } from "react"
import { useQuery } from "convex/react"
import { api } from "../../../../../../convex/_generated/api"
import { NoticeBar } from "@/components/notice-bar"

const dismissedKey = (id: string) => `wfx-notice-${id}`
// Reading storage during render is fine here and an effect is not: the answer is needed before the
// first paint, or the banner flashes up for a notice this person already closed.
const wasDismissed = (id: string) => {
    try { return localStorage.getItem(dismissedKey(id)) === "1" } catch { return false }
}

// A notice from us, in every workspace: an incident, planned maintenance, or a change worth knowing.
// Each person can close it, and closing it is remembered on that device only.
export const NoticeBanner = () => {
    const notice = useQuery(api.notices.current, {})
    const [hidden, setHidden] = useState<string | null>(null)

    if (!notice) return null
    if (hidden === notice.id || wasDismissed(notice.id)) return null

    return (
        <NoticeBar
            level={notice.level}
            body={notice.body}
            link={notice.link}
            onDismiss={() => {
                setHidden(notice.id)
                try { localStorage.setItem(dismissedKey(notice.id), "1") } catch { /* a closed notice is not worth an error */ }
            }}
        />
    )
}
