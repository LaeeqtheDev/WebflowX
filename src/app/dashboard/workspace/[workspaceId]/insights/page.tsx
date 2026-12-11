"use client"

import { useQuery } from "convex/react"
import { BarChart3, Loader } from "lucide-react"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { cn } from "@/lib/utils"

type Point = { day: string; messages: number; tasksCreated: number; tasksDone: number }

const Tile = ({ label, value, hint }: { label: string; value: string | number; hint?: string }) => (
  <li className="rounded-2xl border border-plum/12 bg-surface p-4">
    <p className="text-xs font-medium text-ink/65">{label}</p>
    <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{value}</p>
    {hint && <p className="mt-0.5 text-[11px] text-ink/60">{hint}</p>}
  </li>
)

// Plain bars drawn with divs: nothing to load, readable by screen readers through the summary line above each chart.
const Bars = ({ points, pick, tone, label }: { points: Point[]; pick: (p: Point) => number; tone: string; label: string }) => {
  const max = Math.max(1, ...points.map(pick))
  const total = points.reduce((n, p) => n + pick(p), 0)
  return (
    <div>
      <p className="text-xs text-ink/65">{label}: <span className="font-semibold text-ink">{total.toLocaleString()}</span> in the last {points.length} days</p>
      <div className="mt-3 flex h-28 items-end gap-[3px]" role="img" aria-label={`${label} per day, last ${points.length} days, ${total} in total`}>
        {points.map((p) => (
          <div key={p.day} title={`${p.day}: ${pick(p)}`} className="flex h-full flex-1 items-end">
            <div className={cn("w-full rounded-t-sm", tone)} style={{ height: `${Math.max(pick(p) ? 4 : 1, (pick(p) / max) * 100)}%`, opacity: pick(p) ? 1 : 0.25 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-ink/65"><span>{points[0]?.day.slice(5)}</span><span>{points[points.length - 1]?.day.slice(5)}</span></div>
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
  const data = useQuery(api.insights.get, { workspaceId })
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={BarChart3} title="Insights" subtitle="How your team used the workspace in the last 30 days" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
          {data === undefined && <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />}
          {data === null && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Insights aren&apos;t available here.</p>}
          {data && !data.allowed && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Only the owner and admins can see Insights.</p>}
          {data && data.allowed && (() => {
            const { totals: t, series, status, usage } = data
            const statusTotal = Object.values(status).reduce((a, b) => a + b, 0)
            return (
              <>
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                  <Tile label="Active people" value={`${t.activePeople} of ${t.people}`} hint="posted or finished a task" />
                  <Tile label="Messages" value={t.messages.toLocaleString()} hint="in channels" />
                  <Tile label="Tasks created" value={t.tasksCreated.toLocaleString()} />
                  <Tile label="Tasks finished" value={t.tasksDone.toLocaleString()} />
                  <Tile label="Overdue now" value={t.overdue.toLocaleString()} hint="not done, past due" />
                  <Tile label="Meetings" value={t.meetings.toLocaleString()} hint={t.meetingMinutes ? `${t.meetingMinutes.toLocaleString()} minutes together` : undefined} />
                </ul>
                <div className="grid gap-6 lg:grid-cols-2">
                  <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold text-ink">Conversation</h2><Bars points={series} pick={(p) => p.messages} tone="bg-brand" label="Messages" /></section>
                  <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold text-ink">Work getting done</h2><Bars points={series} pick={(p) => p.tasksDone} tone="bg-emerald-500" label="Tasks finished" /></section>
                </div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
                    <h2 className="text-sm font-semibold text-ink">Where tasks stand</h2>
                    {statusTotal === 0 ? <p className="mt-3 text-sm text-ink/60">No tasks yet.</p> : (
                      <>
                        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-cream-deep2" role="img" aria-label={Object.entries(status).map(([k, n]) => `${STATUS_LABEL[k]} ${n}`).join(", ")}>
                          {Object.entries(status).map(([k, n]) => n > 0 && <div key={k} className={STATUS_TONE[k]} style={{ width: `${(n / statusTotal) * 100}%` }} />)}
                        </div>
                        <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                          {Object.entries(status).map(([k, n]) => (
                            <li key={k} className="flex items-center justify-between"><span className="flex items-center gap-2 text-ink"><span aria-hidden className={cn("size-2.5 rounded-full", STATUS_TONE[k])} />{STATUS_LABEL[k]}</span><span className="font-semibold text-ink">{n}</span></li>
                          ))}
                        </ul>
                      </>
                    )}
                  </section>
                  <Top title="Most active in channels" rows={data.topTalkers} empty="No messages yet." />
                  <Top title="Most tasks finished" rows={data.topFinishers} empty="No finished tasks yet." />
                </div>
                <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
                  <h2 className="text-sm font-semibold text-ink">This month&apos;s allowance</h2>
                  <ul className="mt-3 grid gap-4 sm:grid-cols-2">
                    <Meter label="AI agent runs" used={usage.agentRuns.used} limit={usage.agentRuns.limit} />
                    <Meter label="Voice minutes" used={usage.voiceMinutes.used} limit={usage.voiceMinutes.limit} />
                  </ul>
                </section>
                <p className="text-xs text-ink/60">Counts only. Direct messages are never included and no message text is shown here.{data.capped ? " This workspace is very busy, so the figures are at least these numbers." : ""}</p>
              </>
            )
          })()}
        </div>
      </div>
    </div>
  )
}

export default InsightsPage
