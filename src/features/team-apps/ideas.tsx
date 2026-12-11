"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { ChevronUp, Loader, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"

const STATUS = { open: "Open", planned: "Planned", done: "Done", declined: "Not now" } as const
const TONE = { open: "bg-cream-deep2 text-ink/75", planned: "bg-brand/12 text-orange-ink", done: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", declined: "bg-ink/10 text-ink/60" } as const
const field = "h-10 rounded-lg border border-plum/15 bg-surface px-3 text-sm text-ink"

export const IdeaBoard = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
  const data = useQuery(api.teamApps.ideasList, { workspaceId })
  const add = useMutation(api.teamApps.ideasAdd)
  const vote = useMutation(api.teamApps.ideasVote)
  const setStatus = useMutation(api.teamApps.ideasSetStatus)
  const remove = useMutation(api.teamApps.ideasRemove)
  const [title, setTitle] = useState("")
  const [details, setDetails] = useState("")
  const [busy, setBusy] = useState(false)
  const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast.error(friendlyError(e, "Couldn't do that")))

  if (data === undefined) return <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />
  if (data === null) return <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">This app isn&apos;t added yet. An admin can add it from Apps.</p>
  return (
    <div className="flex flex-col gap-5">
      <form className="flex flex-col gap-2 rounded-2xl border border-plum/12 bg-surface p-4" onSubmit={(e) => { e.preventDefault(); setBusy(true); add({ workspaceId, title, details: details || undefined }).then(() => { setTitle(""); setDetails("") }).catch((er) => toast.error(friendlyError(er, "Couldn't add that"))).finally(() => setBusy(false)) }}>
        <label className="text-sm font-semibold text-ink" htmlFor="idea-title">Got an idea?</label>
        <input id="idea-title" className={field} value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} placeholder="Let's try a Friday demo hour" />
        {title && <textarea aria-label="More detail (optional)" className="min-h-20 rounded-lg border border-plum/15 bg-surface px-3 py-2 text-sm text-ink" value={details} maxLength={600} onChange={(e) => setDetails(e.target.value)} placeholder="More detail (optional)" />}
        <Button type="submit" disabled={busy || !title.trim()} className="h-10 self-start bg-brand text-white hover:bg-brand-hover">{busy && <Loader className="mr-2 size-4 animate-spin" />}Post idea</Button>
      </form>
      {data.ideas.length === 0 ? <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">No ideas yet. Be the first.</p> : (
        <ul className="flex flex-col gap-2">
          {data.ideas.map((i) => (
            <li key={i._id} className="flex gap-3 rounded-2xl border border-plum/12 bg-surface p-3.5">
              <button type="button" aria-pressed={i.voted} aria-label={`${i.voted ? "Remove your vote from" : "Vote for"} ${i.title}`} onClick={() => run(() => vote({ id: i._id }))}
                className={cn("flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl border text-sm font-semibold", i.voted ? "border-brand bg-brand/10 text-brand" : "border-plum/15 text-ink/70 hover:bg-cream-deep2")}>
                <ChevronUp aria-hidden className="size-4" />{i.votes}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{i.title}</p>
                {i.details && <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink/70">{i.details}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink/60">
                  <span>by {i.author}</span>
                  {data.canManage ? (
                    <select aria-label={`Status of ${i.title}`} value={i.status} onChange={(e) => run(() => setStatus({ id: i._id, status: e.target.value as keyof typeof STATUS }))} className="h-8 rounded-lg border border-plum/15 bg-surface px-2 text-xs text-ink">
                      {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  ) : <span className={cn("rounded-full px-2 py-0.5 font-medium", TONE[i.status])}>{STATUS[i.status]}</span>}
                  {(i.mine || data.canManage) && <button type="button" aria-label={`Delete ${i.title}`} onClick={() => run(() => remove({ id: i._id }))} className="ml-auto flex size-8 items-center justify-center rounded-lg text-ink/60 hover:bg-cream-deep2"><Trash2 className="size-4" /></button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
