"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { Loader, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"

const BADGES = ["🙌", "🚀", "💡", "❤️", "⭐"]
const field = "h-10 rounded-lg border border-plum/15 bg-surface px-3 text-sm text-ink"
const ago = (t: number) => {
  const m = Math.max(1, Math.round((Date.now() - t) / 60_000))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

export const KudosWall = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
  const data = useQuery(api.teamApps.kudosList, { workspaceId })
  const give = useMutation(api.teamApps.kudosGive)
  const remove = useMutation(api.teamApps.kudosRemove)
  const [to, setTo] = useState("")
  const [message, setMessage] = useState("")
  const [badge, setBadge] = useState(BADGES[0])
  const [busy, setBusy] = useState(false)

  if (data === undefined) return <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />
  if (data === null) return <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">This app isn&apos;t added yet. An admin can add it from Apps.</p>
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="flex flex-col gap-5 lg:col-span-2">
        <form className="flex flex-col gap-3 rounded-2xl border border-plum/12 bg-surface p-4" onSubmit={(e) => { e.preventDefault(); setBusy(true); give({ workspaceId, toId: to as Id<"members">, message, badge }).then(() => { setMessage(""); toast.success("Kudos sent") }).catch((er) => toast.error(friendlyError(er, "Couldn't send that"))).finally(() => setBusy(false)) }}>
          <label className="text-sm font-semibold text-ink" htmlFor="kudos-to">Say thanks to someone</label>
          <select id="kudos-to" className={field} required value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Pick a teammate</option>
            {data.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input aria-label="What for" className={field} required value={message} maxLength={200} onChange={(e) => setMessage(e.target.value)} placeholder="Thanks for fixing the dispatch board so fast" />
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Badge">
            {BADGES.map((b) => <button key={b} type="button" role="radio" aria-checked={badge === b} onClick={() => setBadge(b)} className={cn("flex size-10 items-center justify-center rounded-xl border text-lg", badge === b ? "border-brand bg-brand/10" : "border-plum/15 hover:bg-cream-deep2")}>{b}</button>)}
            <Button type="submit" disabled={busy || !to || !message.trim()} className="ml-auto h-10 bg-brand text-white hover:bg-brand-hover">{busy && <Loader className="mr-2 size-4 animate-spin" />}Send kudos</Button>
          </div>
        </form>
        {data.feed.length === 0 ? <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">No kudos yet. Be the first to say thanks.</p> : (
          <ul className="flex flex-col gap-2">
            {data.feed.map((k) => (
              <li key={k._id} className="flex items-start gap-3 rounded-2xl border border-plum/12 bg-surface p-3.5">
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-xl">{k.badge}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-ink"><strong className="font-semibold">{k.from}</strong> thanked <strong className="font-semibold">{k.to}</strong></p>
                  <p className="mt-0.5 text-ink/75">{k.message}</p>
                  <p className="mt-1 text-xs text-ink/60">{ago(k.when)}</p>
                </div>
                {(k.mine || data.canManage) && <button type="button" aria-label="Delete this kudos" onClick={() => remove({ id: k._id }).catch((er) => toast.error(friendlyError(er, "Couldn't delete")))} className="flex size-9 items-center justify-center rounded-lg text-ink/60 hover:bg-cream-deep2"><Trash2 className="size-4" /></button>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <section className="h-fit rounded-2xl border border-plum/12 bg-surface p-4">
        <h2 className="text-sm font-semibold text-ink">Most thanked, last 30 days</h2>
        {data.top.length === 0 ? <p className="mt-3 text-sm text-ink/65">Nobody yet.</p> : (
          <ol className="mt-3 flex flex-col gap-2 text-sm">{data.top.map((t, i) => <li key={t.name + i} className="flex justify-between gap-3"><span className="truncate text-ink">{i + 1}. {t.name}</span><span className="font-semibold text-ink tabular-nums">{t.count}</span></li>)}</ol>
        )}
      </section>
    </div>
  )
}
