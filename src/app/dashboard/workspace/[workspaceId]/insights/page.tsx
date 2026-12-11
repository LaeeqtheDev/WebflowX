"use client"

import { useState } from "react"
import { useQuery } from "convex/react"
import { BarChart3, Loader } from "lucide-react"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { cn } from "@/lib/utils"

type Point = { day: string; messages: number; tasksCreated: number; tasksDone: number }
type Metric = "messages" | "tasksDone" | "tasksCreated"

const RANGES = [7, 30, 90] as const
const METRICS: { key: Metric; label: string; stroke: string; fill: string }[] = [
  { key: "messages", label: "Messages", stroke: "var(--color-brand, #f26522)", fill: "rgba(242,101,34,0.14)" },
  { key: "tasksDone", label: "Tasks finished", stroke: "#10b981", fill: "rgba(16,185,129,0.14)" },
  { key: "tasksCreated", label: "Tasks created", stroke: "#8b5cf6", fill: "rgba(139,92,246,0.14)" },
]

// Up or down compared with the period just before
const Trend = ({ now, before }: { now: number; before: number }) => {
  if (now === 0 && before === 0) return null
  if (before === 0) return <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">new</span>
  const pct = Math.round(((now - before) / before) * 100)
  if (pct === 0) return <span className="text-[11px] text-ink/60">same as before</span>
  return <span className={cn("text-[11px] font-medium", pct > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{pct > 0 ? "▲" : "▼"} {Math.abs(pct)}% vs before</span>
}

const Tile = ({ label, value, hint, trend }: { label: string; value: string | number; hint?: string; trend?: React.ReactNode }) => (
  <li className="rounded-2xl border border-plum/12 bg-surface p-4">
    <p className="text-xs font-medium text-ink/65">{label}</p>
    <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
    <div className="mt-0.5 flex min-h-4 flex-wrap gap-x-2 text-[11px] text-ink/60">{trend}{hint && <span>{hint}</span>}</div>
  </li>
)

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })

// One smooth area chart you can hover or touch. Drawn as SVG, so nothing extra to load.
const Chart = ({ points, metric }: { points: Point[]; metric: (typeof METRICS)[number] }) => {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 200, padL = 28, padB = 22, padT = 10
  const vals = points.map((p) => p[metric.key])
  const max = Math.max(4, ...vals)
  const x = (i: number) => padL + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - padL - 6))
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB)
  const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
  const area = `${line} L${x(vals.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`
  const total = vals.reduce((a, b) => a + b, 0)
  const at = hover ?? null
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - padL) / (W - padL - 6)) * (points.length - 1)))))
  }
  const ticks = [0, Math.round(max / 2), max]
  return (
    <div>
      <div className="flex min-h-6 flex-wrap items-baseline justify-between gap-2 text-sm">
        <p className="text-ink/70"><span className="text-xl font-semibold text-ink tabular-nums">{total.toLocaleString()}</span> {metric.label.toLowerCase()} in {points.length} days</p>
        <p className="text-xs text-ink/65" aria-live="polite">{at !== null ? `${fmtDay(points[at].day)}: ${vals[at]}` : total === 0 ? "Nothing yet. This fills in as your team works." : "Touch or hover the chart for a day"}</p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-48 w-full touch-pan-y select-none" role="img" aria-label={`${metric.label} per day, ${total} in total`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}><line x1={padL} x2={W - 6} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-ink/10" strokeWidth="1" /><text x={padL - 6} y={y(t) + 3} textAnchor="end" className="fill-ink/60" fontSize="10">{t}</text></g>
        ))}
        <path d={area} fill={metric.fill} />
        <path d={line} fill="none" stroke={metric.stroke} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        {at !== null && <g><line x1={x(at)} x2={x(at)} y1={padT} y2={H - padB} stroke={metric.stroke} strokeOpacity=".35" /><circle cx={x(at)} cy={y(vals[at])} r="4.5" fill={metric.stroke} stroke="white" strokeWidth="1.5" /></g>}
        <text x={padL} y={H - 5} className="fill-ink/60" fontSize="10">{fmtDay(points[0].day)}</text>
        <text x={W - 6} y={H - 5} textAnchor="end" className="fill-ink/60" fontSize="10">Today</text>
      </svg>
    </div>
  )
}

