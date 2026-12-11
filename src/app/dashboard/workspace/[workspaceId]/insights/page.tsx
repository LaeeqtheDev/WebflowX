"use client"

import { useCallback, useEffect, useState } from "react"
import { useConvex } from "convex/react"
import { BarChart3, Loader } from "lucide-react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { InsightsView, type InsightsData, RANGES } from "@/features/insights/insights-view"
import { DATA_SAVER_KEY, isDataSaverPref, isLowData } from "@/lib/network"

type Result = FunctionReturnType<typeof api.insights.get>

// Insights reads a lot of rows. Rather than re-running on every new message (a live subscription would), it fetches once,
// then refreshes about once a minute while the tab is open, and slower on a weak connection. Cheaper for you, same picture for them.
const refreshMs = () => {
  let pref: "auto" | "on" | "off" = "auto"
  try { const v = window.localStorage.getItem(DATA_SAVER_KEY); if (isDataSaverPref(v)) pref = v } catch { /* private mode */ }
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection
  return isLowData(conn, pref) ? 300_000 : 60_000
}

const InsightsPage = () => {
  const workspaceId = useWorkspaceId()
  const convex = useConvex()
  const [days, setDays] = useState<(typeof RANGES)[number]>(30)
  const [data, setData] = useState<Result | undefined>(undefined)
  const [at, setAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)

  const load = useCallback(() => convex.query(api.insights.get, { workspaceId, days }).then((r) => { setData(r); setAt(Date.now()); setNow(Date.now()) }).catch(() => {}), [convex, workspaceId, days])

  useEffect(() => {
    void load()
    const id = window.setInterval(() => { if (document.visibilityState === "visible") { void load(); setNow(Date.now()) } }, refreshMs())
    const onVis = () => { if (document.visibilityState === "visible") void load() }
    document.addEventListener("visibilitychange", onVis)
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVis) }
  }, [load])

  const mins = at && now ? Math.max(0, Math.floor((now - at) / 60_000)) : 0
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={BarChart3} title="Insights" subtitle="What your team's activity is telling you" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6">
          {data === undefined && <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />}
          {data === null && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Insights aren&apos;t available here.</p>}
          {data && !data.allowed && <p className="rounded-xl border border-dashed border-plum/15 px-4 py-8 text-center text-sm text-ink/60">Only the owner and admins can see Insights.</p>}
          {data && data.allowed && <InsightsView data={data as InsightsData} days={days} onDays={setDays} updatedLabel={mins < 1 ? "Updated just now" : `Updated ${mins} min ago`} />}
        </div>
      </div>
    </div>
  )
}

export default InsightsPage
