"use client"

import { useMemo, useState } from "react"
import { useQuery } from "convex/react"
import { BarChart3, Lightbulb, Loader } from "lucide-react"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { cn } from "@/lib/utils"

const RANGES = [7, 30, 90] as const
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

type Hours = number[]

// UTC (weekday x hour) counts rotated to the viewer's own clock
const toLocal = (utc: Hours): Hours => {
  const shift = Math.round(-new Date().getTimezoneOffset() / 60)
  const out = new Array<number>(168).fill(0)
  utc.forEach((n, i) => { out[(((i + shift) % 168) + 168) % 168] += n })
  return out
}

const Card = ({ title, hint, children, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) => (
  <section className={cn("rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5", className)}>
    <h2 className="text-sm font-semibold text-ink">{title}</h2>
    {hint && <p className="mt-0.5 text-xs text-ink/60">{hint}</p>}
    <div className="mt-3">{children}</div>
  </section>
)

const Stat = ({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "good" | "bad" }) => (
  <li className="rounded-2xl border border-plum/12 bg-surface p-4">
    <p className="text-xs font-medium text-ink/65">{label}</p>
    <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
    {note && <p className={cn("mt-0.5 text-[11px]", tone === "good" ? "text-emerald-700 dark:text-emerald-400" : tone === "bad" ? "text-red-700 dark:text-red-400" : "text-ink/60")}>{note}</p>}
  </li>
)

// When the team is most active: a week-by-hour grid, darker means more messages
const Heat = ({ hours }: { hours: Hours }) => {
  const local = useMemo(() => toLocal(hours), [hours])
  const max = Math.max(1, ...local)
  const [pick, setPick] = useState<{ d: number; h: number } | null>(null)
  const order = [1, 2, 3, 4, 5, 6, 0]
  return (
    <div>
      <p className="min-h-5 text-xs text-ink/70" aria-live="polite">{pick ? `${DAY_NAMES[pick.d]} ${hourLabel(pick.h)}: ${local[pick.d * 24 + pick.h]} message${local[pick.d * 24 + pick.h] === 1 ? "" : "s"}` : "Touch or hover a square. Times are in your timezone."}</p>
      <div className="mt-1 overflow-x-auto">
        <div className="min-w-[34rem]" role="img" aria-label="Messages by weekday and hour">
          {order.map((d) => (
            <div key={d} className="flex items-center gap-1.5 py-[1.5px]">
              <span className="w-8 shrink-0 text-[10px] text-ink/60">{DAY_NAMES[d].slice(0, 3)}</span>
              <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px]">
                {Array.from({ length: 24 }, (_, h) => {
                  const n = local[d * 24 + h]
                  return <button key={h} type="button" tabIndex={-1} aria-hidden onMouseEnter={() => setPick({ d, h })} onClick={() => setPick({ d, h })} className="h-5 rounded-[3px] bg-brand" style={{ opacity: n ? 0.15 + (n / max) * 0.85 : 0.06 }} />
                })}
              </div>
            </div>
          ))}
          <div className="ml-[2.375rem] mt-1 flex justify-between text-[10px] text-ink/60"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
        </div>
      </div>
    </div>
  )
}

// New tasks against finished tasks: are you keeping up?
const Flow = ({ points }: { points: { day: string; created: number; finished: number }[] }) => {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 170, padL = 26, padB = 20, padT = 8
  const max = Math.max(3, ...points.map((p) => Math.max(p.created, p.finished)))
  const x = (i: number) => padL + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - padL - 6))
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB)
  const path = (k: "created" | "finished") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ")
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - padL) / (W - padL - 6)) * (points.length - 1)))))
  }
  const h = hover !== null ? points[hover] : null
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/70">
        <span className="flex gap-3"><span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 bg-violet-500" />New tasks</span><span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 bg-emerald-500" />Finished</span></span>
        <span aria-live="polite">{h ? `${fmtDay(h.day)}: ${h.created} new, ${h.finished} finished` : "Touch or hover for a day"}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-40 w-full touch-pan-y select-none" role="img" aria-label="New tasks and finished tasks per day" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        {[0, Math.round(max / 2), max].map((t) => <g key={t}><line x1={padL} x2={W - 6} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-ink/10" /><text x={padL - 5} y={y(t) + 3} textAnchor="end" className="fill-ink/60" fontSize="10">{t}</text></g>)}
        <path d={path("created")} fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinejoin="round" />
        <path d={path("finished")} fill="none" stroke="#10b981" strokeWidth="2" strokeLinejoin="round" />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="currentColor" className="text-ink/25" />}
        <text x={padL} y={H - 4} className="fill-ink/60" fontSize="10">{fmtDay(points[0].day)}</text>
        <text x={W - 6} y={H - 4} textAnchor="end" className="fill-ink/60" fontSize="10">Today</text>
      </svg>
    </div>
  )
}