const Meter = ({ label, used, limit }: { label: string; used: number; limit: number }) => {
  const pct = limit === -1 ? 0 : Math.min(100, Math.round((used / Math.max(1, limit)) * 100))
  return (
    <li>
      <div className="flex items-baseline justify-between text-xs"><span className="font-medium text-ink">{label}</span><span className="text-ink/65">{used.toLocaleString()} of {limit === -1 ? "unlimited" : limit.toLocaleString()}</span></div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream-deep2" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className={cn("h-full rounded-full", pct >= 90 ? "bg-red-500" : "bg-brand")} style={{ width: `${pct}%` }} />
      </div>
    </li>
  )
}

const Top = ({ title, rows, empty }: { title: string; rows: { name: string; count: number }[]; empty: string }) => (
  <section className="rounded-2xl border border-plum/12 bg-surface p-4">
    <h2 className="text-sm font-semibold text-ink">{title}</h2>
    {rows.length === 0 ? <p className="mt-3 text-sm text-ink/60">{empty}</p> : (
      <ol className="mt-3 flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={r.name + i} className="flex items-center justify-between gap-3 text-sm"><span className="truncate text-ink">{i + 1}. {r.name}</span><span className="shrink-0 font-semibold text-ink">{r.count}</span></li>
        ))}
      </ol>
    )}
  </section>
)

const STATUS_LABEL: Record<string, string> = { backlog: "Backlog", todo: "To do", in_progress: "In progress", in_review: "In review", done: "Done" }
const STATUS_TONE: Record<string, string> = { backlog: "bg-ink/25", todo: "bg-amber-400", in_progress: "bg-brand", in_review: "bg-violet-500", done: "bg-emerald-500" }

