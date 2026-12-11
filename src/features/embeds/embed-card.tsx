"use client"

import { useMutation, useQuery } from "convex/react"
import { Check, Megaphone } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"

const PollCard = ({ id }: { id: string }) => {
    const poll = useQuery(api.embeds.getPoll, { id: id as Id<"polls"> })
    const vote = useMutation(api.embeds.vote)
    const close = useMutation(api.embeds.closePoll)
    if (!poll) return null
    const total = poll.counts.reduce((a, b) => a + b, 0)
    const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast.error(friendlyError(e, "Couldn't do that")))
    return (
        <div className="mt-2 w-full max-w-md rounded-xl border border-plum/12 bg-surface p-3">
            <p className="text-sm font-semibold text-ink">{poll.question}</p>
            <p className="mt-0.5 text-[11px] text-ink/60">{poll.closed ? "Closed" : poll.multi ? "Choose as many as you like" : "Choose one"} · {poll.voters} {poll.voters === 1 ? "person" : "people"} voted</p>
            <ul className="mt-2 flex flex-col gap-1.5">
                {poll.options.map((o, i) => {
                    const picked = poll.mine.includes(i)
                    const pct = total ? Math.round((poll.counts[i] / total) * 100) : 0
                    return (
                        <li key={i}>
                            <button type="button" disabled={poll.closed || poll.guest} aria-pressed={picked} onClick={() => void run(() => vote({ pollId: id as Id<"polls">, option: i }))}
                                className={cn("relative flex min-h-10 w-full items-center justify-between gap-3 overflow-hidden rounded-lg border px-3 py-1.5 text-left text-sm disabled:cursor-default", picked ? "border-brand bg-brand/5" : "border-plum/15 hover:border-brand/40")}>
                                <span aria-hidden className="absolute inset-y-0 left-0 bg-brand/10" style={{ width: `${pct}%` }} />
                                <span className="relative flex min-w-0 items-center gap-2 text-ink">{picked && <Check aria-hidden className="size-4 shrink-0 text-brand" />}<span className="truncate">{o}</span></span>
                                <span className="relative shrink-0 text-xs font-medium text-ink/70">{poll.counts[i]} · {pct}%</span>
                            </button>
                        </li>
                    )
                })}
            </ul>
            {poll.canClose && <Button type="button" variant="ghost" size="sm" className="mt-2 h-8 px-2 text-xs" onClick={() => void run(() => close({ pollId: id as Id<"polls"> }))}>Close poll</Button>}
        </div>
    )
}

const AnnouncementCard = ({ id }: { id: string }) => {
    const ann = useQuery(api.embeds.getAnnouncement, { id: id as Id<"announcements"> })
    const markRead = useMutation(api.embeds.markRead)
    if (!ann) return null
    return (
        <div className="mt-2 w-full max-w-md rounded-xl border border-brand/30 bg-brand/5 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-orange-ink"><Megaphone aria-hidden className="size-3.5" />Announcement</p>
            {ann.tracking ? (
                <div className="mt-1.5 text-xs text-ink/75">
                    <p><span className="font-semibold text-ink">{ann.tracking.read} of {ann.tracking.total}</span> have read this</p>
                    {ann.tracking.waiting.length > 0 && <p className="mt-0.5 text-ink/65">Waiting: {ann.tracking.waiting.slice(0, 8).join(", ")}{ann.tracking.waiting.length > 8 ? ` and ${ann.tracking.waiting.length - 8} more` : ""}</p>}
                </div>
            ) : null}
            {!ann.isAuthor && (ann.read
                ? <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700"><Check aria-hidden className="size-4" />You marked this as read</p>
                : <Button type="button" size="sm" className="mt-2 h-9 bg-brand text-white hover:bg-brand-hover" onClick={() => markRead({ id: id as Id<"announcements"> }).catch((e) => toast.error(friendlyError(e, "Couldn't save that")))}>Mark as read</Button>)}
        </div>
    )
}

export const EmbedCard = ({ embed }: { embed?: { kind: "poll" | "announcement"; id: string } }) => {
    if (!embed) return null
    return embed.kind === "poll" ? <PollCard id={embed.id} /> : <AnnouncementCard id={embed.id} />
}