const InsightsPage = () => {
  const workspaceId = useWorkspaceId()
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const data = useQuery(api.insights.get, { workspaceId, days })

  // plain-English findings, worked out from the numbers
  const findings = useMemo(() => {
    if (!data || !data.allowed) return []
    const out: string[] = []
    const local = toLocal(data.hours)
    const total = local.reduce((a, b) => a + b, 0)
    if (total >= 20) {
      const perDay = DAY_NAMES.map((_, d) => local.slice(d * 24, d * 24 + 24).reduce((a, b) => a + b, 0))
      const topDay = perDay.indexOf(Math.max(...perDay))
      const perHour = Array.from({ length: 24 }, (_, h) => DAY_NAMES.reduce((n, _d, d) => n + local[d * 24 + h], 0))
      let best = 0, bestAt = 0
      for (let h = 0; h < 24; h++) { const s = perHour[h] + perHour[(h + 1) % 24]; if (s > best) { best = s; bestAt = h } }
      out.push(`Your team talks most on ${DAY_NAMES[topDay]}s, and busiest between ${hourLabel(bestAt)} and ${hourLabel((bestAt + 2) % 24)}.`)
    }
    const f = data.flow
    if (f.finished + f.created >= 4) {
      out.push(f.finished >= f.created ? `You finished ${f.finished} tasks and added ${f.created}, so the to-do list is shrinking.` : `You added ${f.created} tasks and finished ${f.finished}, so the to-do list is growing.`)
    }
    if (f.avgDaysToFinish !== null && f.finished >= 3) out.push(`Tasks take about ${f.avgDaysToFinish} day${f.avgDaysToFinish === 1 ? "" : "s"} to finish on average.`)
    if (f.onTimeRate !== null && f.withDue >= 3) out.push(`${f.onTimeRate}% of tasks with a due date were finished on time.`)
    const w = data.workload
    if (w.length >= 2) {
      const rest = w.slice(1).reduce((n, x) => n + x.open, 0) / (w.length - 1)
      if (w[0].open >= 5 && w[0].open >= rest * 2) out.push(`${w[0].name} has ${w[0].open} open tasks, a lot more than the rest of the team. Worth sharing the load.`)
    }
    if (data.unassigned >= 3) out.push(`${data.unassigned} open tasks have nobody assigned.`)
    if (data.channels.quiet.length > 0) out.push(`No messages in ${data.channels.quiet.slice(0, 3).map((c) => `#${c}`).join(", ")}${data.channels.quiet.length > 3 ? " and others" : ""}. Archive them or give them a purpose.`)
    if (data.people.silent > 0 && data.people.total > 1) out.push(`${data.people.silent} of ${data.people.total} people haven't posted or finished a task in this time.`)
    if (data.pulse) out.push(`Team pulse is ${data.pulse.average} out of 5${data.pulse.previous !== null ? ` (${data.pulse.average > data.pulse.previous ? "up" : data.pulse.average < data.pulse.previous ? "down" : "same"} from ${data.pulse.previous})` : ""}.`)
    return out
  }, [data])

  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={BarChart3} title="Insights" subtitle="What your team's activity is telling you" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Time range" className="inline-flex rounded-xl border border-plum/15 bg-surface p-1">
              {RANGES.map((r) => <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)} className={cn("h-9 rounded-lg px-3.5 text-sm font-medium transition-colors", days === r ? "bg-brand text-white" : "text-ink/70 hover:bg-cream-deep2")}>Last {r} days</button>)}
            </div>
            <span className="flex items-center gap-1.5 text-xs text-ink/65"><span aria-hidden className="size-2 animate-pulse rounded-full bg-emerald-500" />Live</span>
          </div>
          {data === undefined && <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />}
          {data === null && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Insights aren&apos;t available here.</p>}
          {data && !data.allowed && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Only the owner and admins can see Insights.</p>}
          {data && data.allowed && (() => {
            const f = data.flow
            const maxOpen = Math.max(1, ...data.workload.map((w) => w.open))
            const net = f.finished - f.created
            return (
              <>
                <section className="rounded-2xl border border-brand/25 bg-brand/5 p-4 sm:p-5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-ink"><Lightbulb aria-hidden className="size-4 text-brand" />What stood out</h2>
                  {findings.length === 0 ? <p className="mt-2 text-sm text-ink/70">Not enough activity yet to spot patterns. Check back after your team has used the workspace for a few days.</p> : (
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink">{findings.map((t) => <li key={t} className="flex gap-2"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />{t}</li>)}</ul>
                  )}
                </section>
                <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Stat label="Time to finish a task" value={f.avgDaysToFinish === null ? "–" : `${f.avgDaysToFinish} days`} note={f.finished ? `across ${f.finished} finished` : "nothing finished yet"} />
                  <Stat label="Finished on time" value={f.onTimeRate === null ? "–" : `${f.onTimeRate}%`} note={f.withDue ? `of ${f.withDue} with a due date` : "no due dates set"} tone={f.onTimeRate === null ? undefined : f.onTimeRate >= 80 ? "good" : f.onTimeRate < 50 ? "bad" : undefined} />
                  <Stat label="To-do list" value={net === 0 ? "Steady" : net > 0 ? "Shrinking" : "Growing"} note={`${f.created} new, ${f.finished} finished`} tone={net > 0 ? "good" : net < -3 ? "bad" : undefined} />
                  <Stat label="Overdue right now" value={String(f.overdue)} note={f.overdue ? "see Needs attention" : "all on time"} tone={f.overdue ? "bad" : "good"} />
                </ul>
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card title="When your team is most active" hint="Messages by weekday and hour"><Heat hours={data.hours} /></Card>
                  <Card title="Are you keeping up?" hint="New tasks against finished tasks, per day"><Flow points={data.series} /></Card>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card title="Who has the most open work" hint="Open tasks per person. Red means overdue.">
                    {data.workload.length === 0 ? <p className="text-sm text-ink/65">No open tasks are assigned to anyone.</p> : (
                      <ul className="flex flex-col gap-2.5">
                        {data.workload.map((w, i) => (
                          <li key={w.name + i} className="text-sm">
                            <div className="flex justify-between gap-3"><span className="truncate text-ink">{w.name}</span><span className="shrink-0 tabular-nums text-ink/70">{w.open} open{w.late ? `, ${w.late} late` : ""}</span></div>
                            <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-cream-deep2" role="img" aria-label={`${w.name}: ${w.open} open, ${w.late} late`}>
                              <div className="bg-red-500" style={{ width: `${(w.late / maxOpen) * 100}%` }} /><div className="bg-brand" style={{ width: `${((w.open - w.late) / maxOpen) * 100}%` }} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    {data.unassigned > 0 && <p className="mt-3 text-xs text-ink/65">{data.unassigned} more open task{data.unassigned === 1 ? " has" : "s have"} nobody assigned.</p>}
                  </Card>
                  <Card title="Needs attention" hint="The longest overdue tasks">
                    {data.overdueList.length === 0 ? <p className="text-sm text-ink/65">Nothing is overdue. Nice work.</p> : (
                      <ul className="divide-y divide-plum/10">
                        {data.overdueList.map((o, i) => (
                          <li key={o.title + i} className="flex items-center justify-between gap-3 py-2 text-sm">
                            <span className="min-w-0"><span className="block truncate text-ink">{o.title}</span><span className="text-xs text-ink/60">{o.who ?? "Nobody assigned"}</span></span>
                            <span className="shrink-0 rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">{o.daysLate} day{o.daysLate === 1 ? "" : "s"} late</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {f.overdue > data.overdueList.length && <p className="mt-2 text-xs text-ink/60">and {f.overdue - data.overdueList.length} more</p>}
                  </Card>
                </div>
                <div className="grid gap-5 lg:grid-cols-3">
                  <Card title="Busiest channels">
                    {data.channels.busiest.length === 0 ? <p className="text-sm text-ink/65">No channel messages in this time.</p> : (
                      <ol className="flex flex-col gap-1.5 text-sm">{data.channels.busiest.map((c, i) => <li key={c.name} className="flex justify-between gap-3"><span className="truncate text-ink">{i + 1}. #{c.name}</span><span className="font-semibold tabular-nums text-ink">{c.count}</span></li>)}</ol>
                    )}
                  </Card>
                  <Card title="Quiet channels" hint="No messages in this time">
                    {data.channels.quiet.length === 0 ? <p className="text-sm text-ink/65">Every public channel got a message.</p> : <p className="text-sm text-ink">{data.channels.quiet.map((c) => `#${c}`).join(", ")}</p>}
                  </Card>
                  <Card title="The team">
                    <ul className="flex flex-col gap-1.5 text-sm text-ink">
                      <li className="flex justify-between"><span>Active people</span><span className="font-semibold tabular-nums">{data.people.active} of {data.people.total}</span></li>
                      <li className="flex justify-between"><span>Meetings</span><span className="font-semibold tabular-nums">{data.meetings.count}{data.meetings.minutes ? `, ${data.meetings.minutes} min` : ""}</span></li>
                      {data.pulse && <li className="flex justify-between"><span>Team pulse</span><span className="font-semibold tabular-nums">{data.pulse.average} / 5</span></li>}
                    </ul>
                  </Card>
                </div>
                <p className="text-xs text-ink/60">Direct messages are never included and no message text is shown. Task names appear only in the overdue list.{data.capped ? " This workspace is very busy, so some figures are at least these numbers." : ""}</p>
              </>
            )
          })()}
        </div>
      </div>
    </div>
  )
}

export default InsightsPage
