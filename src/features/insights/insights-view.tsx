"use client"

import { useMemo, useState } from "react"
import { Lightbulb, TrendingDown, TrendingUp, Minus } from "lucide-react"
import type { FunctionReturnType } from "convex/server"
import type { api } from "../../../convex/_generated/api"
import { cn } from "@/lib/utils"

export type InsightsData = Extract<NonNullable<FunctionReturnType<typeof api.insights.get>>, { allowed: true }>

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

// UTC (weekday x hour) counts rotated to the viewer's own clock
export const toLocal = (utc: number[], offsetHours = Math.round(-new Date().getTimezoneOffset() / 60)): number[] => {
  const out = new Array<number>(168).fill(0)
  utc.forEach((n, i) => { out[(((i + offsetHours) % 168) + 168) % 168] += n })
  return out
}

// ---------- team health: one number from things the team can act on ----------

export type Factor = { key: string; label: string; value: number; note: string }
export const healthFactors = (d: InsightsData): Factor[] => {
  const f = d.flow
  const out: Factor[] = []
  if (f.onTimeRate !== null && f.withDue >= 2) out.push({ key: "ontime", label: "Finishing on time", value: f.onTimeRate, note: `${f.onTimeRate}% of tasks with a due date` })
  if (d.people.total > 0 && d.messages.now + f.finished > 0) out.push({ key: "people", label: "People taking part", value: Math.round((d.people.active / d.people.total) * 100), note: `${d.people.active} of ${d.people.total} active` })
  if (f.created + f.finished >= 3) out.push({ key: "momentum", label: "Keeping up with new work", value: Math.round(Math.min(1, f.finished / Math.max(1, f.created)) * 100), note: `${f.finished} finished, ${f.created} added` })
  out.push({ key: "overdue", label: "Nothing slipping", value: Math.max(0, 100 - f.overdue * 10), note: f.overdue ? `${f.overdue} overdue` : "nothing overdue" })
  if (d.pulse) out.push({ key: "pulse", label: "Team mood", value: Math.round((d.pulse.average / 5) * 100), note: `${d.pulse.average} out of 5` })
  return out
}
export const healthScore = (factors: Factor[], hasActivity: boolean): number | null => {
  if (!hasActivity || factors.length < 2) return null
  const w: Record<string, number> = { ontime: 30, people: 25, momentum: 25, overdue: 20, pulse: 15 }
  const total = factors.reduce((n, f) => n + w[f.key], 0)
  return Math.round(factors.reduce((n, f) => n + f.value * w[f.key], 0) / total)
}
const band = (s: number) => (s >= 80 ? { label: "Thriving", tone: "text-emerald-600 dark:text-emerald-400", stroke: "#10b981" } : s >= 60 ? { label: "On track", tone: "text-sky-600 dark:text-sky-400", stroke: "#0ea5e9" } : s >= 40 ? { label: "Needs attention", tone: "text-amber-600 dark:text-amber-400", stroke: "#f59e0b" } : { label: "At risk", tone: "text-red-600 dark:text-red-400", stroke: "#ef4444" })

// ---------- plain-English findings ----------

