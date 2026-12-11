"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { ChevronUp, Lightbulb, Loader, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"
import { AppHero, Avatar, Empty, NotAdded, Panel } from "./ui"

const STATUS = { open: "Open", planned: "Planned", done: "Done", declined: "Not now" } as const
type Status = keyof typeof STATUS
const TONE: Record<Status, string> = {
  open: "bg-cream-deep2 text-ink/80",
  planned: "bg-brand/12 text-orange-ink",
  done: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  declined: "bg-ink/10 text-ink/70",
}
const FILTERS: { key: "all" | Status; label: string }[] = [
  { key: "all", label: "All" }, { key: "open", label: "Open" }, { key: "planned", label: "Planned" }, { key: "done", label: "Done" },
]
const field = "h-11 w-full rounded-xl border border-plum/15 bg-surface px-3.5 text-sm text-ink placeholder:text-ink/60 focus:border-brand focus:outline-none"

type IdeasData = NonNullable<FunctionReturnType<typeof api.teamApps.ideasList>>
type Handlers = {
  add: (a: { title: string; details?: string }) => Promise<unknown>
  vote: (a: { id: string }) => Promise<unknown>
  setStatus: (a: { id: string; status: Status }) => Promise<unknown>
  remove: (a: { id: string }) => Promise<unknown>
}

export const IdeaBoard = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
  const data = useQuery(api.teamApps.ideasList, { workspaceId })
  const add = useMutation(api.teamApps.ideasAdd)
  const vote = useMutation(api.teamApps.ideasVote)
  const setStatus = useMutation(api.teamApps.ideasSetStatus)
  const remove = useMutation(api.teamApps.ideasRemove)
  if (data === undefined) return <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />
  if (data === null) return <NotAdded />
  return <IdeasView data={data} handlers={{
    add: (a) => add({ workspaceId, ...a }),
    vote: (a) => vote({ id: a.id as Id<"ideas"> }),
    setStatus: (a) => setStatus({ id: a.id as Id<"ideas">, status: a.status }),
    remove: (a) => remove({ id: a.id as Id<"ideas"> }),
  }} />
}

export const IdeasView = ({ data, handlers }: { data: IdeasData; handlers: Handlers }) => {
  const { add, vote, setStatus, remove } = handlers
  const [title, setTitle] = useState("")
  const [details, setDetails] = useState("")
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<"all" | Status>("all")
  const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast.error(friendlyError(e, "Couldn't do that")))

  const ideas = data.ideas
  const shown = useMemo(() => {
    const list = filter === "all" ? ideas : ideas.filter((i) => i.status === filter)
    // live ideas first (most votes on top), then the ones already settled
    const rank: Record<Status, number> = { open: 0, planned: 0, done: 1, declined: 1 }
    return [...list].sort((a, b) => rank[a.status] - rank[b.status] || b.votes - a.votes)
  }, [ideas, filter])

  const open = ideas.filter((i) => i.status === "open").length
  const planned = ideas.filter((i) => i.status === "planned").length
  return (
    <div className="flex flex-col gap-5">
      <AppHero
        icon={<Lightbulb className="size-6" />}
        title="What should we do next?"
        line="Anyone can post an idea. The team votes, and the ones with the most votes rise to the top."
        stats={[{ label: "Ideas", value: String(ideas.length) }, { label: "Open", value: String(open) }, { label: "Planned", value: String(planned) }]}
      >
        <form
          className="flex flex-col gap-2.5 rounded-2xl bg-surface/85 p-3.5 shadow-[0_1px_0_rgba(56,29,42,.05)]"
          onSubmit={(e) => { e.preventDefault(); setBusy(true); add({ title, details: details || undefined }).then(() => { setTitle(""); setDetails("") }).catch((er) => toast.error(friendlyError(er, "Couldn't add that"))).finally(() => setBusy(false)) }}
        >
          <label className="sr-only" htmlFor="idea-title">Your idea</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="idea-title" className={field} value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} placeholder="Let's try a Friday demo hour" />
            <Button type="submit" disabled={busy || !title.trim()} className="h-11 shrink-0 bg-brand px-5 text-white hover:bg-brand-hover">
              {busy ? <Loader aria-hidden className="mr-2 size-4 animate-spin" /> : <Plus aria-hidden className="mr-1.5 size-4" />}Post idea
            </Button>
          </div>
          {title && <textarea aria-label="More detail (optional)" className="min-h-20 rounded-xl border border-plum/15 bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink/60 focus:border-brand focus:outline-none" value={details} maxLength={600} onChange={(e) => setDetails(e.target.value)} placeholder="More detail (optional)" />}
        </form>
      </AppHero>

      {ideas.length > 0 && (
        <div role="tablist" aria-label="Filter ideas" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const n = f.key === "all" ? ideas.length : ideas.filter((i) => i.status === f.key).length
            return (
              <button key={f.key} role="tab" aria-selected={filter === f.key} type="button" onClick={() => setFilter(f.key)}
                className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition", filter === f.key ? "bg-ink text-cream-soft" : "bg-surface text-ink/75 hover:bg-cream-deep2")}>
                {f.label} <span className="tabular-nums opacity-70">{n}</span>
              </button>
            )
          })}
        </div>
      )}

      {shown.length === 0 ? (
        <Empty icon={<Lightbulb className="size-5" />} title={ideas.length === 0 ? "No ideas yet" : "Nothing here"} line={ideas.length === 0 ? "Post the first one above. Even a small one counts." : "Try another filter."} />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((i, rank) => (
            <li key={i._id} className="group flex gap-3.5 rounded-2xl border border-plum/12 bg-surface p-4 transition hover:border-brand/30">
              <button type="button" aria-pressed={i.voted} aria-label={`${i.voted ? "Remove your vote from" : "Vote for"} ${i.title}`} onClick={() => run(() => vote({ id: i._id }))}
                className={cn("flex h-16 w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border font-semibold transition", i.voted ? "border-brand bg-brand/10 text-brand" : "border-plum/15 text-ink/75 hover:border-brand/40 hover:bg-cream-deep2")}>
                <ChevronUp aria-hidden className="size-4" /><span className="text-base tabular-nums">{i.votes}</span>
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start gap-2">
                  {filter === "all" && rank === 0 && i.votes > 0 && (i.status === "open" || i.status === "planned") && <span className="rounded-full bg-brand/12 px-2 py-0.5 text-[11px] font-semibold text-orange-ink">Top idea</span>}
                  <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">{i.title}</p>
                  {(i.mine || data.canManage) && <button type="button" aria-label={`Delete ${i.title}`} onClick={() => run(() => remove({ id: i._id }))} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink/60 opacity-0 transition hover:bg-cream-deep2 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"><Trash2 className="size-4" /></button>}
                </div>
                {i.details && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink/75">{i.details}</p>}
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-ink/70">
                  <Avatar name={i.author} className="size-6 text-[10px]" />
                  <span className="truncate">{i.author}</span>
                  <span aria-hidden className="text-ink/40">·</span>
                  {data.canManage ? (
                    <select aria-label={`Status of ${i.title}`} value={i.status} onChange={(e) => run(() => setStatus({ id: i._id, status: e.target.value as Status }))} className="h-8 rounded-lg border border-plum/15 bg-surface px-2 text-xs font-medium text-ink">
                      {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  ) : <span className={cn("rounded-full px-2 py-0.5 font-medium", TONE[i.status])}>{STATUS[i.status]}</span>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Panel className="bg-cream-deep2/40"><p className="text-xs leading-relaxed text-ink/70">Votes are public to the workspace. Only the owner and admins can change an idea&apos;s status.</p></Panel>
    </div>
  )
}
