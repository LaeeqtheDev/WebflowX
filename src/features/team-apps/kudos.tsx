"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { Loader, Send, Smile, Trash2, Trophy } from "lucide-react"
import { toast } from "sonner"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"
import { AppHero, Avatar, Empty, NotAdded, Panel } from "./ui"

const BADGES = [
  { b: "🙌", why: "Thanks" }, { b: "🚀", why: "Shipped it" }, { b: "💡", why: "Great idea" }, { b: "❤️", why: "Kind" }, { b: "⭐", why: "Above and beyond" },
]
const field = "h-11 w-full rounded-xl border border-plum/15 bg-surface px-3.5 text-sm text-ink placeholder:text-ink/60 focus:border-brand focus:outline-none"
const MEDAL = ["bg-amber-400/20 text-amber-700 dark:text-amber-300", "bg-ink/10 text-ink/75", "bg-orange-900/15 text-orange-ink"]
const countThisWeek = (feed: { when: number }[]) => feed.filter((k) => Date.now() - k.when < 7 * 24 * 60 * 60_000).length
const ago = (t: number) => {
  const m = Math.max(1, Math.round((Date.now() - t) / 60_000))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

type KudosData = NonNullable<FunctionReturnType<typeof api.teamApps.kudosList>>

export const KudosWall = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
  const data = useQuery(api.teamApps.kudosList, { workspaceId })
  const give = useMutation(api.teamApps.kudosGive)
  const remove = useMutation(api.teamApps.kudosRemove)
  if (data === undefined) return <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />
  if (data === null) return <NotAdded />
  return <KudosView data={data}
    onGive={(a) => give({ workspaceId, toId: a.toId as Id<"members">, message: a.message, badge: a.badge })}
    onRemove={(id) => remove({ id: id as Id<"kudos"> })} />
}

export const KudosView = ({ data, onGive, onRemove }: { data: KudosData; onGive: (a: { toId: string; message: string; badge: string }) => Promise<unknown>; onRemove: (id: string) => Promise<unknown> }) => {
  const [to, setTo] = useState("")
  const [message, setMessage] = useState("")
  const [badge, setBadge] = useState(BADGES[0].b)
  const [busy, setBusy] = useState(false)

  return (
    <div className="flex flex-col gap-5">
      <AppHero
        icon={<Smile className="size-6" />}
        title="Say thanks out loud"
        line="Good work goes unnoticed in a busy week. Send a teammate a thank-you, and everyone sees it."
        stats={[{ label: "This week", value: String(countThisWeek(data.feed)) }, { label: "All time", value: String(data.feed.length) }]}
      >
        <form
          className="flex flex-col gap-2.5 rounded-2xl bg-surface/85 p-3.5 shadow-[0_1px_0_rgba(56,29,42,.05)]"
          onSubmit={(e) => { e.preventDefault(); setBusy(true); onGive({ toId: to, message, badge }).then(() => { setMessage(""); toast.success("Kudos sent") }).catch((er) => toast.error(friendlyError(er, "Couldn't send that"))).finally(() => setBusy(false)) }}
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="sm:w-56">
              <label className="sr-only" htmlFor="kudos-to">Who</label>
              <select id="kudos-to" className={field} required value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Pick a teammate</option>
                {data.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <input aria-label="What for" className={field} required value={message} maxLength={200} onChange={(e) => setMessage(e.target.value)} placeholder="Thanks for fixing the dispatch board so fast" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="sr-only" id="badge-label">Badge</span>
            <div role="radiogroup" aria-labelledby="badge-label" className="flex flex-wrap gap-1.5">
              {BADGES.map((x) => (
                <button key={x.b} type="button" role="radio" aria-checked={badge === x.b} aria-label={x.why} title={x.why} onClick={() => setBadge(x.b)}
                  className={cn("flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-lg transition", badge === x.b ? "border-brand bg-brand/10" : "border-plum/15 hover:bg-cream-deep2")}>
                  <span aria-hidden>{x.b}</span>
                  <span className={cn("text-[11px] font-medium", badge === x.b ? "text-orange-ink" : "text-ink/70")}>{x.why}</span>
                </button>
              ))}
            </div>
            <Button type="submit" disabled={busy || !to || !message.trim()} className="ml-auto h-11 bg-brand px-5 text-white hover:bg-brand-hover">
              {busy ? <Loader aria-hidden className="mr-2 size-4 animate-spin" /> : <Send aria-hidden className="mr-1.5 size-4" />}Send
            </Button>
          </div>
        </form>
      </AppHero>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {data.feed.length === 0 ? (
            <Empty icon={<Smile className="size-5" />} title="No kudos yet" line="Be the first to thank someone. It takes ten seconds and it lands as a notification." />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {data.feed.map((k) => (
                <li key={k._id} className="group flex items-start gap-3.5 rounded-2xl border border-plum/12 bg-surface p-4">
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-2xl">{k.badge}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="flex flex-wrap items-center gap-1.5 text-ink">
                      <Avatar name={k.from} className="size-6 text-[10px]" />
                      <strong className="font-semibold">{k.from}</strong>
                      <span className="text-ink/70">thanked</span>
                      <Avatar name={k.to} className="size-6 text-[10px]" />
                      <strong className="font-semibold">{k.to}</strong>
                    </p>
                    <p className="mt-1.5 leading-relaxed text-ink/80">&ldquo;{k.message}&rdquo;</p>
                    <p className="mt-1.5 text-xs text-ink/65">{ago(k.when)}</p>
                  </div>
                  {(k.mine || data.canManage) && <button type="button" aria-label="Delete this kudos" onClick={() => onRemove(k._id).catch((er) => toast.error(friendlyError(er, "Couldn't delete")))} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink/60 opacity-0 transition hover:bg-cream-deep2 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"><Trash2 className="size-4" /></button>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Panel className="h-fit" title="Most thanked, last 30 days" aside={<Trophy aria-hidden className="size-4 text-brand" />}>
          {data.top.length === 0 ? <p className="text-sm text-ink/70">Nobody yet. Send the first kudos and this fills up.</p> : (
            <ol className="flex flex-col gap-2">
              {data.top.map((t, i) => (
                <li key={t.name + i} className="flex items-center gap-2.5">
                  <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold", MEDAL[i] ?? "bg-cream-deep2 text-ink/70")}>{i + 1}</span>
                  <Avatar name={t.name} className="size-7 text-[10px]" />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{t.name}</span>
                  <span className="text-sm font-semibold tabular-nums text-ink">{t.count}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  )
}
