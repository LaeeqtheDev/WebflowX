"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { Loader, Repeat, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../../../../../convex/_generated/api"
import type { Id } from "../../../../../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useLimitHandler } from "@/hooks/use-limit-handler"

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const field = "h-10 rounded-lg border border-plum/15 bg-surface px-2 text-sm text-ink"

type Every = "day" | "week" | "month"
type Priority = "urgent" | "high" | "medium" | "low"

// The person picks a day and time on their own clock. We send that straight through along with their
// timezone, so the server can work the instant out afresh each time and the hour survives a clock change.
// The UTC fields go with it for anything still reading them, worked out with today's offset as before.
const myZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined } catch { return undefined } }
const toUtc = (every: Every, weekday: number, dayOfMonth: number, hour: number) => {
  const d = new Date()
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0)
  if (every === "week") target.setDate(target.getDate() + ((weekday - target.getDay() + 7) % 7))
  if (every === "month") target.setDate(dayOfMonth)
  return { hourUTC: target.getUTCHours(), weekday: target.getUTCDay(), dayOfMonth: target.getUTCDate() }
}
const fromUtc = (r: { every: Every; hourUTC: number; weekday: number | null; dayOfMonth: number | null }) => {
  const d = new Date()
  d.setUTCHours(r.hourUTC, 0, 0, 0)
  if (r.every === "week") d.setUTCDate(d.getUTCDate() + (((r.weekday ?? 1) - d.getUTCDay() + 7) % 7))
  if (r.every === "month") d.setUTCDate(r.dayOfMonth ?? 1)
  return { hour: d.getHours(), weekday: d.getDay(), dayOfMonth: d.getDate() }
}
const clock = (h: number) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? "AM" : "PM"}`

export const RepeatingDialog = ({ open, onClose, workspaceId, members }: { open: boolean; onClose: () => void; workspaceId: Id<"workspaces">; members: { _id: Id<"members">; user: { name?: string } }[] }) => {
  const data = useQuery(api.recurring.list, open ? { workspaceId } : "skip")
  const save = useMutation(api.recurring.save)
  const setEnabled = useMutation(api.recurring.setEnabled)
  const remove = useMutation(api.recurring.remove)
  const { handleLimitError } = useLimitHandler()
  const [title, setTitle] = useState("")
  const [every, setEvery] = useState<Every>("week")
  const [weekday, setWeekday] = useState(1)
  const [dayOfMonth, setDayOfMonth] = useState(1)
  const [hour, setHour] = useState(9)
  const [priority, setPriority] = useState<Priority>("medium")
  const [assigneeId, setAssigneeId] = useState("")
  const [checklist, setChecklist] = useState("")
  const [busy, setBusy] = useState(false)

  const guard = async (fn: () => Promise<unknown>, fallback: string) => {
    setBusy(true)
    try { await fn(); return true } catch (e) { handleLimitError(e, fallback); return false } finally { setBusy(false) }
  }
  const submit = async () => {
    const u = toUtc(every, weekday, dayOfMonth, hour)
    const ok = await guard(() => save({
      workspaceId, title, every, hourUTC: u.hourUTC, weekday: every === "week" ? u.weekday : undefined, dayOfMonth: every === "month" ? u.dayOfMonth : undefined,
      timeZone: myZone(), localHour: hour, localWeekday: every === "week" ? weekday : undefined, localDayOfMonth: every === "month" ? dayOfMonth : undefined,
      priority, assigneeId: (assigneeId || undefined) as Id<"members"> | undefined, checklist: checklist.split("\n"), enabled: true,
    }), "Couldn't save that")
    if (ok) { setTitle(""); setChecklist(""); toast.success("Repeating task added") }
  }
  const describe = (r: NonNullable<typeof data>["rules"][number]) => {
    // a rule with a timezone keeps the time it was set to; older ones are still stored in UTC
    const l = r.timeZone && r.localHour !== null
      ? { hour: r.localHour, weekday: r.localWeekday ?? 1, dayOfMonth: r.localDayOfMonth ?? 1 }
      : fromUtc(r)
    return `${r.every === "day" ? "Every day" : r.every === "week" ? `Every ${WEEKDAYS[l.weekday]}` : `On day ${l.dayOfMonth} of every month`} at ${clock(l.hour)}${r.assigneeName ? `, for ${r.assigneeName}` : ""}`
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-lg overflow-y-auto">
        <DialogTitle className="flex items-center gap-2"><Repeat className="size-4 text-brand" aria-hidden />Repeating tasks</DialogTitle>
        <DialogDescription>A new task is created for you every time. Times use your clock.</DialogDescription>
        {!data ? <Loader className="mx-auto my-6 size-5 animate-spin text-brand" aria-label="Loading" /> : (
          <>
            {data.rules.length > 0 && (
              <ul className="flex flex-col divide-y divide-plum/10 rounded-xl border border-plum/12">
                {data.rules.map((r) => (
                  <li key={r._id} className="flex items-start gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">{r.title}{!r.enabled && <span className="ml-2 text-xs font-normal text-ink/60">(paused)</span>}</p>
                      <p className="text-xs text-ink/65">{describe(r)}{r.checklist.length ? ` · ${r.checklist.length} checklist items` : ""}</p>
                    </div>
                    {data.canManage && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button type="button" variant="ghost" size="sm" className="h-9 px-2 text-xs" disabled={busy} onClick={() => void guard(() => setEnabled({ id: r._id, enabled: !r.enabled }), "Couldn't change that")}>{r.enabled ? "Pause" : "Resume"}</Button>
                        <button type="button" aria-label={`Delete ${r.title}`} disabled={busy} onClick={() => void guard(() => remove({ id: r._id }), "Couldn't delete that")} className="flex size-9 items-center justify-center rounded-lg text-ink/60 hover:bg-red-50 hover:text-red-700"><Trash2 className="size-4" /></button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {data.canManage ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                <p className="text-xs font-semibold text-ink">New repeating task{data.limit !== -1 && <span className="ml-2 font-normal text-ink/60">{data.rules.length} of {data.limit} used</span>}</p>
                <input aria-label="Task title" className={field} value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} placeholder="Send the weekly invoice" />
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-xs font-medium text-ink">Repeats
                    <select className={field} value={every} onChange={(e) => setEvery(e.target.value as Every)}><option value="day">Every day</option><option value="week">Every week</option><option value="month">Every month</option></select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-ink">At
                    <select className={field} value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{clock(h)}</option>)}</select>
                  </label>
                  {every === "week" && <label className="flex flex-col gap-1 text-xs font-medium text-ink">On
                    <select className={field} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
                  </label>}
                  {every === "month" && <label className="flex flex-col gap-1 text-xs font-medium text-ink">Day of month
                    <select className={field} value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
                  </label>}
                  <label className="flex flex-col gap-1 text-xs font-medium text-ink">Priority
                    <select className={field} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}><option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-ink">Assign to
                    <select className={field} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}><option value="">Nobody</option>{members.map((m) => <option key={m._id} value={m._id}>{m.user.name ?? "Member"}</option>)}</select>
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-xs font-medium text-ink">Checklist, one item per line (optional)
                  <textarea className="min-h-20 rounded-lg border border-plum/15 bg-surface px-3 py-2 text-sm font-normal text-ink" value={checklist} onChange={(e) => setChecklist(e.target.value)} placeholder={"Check the hours\nEmail the client"} />
                </label>
                <Button type="submit" disabled={busy} className="h-10 bg-brand text-white hover:bg-brand-hover">{busy && <Loader className="mr-2 size-4 animate-spin" />}Add repeating task</Button>
              </form>
            ) : <p className="text-xs text-ink/60">Only the owner and admins can add or change repeating tasks.</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
