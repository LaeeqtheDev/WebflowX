"use client"

import { useMutation, useQuery } from "convex/react"
import { HeartPulse, Loader, Lock, TrendingDown, TrendingUp } from "lucide-react"
import { toast } from "sonner"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"
import { AppHero, Empty, NotAdded, Panel } from "./ui"

const FACES = [
  { n: 1, face: "😞", label: "Rough" },
  { n: 2, face: "😕", label: "Not great" },
  { n: 3, face: "😐", label: "Okay" },
  { n: 4, face: "🙂", label: "Good" },
  { n: 5, face: "😄", label: "Great" },
]
const weekLabel = (w: string) => new Date(`${w}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric" })
// one colour, stronger the better the week, so the chart reads as a trend rather than a warning
const opacityOf = (avg: number) => 0.35 + (Math.min(5, Math.max(1, avg)) / 5) * 0.65

type PulseData = NonNullable<FunctionReturnType<typeof api.teamApps.pulseGet>>

export const TeamPulse = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
  const data = useQuery(api.teamApps.pulseGet, { workspaceId })
  const submit = useMutation(api.teamApps.pulseSubmit)
  if (data === undefined) return <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />
  if (data === null) return <NotAdded />
  return <PulseView data={data} onSubmit={(score) => submit({ workspaceId, score })} />
}

export const PulseView = ({ data, onSubmit }: { data: PulseData; onSubmit: (score: number) => Promise<unknown> }) => {
  const known = data.history.filter((h) => h.average !== null) as { week: string; average: number }[]
  const latest = known.at(-1)
  const prev = known.at(-2)
  const delta = latest && prev ? Math.round((latest.average - prev.average) * 10) / 10 : null
  const mineFace = FACES.find((f) => f.n === data.mine)

  return (
    <div className="flex flex-col gap-5">
      <AppHero
        icon={<HeartPulse className="size-6" />}
        title="How is the team doing?"
        line="One tap a week. Nobody ever sees your answer on its own, only the team's average once enough people have answered."
        stats={latest ? [{ label: "This week", value: `${latest.average}/5` }] : undefined}
      >
        <div className="rounded-2xl bg-surface/85 p-3.5 shadow-[0_1px_0_rgba(56,29,42,.05)]">
          <p className="text-sm font-semibold text-ink">How was your week so far?</p>
          <div role="radiogroup" aria-label="How was your week" className="mt-3 grid grid-cols-5 gap-2 sm:max-w-lg">
            {FACES.map((f) => (
              <button key={f.n} type="button" role="radio" aria-checked={data.mine === f.n} aria-label={f.label}
                onClick={() => onSubmit(f.n).then(() => toast.success("Thanks, saved")).catch((e) => toast.error(friendlyError(e, "Couldn't save")))}
                className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border text-3xl transition", data.mine === f.n ? "border-brand bg-brand/10 shadow-[0_2px_10px_-6px_rgba(255,80,24,.8)]" : "border-plum/15 hover:-translate-y-0.5 hover:bg-cream-deep2")}>
                <span aria-hidden>{f.face}</span>
                <span className={cn("text-[11px] font-medium", data.mine === f.n ? "text-orange-ink" : "text-ink/70")}>{f.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink/70">
            <Lock aria-hidden className="size-3.5 shrink-0" />
            {mineFace ? `You said "${mineFace.label}". You can change it until the week ends.` : `Private. Averages only appear once ${data.minAnswers} people have answered.`}
          </p>
        </div>
      </AppHero>

      {data.canSee && (
        <Panel
          title="Team average, last 8 weeks"
          aside={delta !== null && delta !== 0 ? (
            <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", delta > 0 ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300")}>
              {delta > 0 ? <TrendingUp aria-hidden className="size-3.5" /> : <TrendingDown aria-hidden className="size-3.5" />}
              {delta > 0 ? "+" : ""}{delta} vs last week
            </span>
          ) : undefined}
        >
          {known.length === 0 ? (
            <Empty icon={<HeartPulse className="size-5" />} title="Not enough answers yet" line={`An average appears once ${data.minAnswers} people have answered in the same week.`} />
          ) : (
            <>
              <ul className="flex items-end gap-2 sm:gap-3" aria-label="Weekly average">
                {data.history.map((h) => (
                  <li key={h.week} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                    <span className="text-xs font-semibold tabular-nums text-ink">{h.average ?? "–"}</span>
                    <span aria-hidden className="flex h-28 w-full items-end">
                      <span className={cn("w-full rounded-t-lg", h.average ? "bg-brand" : "bg-ink/10")} style={{ height: h.average ? `${Math.max(8, (h.average / 5) * 100)}%` : "6%", opacity: h.average ? opacityOf(h.average) : 1 }} />
                    </span>
                    <span className="w-full truncate text-center text-[11px] text-ink/65">{weekLabel(h.week)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-ink/70">Weeks with fewer than {data.minAnswers} answers stay blank on purpose, so nobody&apos;s single answer can be worked out.</p>
            </>
          )}
        </Panel>
      )}
    </div>
  )
}