export const findingsOf = (d: InsightsData, local: number[]): string[] => {
  const out: string[] = []
  const total = local.reduce((a, b) => a + b, 0)
  if (total >= 20) {
    const perDay = DAY_NAMES.map((_, i) => local.slice(i * 24, i * 24 + 24).reduce((a, b) => a + b, 0))
    const topDay = perDay.indexOf(Math.max(...perDay))
    const perHour = Array.from({ length: 24 }, (_, h) => DAY_NAMES.reduce((n, _x, i) => n + local[i * 24 + h], 0))
    let best = 0, bestAt = 0
    for (let h = 0; h < 24; h++) { const s = perHour[h] + perHour[(h + 1) % 24]; if (s > best) { best = s; bestAt = h } }
    out.push(`Your team talks most on ${DAY_NAMES[topDay]}s, busiest between ${hourLabel(bestAt)} and ${hourLabel((bestAt + 2) % 24)}.`)
  }
  const f = d.flow
  if (f.finished + f.created >= 4) out.push(f.finished >= f.created ? `You finished ${f.finished} tasks and added ${f.created}, so the to-do list is shrinking.` : `You added ${f.created} tasks and finished ${f.finished}, so the to-do list is growing.`)
  if (f.avgDaysToFinish !== null && f.finished >= 3) out.push(`Tasks take about ${f.avgDaysToFinish} day${f.avgDaysToFinish === 1 ? "" : "s"} to finish on average.`)
  const w = d.workload
  if (w.length >= 2) {
    const rest = w.slice(1).reduce((n, x) => n + x.open, 0) / (w.length - 1)
    if (w[0].open >= 5 && w[0].open >= rest * 2) out.push(`${w[0].name} has ${w[0].open} open tasks, a lot more than the rest of the team. Worth sharing the load.`)
  }
  if (d.unassigned >= 3) out.push(`${d.unassigned} open tasks have nobody assigned.`)
  if (d.channels.quiet.length > 0) out.push(`No messages in ${d.channels.quiet.slice(0, 3).map((c) => `#${c}`).join(", ")}${d.channels.quiet.length > 3 ? " and others" : ""}. Archive them or give them a purpose.`)
  if (d.people.active > 0 && d.people.silent > 0 && d.people.total > 1) out.push(`${d.people.silent} of ${d.people.total} people haven't posted or finished a task in this time.`)
  return out
}

// ---------- small drawing helpers ----------

// smooth line through the points (monotone-ish Catmull-Rom converted to Bezier)
const smooth = (pts: [number, number][]) => {
  if (pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

const Spark = ({ values, color, id }: { values: number[]; color: string; id: string }) => {
  const W = 120, H = 36
  const max = Math.max(1, ...values)
  const pts = values.map((v, i): [number, number] => [values.length <= 1 ? 0 : (i / (values.length - 1)) * W, H - 3 - (v / max) * (H - 8)])
  const line = smooth(pts)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-9 w-full" preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".35" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const Delta = ({ now, before, invert }: { now: number; before: number; invert?: boolean }) => {
  if (now === 0 && before === 0) return <span className="text-[11px] text-ink/65">no change</span>
  if (before === 0) return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"><TrendingUp aria-hidden className="size-3" />new</span>
  const pct = Math.round(((now - before) / before) * 100)
  if (pct === 0) return <span className="inline-flex items-center gap-1 text-[11px] text-ink/60"><Minus aria-hidden className="size-3" />same as before</span>
  const good = invert ? pct < 0 : pct > 0
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold", good ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : "bg-red-500/12 text-red-700 dark:text-red-300")}>
      {pct > 0 ? <TrendingUp aria-hidden className="size-3" /> : <TrendingDown aria-hidden className="size-3" />}{Math.abs(pct)}%
    </span>
  )
}

const Panel = ({ title, hint, right, children, className }: { title: string; hint?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn("min-w-0 rounded-2xl border border-plum/12 bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]", className)}>
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>{hint && <p className="mt-0.5 text-xs text-ink/60">{hint}</p>}</div>
      {right}
    </div>
    <div className="mt-4">{children}</div>
  </section>
)

const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase()
const HUES = ["#f26522", "#8b5cf6", "#0ea5e9", "#10b981", "#ec4899", "#f59e0b"]
const hue = (name: string) => HUES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES.length]

// ---------- the pieces ----------

const Ring = ({ score }: { score: number | null }) => {
  const R = 52, C = 2 * Math.PI * R
  const b = score === null ? null : band(score)
  return (
    <div className="relative size-36 shrink-0" role="img" aria-label={score === null ? "Team health: not enough activity yet" : `Team health ${score} out of 100, ${b!.label}`}>
      <svg viewBox="0 0 128 128" className="size-full -rotate-90">
        <circle cx="64" cy="64" r={R} fill="none" strokeWidth="10" stroke="currentColor" className="text-ink/10" />
        {score !== null && <circle cx="64" cy="64" r={R} fill="none" strokeWidth="10" strokeLinecap="round" stroke={b!.stroke} strokeDasharray={C} strokeDashoffset={C * (1 - score / 100)} className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000" />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{score ?? "–"}</span>
        <span className="text-[11px] font-medium text-ink/60">{score === null ? "no data yet" : "out of 100"}</span>
      </div>
    </div>
  )
}

const Heat = ({ hours }: { hours: number[] }) => {
  const local = useMemo(() => toLocal(hours), [hours])
  const max = Math.max(1, ...local)
  const [pick, setPick] = useState<{ d: number; h: number } | null>(null)
  const order = [1, 2, 3, 4, 5, 6, 0]
  const n = pick ? local[pick.d * 24 + pick.h] : 0
  return (
    <div>
      <p className="min-h-5 text-xs text-ink/70" aria-live="polite">{pick ? <><strong className="font-semibold text-ink">{DAY_NAMES[pick.d]} {hourLabel(pick.h)}</strong>: {n} message{n === 1 ? "" : "s"}</> : "Touch or hover a square. Times are in your timezone."}</p>
      <div className="mt-2">
        <div role="img" aria-label="Messages by weekday and hour">
          {order.map((d) => (
            <div key={d} className="flex items-center gap-2 py-[2px]">
              <span className="w-7 shrink-0 text-[10px] font-medium text-ink/60">{DAY_NAMES[d].slice(0, 3)}</span>
              <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px]">
                {Array.from({ length: 24 }, (_, h) => {
                  const v = local[d * 24 + h]
                  const on = pick?.d === d && pick?.h === h
                  return <button key={h} type="button" tabIndex={-1} aria-hidden onMouseEnter={() => setPick({ d, h })} onClick={() => setPick({ d, h })} className={cn("h-[22px] rounded-[5px] bg-brand transition-transform", on && "scale-110 ring-2 ring-ink/50")} style={{ opacity: v ? 0.18 + (v / max) * 0.82 : 0.07 }} />
                })}
              </div>
            </div>
          ))}
          <div className="ml-9 mt-1.5 flex justify-between text-[10px] text-ink/60"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[10px] text-ink/60"><span>Quieter</span><span aria-hidden className="h-2 w-24 rounded-full bg-gradient-to-r from-brand/10 to-brand" /><span>Busier</span></div>
    </div>
  )
}

const Flow = ({ points }: { points: InsightsData["series"] }) => {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 190, padL = 28, padB = 22, padT = 10
  const max = Math.max(3, ...points.map((p) => Math.max(p.created, p.finished)))
  const x = (i: number) => padL + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - padL - 8))
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB)
  const pts = (k: "created" | "finished"): [number, number][] => points.map((p, i) => [x(i), y(p[k])])
  const fin = smooth(pts("finished")), cre = smooth(pts("created"))
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - padL) / (W - padL - 8)) * (points.length - 1)))))
  }
  const h = hover !== null ? points[hover] : null
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/70">
        <span className="flex gap-4"><span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-violet-500" />New tasks</span><span className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-emerald-500" />Finished</span></span>
        <span aria-live="polite" className="tabular-nums">{h ? <><strong className="font-semibold text-ink">{fmtDay(h.day)}</strong>: {h.created} new, {h.finished} finished</> : "Touch or hover for a day"}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-48 w-full touch-pan-y select-none" role="img" aria-label="New tasks and finished tasks per day" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="flow-fin" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity=".28" /><stop offset="100%" stopColor="#10b981" stopOpacity="0" /></linearGradient>
        </defs>
        {[0, Math.round(max / 2), max].map((t) => <g key={t}><line x1={padL} x2={W - 8} y1={y(t)} y2={y(t)} stroke="currentColor" strokeDasharray="3 4" className="text-ink/12" /><text x={padL - 6} y={y(t) + 3} textAnchor="end" className="fill-ink/60" fontSize="10">{t}</text></g>)}
        <path d={`${fin} L${x(points.length - 1)},${H - padB} L${x(0)},${H - padB} Z`} fill="url(#flow-fin)" />
        <path d={cre} fill="none" stroke="#8b5cf6" strokeWidth="2.25" strokeLinecap="round" />
        <path d={fin} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />
        {hover !== null && <g><line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="currentColor" className="text-ink/25" /><circle cx={x(hover)} cy={y(points[hover].finished)} r="4.5" fill="#10b981" stroke="white" strokeWidth="1.5" /><circle cx={x(hover)} cy={y(points[hover].created)} r="4.5" fill="#8b5cf6" stroke="white" strokeWidth="1.5" /></g>}
        <text x={padL} y={H - 5} className="fill-ink/60" fontSize="10">{fmtDay(points[0].day)}</text>
        <text x={W - 8} y={H - 5} textAnchor="end" className="fill-ink/60" fontSize="10">Today</text>
      </svg>
    </div>
  )
}

