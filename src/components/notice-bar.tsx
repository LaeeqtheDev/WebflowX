import type { ReactNode } from "react"
import { AlertTriangle, ArrowUpRight, Megaphone, Wrench, X } from "lucide-react"

export type NoticeLevel = "incident" | "maintenance" | "update"

// One definition of what each kind looks and sounds like: the banner people see and the preview the sender
// sees are the same component, so what is written is what is shown.
export const NOTICE_KINDS = {
    incident: {
        label: "Something is broken", tag: "Incident", icon: AlertTriangle,
        hint: "Red. Use it while it is happening.",
        bar: "border-red-600/30 bg-red-600/[0.09] dark:bg-red-500/15", chip: "bg-red-600 text-white", mark: "text-red-700 dark:text-red-300",
        pick: "border-red-600/50 bg-red-600/[0.07]", dot: "bg-red-600",
    },
    maintenance: {
        label: "Planned maintenance", tag: "Maintenance", icon: Wrench,
        hint: "Amber. Warn people before it happens.",
        bar: "border-amber-600/35 bg-amber-500/[0.12] dark:bg-amber-500/15", chip: "bg-amber-600 text-white", mark: "text-amber-800 dark:text-amber-300",
        pick: "border-amber-600/50 bg-amber-500/[0.10]", dot: "bg-amber-600",
    },
    update: {
        label: "A change worth knowing", tag: "Update", icon: Megaphone,
        hint: "Orange. News, not an emergency.",
        bar: "border-brand/30 bg-brand/[0.09]", chip: "bg-brand text-white", mark: "text-brand",
        pick: "border-brand/50 bg-brand/[0.07]", dot: "bg-brand",
    },
} as const satisfies Record<NoticeLevel, unknown>

export const NoticeBar = ({ level, body, link, onDismiss, children }: {
    level: NoticeLevel
    body: string
    link?: string | null
    onDismiss?: () => void
    children?: ReactNode
}) => {
    const kind = NOTICE_KINDS[level] ?? NOTICE_KINDS.update
    const Icon = kind.icon
    return (
        // an incident interrupts a screen reader; the rest wait their turn
        <div role={level === "incident" ? "alert" : "status"} className={`flex items-start gap-3 border-b px-4 py-2.5 text-sm ${kind.bar}`}>
            <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${kind.mark}`} />
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${kind.chip}`}>{kind.tag}</span>
                <p className="min-w-0 font-medium leading-snug text-ink">{body || "Your message appears here."}</p>
                {link && (
                    <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-ink underline underline-offset-2 hover:text-brand">
                        Details <ArrowUpRight aria-hidden className="size-3.5" />
                    </a>
                )}
                {children}
            </div>
            {onDismiss && (
                <button type="button" aria-label="Hide this notice" className="-mr-1 shrink-0 rounded-md p-1 text-ink/65 hover:bg-ink/10 hover:text-ink" onClick={onDismiss}>
                    <X aria-hidden className="size-4" />
                </button>
            )}
        </div>
    )
}