const InsightsPage = () => {
  const workspaceId = useWorkspaceId()
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [metric, setMetric] = useState<Metric>("messages")
  const data = useQuery(api.insights.get, { workspaceId, days })
  const m = METRICS.find((x) => x.key === metric)!
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={BarChart3} title="Insights" subtitle="How your team is doing. Updates live." />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Time range" className="inline-flex rounded-xl border border-plum/15 bg-surface p-1">
              {RANGES.map((r) => (
                <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)} className={cn("h-9 rounded-lg px-3.5 text-sm font-medium transition-colors", days === r ? "bg-brand text-white" : "text-ink/70 hover:bg-cream-deep2")}>Last {r} days</button>
              ))}
            </div>
            <span className="flex items-center gap-1.5 text-xs text-ink/65"><span aria-hidden className="size-2 animate-pulse rounded-full bg-emerald-500" />Live</span>
          </div>
          {data === undefined && <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />}
          {data === null && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Insights aren&apos;t available here.</p>}
          {data && !data.allowed && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Only the owner and admins can see Insights.</p>}
          {data && data.allowed && (() => {
            const { totals: t, before: b, series, status, usage } = data
            const statusTotal = Object.values(status).reduce((a, c) => a + c, 0)
            const doneShare = statusTotal ? Math.round((status.done / statusTotal) * 100) : 0
            return (
              <>
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                  <Tile label="Active people" value={`${t.activePeople} of ${t.people}`} hint="posted or finished a task" />
                  <Tile label="Messages" value={t.messages.toLocaleString()} trend={<Trend now={t.messages} before={b.messages} />} />
                  <Tile label="Tasks created" value={t.tasksCreated.toLocaleString()} trend={<Trend now={t.tasksCreated} before={b.tasksCreated} />} />
                  <Tile label="Tasks finished" value={t.tasksDone.toLocaleString()} trend={<Trend now={t.tasksDone} before={b.tasksDone} />} />
                  <Tile label="Overdue now" value={t.overdue.toLocaleString()} hint={t.overdue ? "see the list below" : "all on time"} />
                  <Tile label="Meetings" value={t.meetings.toLocaleString()} hint={t.meetingMinutes ? `${t.meetingMinutes.toLocaleString()} min together` : undefined} />
                </ul>
                <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
                  <div role="tablist" aria-label="Chart" className="mb-3 flex flex-wrap gap-1.5">
                    {METRICS.map((x) => (
                      <button key={x.key} role="tab" aria-selected={metric === x.key} type="button" onClick={() => setMetric(x.key)} className={cn("h-9 rounded-full px-3.5 text-sm font-medium", metric === x.key ? "bg-ink text-white dark:bg-white dark:text-black" : "bg-cream-deep2 text-ink/75 hover:text-ink")}>{x.label}</button>
                    ))}
                  </div>
                  <Chart key={`${metric}-${days}`} points={series} metric={m} />
                </section>
                <div className="grid gap-5 lg:grid-cols-3">
                  <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5 lg:col-span-2">
                    <h2 className="text-sm font-semibold text-ink">Needs attention</h2>
                    {data.overdueList.length === 0 ? <p className="mt-3 text-sm text-ink/65">Nothing is overdue. Nice work.</p> : (
                      <ul className="mt-3 divide-y divide-plum/10">
                        {data.overdueList.map((o, i) => (
                          <li key={o.title + i} className="flex items-center justify-between gap-3 py-2 text-sm">
                            <span className="min-w-0"><span className="block truncate text-ink">{o.title}</span><span className="text-xs text-ink/60">{o.who ?? "Nobody assigned"}</span></span>
                            <span className="shrink-0 rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">{o.daysLate} day{o.daysLate === 1 ? "" : "s"} late</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {t.overdue > data.overdueList.length && <p className="mt-2 text-xs text-ink/60">and {t.overdue - data.overdueList.length} more</p>}
                  </section>
                  <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
                    <h2 className="text-sm font-semibold text-ink">Where tasks stand</h2>
                    {statusTotal === 0 ? <p className="mt-3 text-sm text-ink/65">No tasks yet.</p> : (
                      <>
                        <p className="mt-2 text-2xl font-semibold text-ink tabular-nums">{doneShare}% <span className="text-sm font-normal text-ink/65">done</span></p>
                        <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-cream-deep2" role="img" aria-label={Object.entries(status).map(([k, n]) => `${STATUS_LABEL[k]} ${n}`).join(", ")}>
                          {Object.entries(status).map(([k, n]) => n > 0 && <div key={k} className={STATUS_TONE[k]} style={{ width: `${(n / statusTotal) * 100}%` }} />)}
                        </div>
                        <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                          {Object.entries(status).map(([k, n]) => (
                            <li key={k} className="flex items-center justify-between"><span className="flex items-center gap-2 text-ink"><span aria-hidden className={cn("size-2.5 rounded-full", STATUS_TONE[k])} />{STATUS_LABEL[k]}</span><span className="font-semibold text-ink tabular-nums">{n}</span></li>
                          ))}
                        </ul>
                      </>
                    )}
                  </section>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                  <Top title="Most active in channels" rows={data.topTalkers} empty="No messages in this period." />
                  <Top title="Most tasks finished" rows={data.topFinishers} empty="No finished tasks in this period." />
                </div>
                <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
                  <h2 className="text-sm font-semibold text-ink">This month&apos;s allowance</h2>
                  <ul className="mt-3 grid gap-4 sm:grid-cols-2">
                    <Meter label="AI agent runs" used={usage.agentRuns.used} limit={usage.agentRuns.limit} />
                    <Meter label="Voice minutes" used={usage.voiceMinutes.used} limit={usage.voiceMinutes.limit} />
                  </ul>
                </section>
                <p className="text-xs text-ink/60">Direct messages are never included and no message text is shown. Task names appear only in the overdue list.{data.capped ? " This workspace is very busy, so the figures are at least these numbers." : ""}</p>
              </>
            )
          })()}
        </div>
      </div>
    </div>
  )
}

export default InsightsPage