const Kpi = ({ label, value, unit, note, spark, color, id, delta, bar }: { label: string; value: string; unit?: string; note: string; spark?: number[]; color: string; id: string; delta?: React.ReactNode; bar?: number | null }) => (
  <li className="group flex min-w-0 flex-col justify-between rounded-2xl border border-plum/12 bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-shadow hover:shadow-md">
    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1"><p className="text-xs font-medium text-ink/65">{label}</p>{delta}</div>
    <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tabular-nums">{value}{unit && <span className="ml-1 text-sm font-medium text-ink/60">{unit}</span>}</p>
    <p className="mt-0.5 text-[11px] text-ink/60">{note}</p>
    {bar !== undefined && bar !== null && <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/10" role="img" aria-label={`${bar}%`}><div className="h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700" style={{ width: `${bar}%`, background: color }} /></div>}
    {spark && spark.length > 1 && <div className="mt-3"><Spark values={spark} color={color} id={id} /></div>}
  </li>
)

export const RANGES = [7, 30, 90] as const

export const InsightsView = ({ data, days, onDays, updatedLabel }: { data: InsightsData; days: number; onDays: (d: (typeof RANGES)[number]) => void; updatedLabel?: string }) => {
  const local = useMemo(() => toLocal(data.hours), [data.hours])
  const findings = useMemo(() => findingsOf(data, local), [data, local])
  const factors = useMemo(() => healthFactors(data), [data])
  const f = data.flow
  const score = healthScore(factors, data.messages.now + f.created + f.finished > 0)
  const b = score === null ? null : band(score)
  const maxOpen = Math.max(1, ...data.workload.map((w) => w.open))
  const net = f.finished - f.created
  const headline = score === null ? "Not enough activity yet" : score >= 80 ? "Your team is in great shape" : score >= 60 ? "Your team is on track" : score >= 40 ? "A few things need attention" : "Your team needs help"
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Time range" className="inline-flex rounded-xl border border-plum/15 bg-surface p-1 shadow-sm">
          {RANGES.map((r) => <button key={r} type="button" aria-pressed={days === r} onClick={() => onDays(r)} className={cn("h-9 rounded-lg px-4 text-sm font-medium transition-colors", days === r ? "bg-brand text-white shadow-sm" : "text-ink/70 hover:bg-cream-deep2")}>{r} days</button>)}
        </div>
        <span className="flex items-center gap-2 text-xs text-ink/65"><span aria-hidden className="relative flex size-2"><span className="absolute inline-flex size-full rounded-full bg-emerald-500 opacity-60 motion-safe:animate-ping" /><span className="relative inline-flex size-2 rounded-full bg-emerald-500" /></span>{updatedLabel ?? "Live"}</span>
      </div>

      <section className="relative overflow-hidden rounded-3xl border border-plum/12 bg-surface p-5 shadow-sm sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand/15 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 left-1/3 size-72 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[auto_1fr_1fr] lg:items-center">
          <div className="flex items-center gap-5">
            <Ring score={score} />
            <div className="lg:hidden"><p className="text-xs font-medium uppercase tracking-wide text-ink/60">Team health</p><p className={cn("text-xl font-semibold", b?.tone ?? "text-ink")}>{b?.label ?? "Waiting for data"}</p></div>
          </div>
          <div>
            <p className="hidden text-xs font-medium uppercase tracking-wide text-ink/60 lg:block">Team health</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{headline}</h2>
            <p className={cn("mt-0.5 hidden text-sm font-semibold lg:block", b?.tone ?? "text-ink/60")}>{b?.label ?? "Check back after a few days of use"}</p>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm text-ink/80">
              {findings.slice(0, 3).map((t) => <li key={t} className="flex gap-2"><Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />{t}</li>)}
              {findings.length === 0 && <li className="text-ink/65">Patterns show up here once your team has used the workspace for a few days.</li>}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink/60">What makes up the score</p>
            <ul className="mt-2 flex flex-col gap-2.5">
              {factors.map((x) => (
                <li key={x.key}>
                  <div className="flex items-baseline justify-between gap-2 text-xs"><span className="font-medium text-ink">{x.label}</span><span className="text-ink/60">{x.note}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/10" role="img" aria-label={`${x.label}: ${x.value} out of 100`}><div className="h-full rounded-full bg-gradient-to-r from-brand to-amber-400 motion-safe:transition-[width] motion-safe:duration-700" style={{ width: `${x.value}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi id="k1" color="#10b981" label="Tasks finished" value={String(f.finished)} note={`${f.created} added`} spark={data.series.map((p) => p.finished)} delta={<Delta now={f.finished} before={f.prevFinished} />} />
        <Kpi id="k2" color="#f26522" label="Messages" value={data.messages.now.toLocaleString()} note="in channels" spark={data.series.map((p) => p.messages)} delta={<Delta now={data.messages.now} before={data.messages.before} />} />
        <Kpi id="k3" color="#8b5cf6" label="Time to finish a task" value={f.avgDaysToFinish === null ? "–" : String(f.avgDaysToFinish)} unit={f.avgDaysToFinish === null ? undefined : "days"} note={f.finished ? `average of ${f.finished}` : "nothing finished yet"} />
        <Kpi id="k4" color="#0ea5e9" label="Finished on time" value={f.onTimeRate === null ? "–" : String(f.onTimeRate)} unit={f.onTimeRate === null ? undefined : "%"} note={f.withDue ? `of ${f.withDue} with a due date` : "no due dates set"} bar={f.onTimeRate} />
      </ul>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="When your team is most active" hint="Messages by weekday and hour"><Heat hours={data.hours} /></Panel>
        <Panel title="Are you keeping up?" hint="New tasks against finished tasks" right={<span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", net > 0 ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : net < -3 ? "bg-red-500/12 text-red-700 dark:text-red-300" : "bg-ink/8 text-ink/70")}>{net === 0 ? "Steady" : net > 0 ? "Shrinking" : "Growing"}</span>}><Flow points={data.series} /></Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Who has the most open work" hint="Red is overdue">
          {data.workload.length === 0 ? <p className="text-sm text-ink/65">No open tasks are assigned to anyone.</p> : (
            <ul className="flex flex-col gap-3.5">
              {data.workload.map((w, i) => (
                <li key={w.name + i} className="flex items-center gap-3">
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: hue(w.name) }}>{initials(w.name)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3 text-sm"><span className="truncate font-medium text-ink">{w.name}</span><span className="shrink-0 tabular-nums text-ink/65">{w.open} open{w.late ? `, ${w.late} late` : ""}</span></div>
                    <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-ink/8" role="img" aria-label={`${w.name}: ${w.open} open, ${w.late} late`}>
                      <div className="bg-red-500" style={{ width: `${(w.late / maxOpen) * 100}%` }} /><div className="bg-brand" style={{ width: `${((w.open - w.late) / maxOpen) * 100}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {data.unassigned > 0 && <p className="mt-4 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">{data.unassigned} more open task{data.unassigned === 1 ? " has" : "s have"} nobody assigned.</p>}
        </Panel>
        <Panel title="Needs attention" hint="The longest overdue tasks" right={f.overdue ? <span className="rounded-full bg-red-500/12 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300">{f.overdue} overdue</span> : undefined}>
          {data.overdueList.length === 0 ? <p className="flex items-center gap-2 text-sm text-ink/70"><span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">✓</span>Nothing is overdue. Nice work.</p> : (
            <ul className="flex flex-col gap-2">
              {data.overdueList.map((o, i) => (
                <li key={o.title + i} className="flex items-center justify-between gap-3 rounded-xl bg-cream-deep2/60 px-3 py-2.5 text-sm">
                  <span className="min-w-0"><span className="block truncate font-medium text-ink">{o.title}</span><span className="text-xs text-ink/60">{o.who ?? "Nobody assigned"}</span></span>
                  <span className="shrink-0 rounded-full bg-red-500/12 px-2 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300">{o.daysLate}d late</span>
                </li>
              ))}
            </ul>
          )}
          {f.overdue > data.overdueList.length && <p className="mt-2 text-xs text-ink/60">and {f.overdue - data.overdueList.length} more</p>}
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Busiest channels">
          {data.channels.busiest.length === 0 ? <p className="text-sm text-ink/65">No channel messages in this time.</p> : (
            <ol className="flex flex-col gap-2.5">{data.channels.busiest.map((c, i) => (
              <li key={c.name} className="text-sm"><div className="flex justify-between gap-3"><span className="truncate text-ink">#{c.name}</span><span className="font-semibold tabular-nums text-ink">{c.count}</span></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/8"><div className="h-full rounded-full bg-brand" style={{ width: `${(c.count / data.channels.busiest[0].count) * 100}%`, opacity: 1 - i * 0.14 }} /></div></li>
            ))}</ol>
          )}
        </Panel>
        <Panel title="Quiet channels" hint="No messages in this time">
          {data.channels.quiet.length === 0 ? <p className="text-sm text-ink/65">Every public channel got a message.</p> : <div className="flex flex-wrap gap-1.5">{data.channels.quiet.map((c) => <span key={c} className="rounded-full bg-ink/8 px-2.5 py-1 text-xs text-ink/80">#{c}</span>)}</div>}
        </Panel>
        <Panel title="The team">
          <ul className="flex flex-col gap-3 text-sm text-ink">
            <li className="flex items-center justify-between"><span className="text-ink/70">Active people</span><span className="font-semibold tabular-nums">{data.people.active} of {data.people.total}</span></li>
            <li className="flex items-center justify-between"><span className="text-ink/70">Meetings</span><span className="font-semibold tabular-nums">{data.meetings.count}{data.meetings.minutes ? ` · ${data.meetings.minutes} min` : ""}</span></li>
            {data.pulse && <li className="flex items-center justify-between"><span className="text-ink/70">Team pulse</span><span className="font-semibold tabular-nums">{data.pulse.average} / 5</span></li>}
          </ul>
        </Panel>
      </div>
      <p className="text-xs text-ink/60">Direct messages are never included and no message text is shown. Task names appear only in the overdue list.{data.capped ? " This workspace is very busy, so some figures are at least these numbers." : ""}</p>
    </div>
  )
}
