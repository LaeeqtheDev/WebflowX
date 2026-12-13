"use client"

import { useState } from "react"
import { useQuery } from "convex/react"
import { AlertTriangle, Wrench, Megaphone, X } from "lucide-react"
import { api } from "../../../../../../convex/_generated/api"

const LOOK = {
    incident: { icon: AlertTriangle, box: "border-red-500/30 bg-red-500/10", mark: "text-red-700 dark:text-red-400" },
    maintenance: { icon: Wrench, box: "border-amber-500/30 bg-amber-500/10", mark: "text-amber-700 dark:text-amber-400" },
    update: { icon: Megaphone, box: "border-brand/25 bg-brand/10", mark: "text-brand" },
} as const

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
    const look = LOOK[notice.level] ?? LOOK.update
    const Icon = look.icon

    return (
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm ${look.box}`}>
            <Icon aria-hidden className={`size-4 shrink-0 ${look.mark}`} />
            <p className="min-w-0 text-ink/85">{notice.body}</p>
            {notice.link && (
                <a href={notice.link} target="_blank" rel="noopener noreferrer" className="shrink-0 font-semibold text-ink underline-offset-2 hover:underline">
                    More
                </a>
            )}
            <button
                type="button"
                aria-label="Hide this notice"
                className="ml-auto shrink-0 rounded-md p-1 text-ink/60 hover:bg-ink/5 hover:text-ink"
                onClick={() => {
                    setHidden(notice.id)
                    try { localStorage.setItem(dismissedKey(notice.id), "1") } catch { /* a closed notice is not worth an error */ }
                }}
            >
                <X aria-hidden className="size-4" />
            </button>
        </div>
    )
}
