"use client"

import { useMutation, useQuery } from "convex/react"
import { Loader } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"

const FACES = [
  { n: 1, face: "😞", label: "Rough" },
  { n: 2, face: "😕", label: "Not great" },
  { n: 3, face: "😐", label: "Okay" },
  { n: 4, face: "🙂", label: "Good" },
  { n: 5, face: "😄", label: "Great" },
]

export const TeamPulse = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
  const data = useQuery(api.teamApps.pulseGet, { workspaceId })
  const submit = useMutation(api.teamApps.pulseSubmit)
  if (data === undefined) return <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />
  if (data === null) return <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">This app isn&apos;t added yet. An admin can add it from Apps.</p>
  const known = data.history.filter((h) => h.average !== null)
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-plum/12 bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">How was your week so far?</h2>
        <p className="mt-1 text-xs text-ink/65">Takes 10 seconds. Only the team&apos;s average is ever shown, and only once at least {data.minAnswers} people have answered.</p>
        <div role="radiogroup" aria-label="How was your week" className="mt-4 grid grid-cols-5 gap-2 sm:max-w-md">
          {FACES.map((f) => (
            <button key={f.n} type="button" role="radio" aria-checked={data.mine === f.n} aria-label={f.label} onClick={() => submit({ workspaceId, score: f.n }).then(() => toast.success("Thanks, saved")).catch((e) => toast.error(friendlyError(e, "Couldn't save")))}
              className={cn("flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl border text-2xl", data.mine === f.n ? "border-brand bg-brand/10" : "border-plum/15 hover:bg-cream-deep2")}>
              <span aria-hidden>{f.face}</span><span className="text-[10px] text-ink/65">{f.label}</span>
            </button>
          ))}
        </div>
        {data.mine && <p className="mt-3 text-xs text-ink/65">You can change your answer until the week ends.</p>}
      </section>
      {data.canSee && (
        <section className="rounded-2xl border border-plum/12 bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">Team average, last 8 weeks</h2>
          {known.length === 0 ? <p className="mt-3 text-sm text-ink/65">Not enough answers yet. Averages appear once {data.minAnswers} people have answered in a week.</p> : (
            <ul className="mt-4 grid grid-cols-8 items-end gap-2" aria-label="Weekly average">
              {data.history.map((h) => (
                <li key={h.week} className="flex flex-col items-center gap-1 text-[10px] text-ink/65">
                  <span className="font-semibold text-ink tabular-nums">{h.average ?? "–"}</span>
                  <span aria-hidden className="w-full rounded-t bg-brand/80" style={{ height: `${h.average ? (h.average / 5) * 90 : 3}px`, opacity: h.average ? 1 : 0.2 }} />
                  <span>{h.week.slice(5)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
