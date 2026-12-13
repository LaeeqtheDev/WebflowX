"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { AlertTriangle, Check, Clock, Download, HardDriveDownload, Loader, ShieldCheck, Users } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Switch } from "@/features/agents/agents-panel"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"

const when = (t: number | null) => {
    if (!t) return "Never"
    const days = Math.floor((Date.now() - t) / 86_400_000)
    if (days === 0) return "Today"
    if (days === 1) return "Yesterday"
    if (days < 30) return `${days} days ago`
    return new Date(t).toLocaleDateString()
}
const size = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`)
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

const Panel = ({ title, line, children }: { title: string; line?: string; children: React.ReactNode }) => (
    <section className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {line && <p className="mt-1 text-xs leading-relaxed text-ink/70">{line}</p>}
        <div className="mt-4">{children}</div>
    </section>
)

const Stat = ({ label, value, warn }: { label: string; value: number | string; warn?: boolean }) => (
    <div className={cn("rounded-xl px-3 py-2", warn ? "bg-amber-500/12" : "bg-cream-deep2")}>
        <p className={cn("text-lg font-semibold tabular-nums", warn ? "text-amber-700 dark:text-amber-300" : "text-ink")}>{value}</p>
        <p className="mt-0.5 text-[11px] font-medium text-ink/70">{label}</p>
    </div>
)

export const ReportsPanel = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
    const accessReport = useQuery(api.reports.access, { workspaceId })
    const [days, setDays] = useState(30)
    const activity = useQuery(api.reports.activity, { workspaceId, days })
    const backups = useQuery(api.reports.backups, { workspaceId })
    const setAuto = useMutation(api.reports.setAutoBackup)
    const now = useMutation(api.reports.backupNow)
    const [busy, setBusy] = useState(false)

    if (accessReport === undefined) return <Loader aria-label="Loading" className="mx-auto my-10 size-5 animate-spin text-brand" />
    if (accessReport === null) return <p className="text-sm text-ink/70">Only the owner and admins can see reports.</p>

    const downloadAccess = () => {
        const head = ["Name", "Email", "Role", "Custom role", "Two-step on", "Joined", "Last seen", "Can do"]
        const lines = accessReport.rows.map((r) => [
            r.name, r.email ?? "", r.role, r.customRole ?? "", r.twoFactor ? "yes" : "no",
            new Date(r.joined).toISOString().slice(0, 10), r.lastSeen ? new Date(r.lastSeen).toISOString().slice(0, 10) : "never",
            r.permissions.join(" "),
        ].map((c) => csvCell(String(c))).join(","))
        const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" })
        const a = document.createElement("a")
        a.href = URL.createObjectURL(blob)
        a.download = `who-has-access-${new Date().toISOString().slice(0, 10)}.csv`
        a.click()
        URL.revokeObjectURL(a.href)
    }

    return (
        <div className="flex flex-col gap-5">
            <Panel title="Who has access" line="Everyone in this workspace, what they are allowed to do, and when they were last here.">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Stat label="People" value={accessReport.summary.people} />
                    <Stat label="Guests" value={accessReport.summary.guests} />
                    <Stat label="Owner and admins" value={accessReport.summary.admins} />
                    <Stat label="No two-step" value={accessReport.summary.withoutTwoFactor} warn={accessReport.summary.withoutTwoFactor > 0 && !accessReport.summary.require2fa} />
                    <Stat label="Quiet 30 days" value={accessReport.summary.dormant} warn={accessReport.summary.dormant > 0} />
                </div>
                {accessReport.summary.dormant > 0 && (
                    <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink/75">
                        <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                        {accessReport.summary.dormant} {accessReport.summary.dormant === 1 ? "person has" : "people have"} access but haven&apos;t opened the app in a month. Worth removing anyone who has left.
                    </p>
                )}
                <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[34rem] text-left text-sm">
                        <thead>
                            <tr className="border-b border-plum/10 text-xs font-medium text-ink/70">
                                <th scope="col" className="py-2 pr-3">Person</th>
                                <th scope="col" className="py-2 pr-3">Role</th>
                                <th scope="col" className="py-2 pr-3">Two-step</th>
                                <th scope="col" className="py-2 pr-3">Last seen</th>
                                <th scope="col" className="py-2">Can do</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-plum/8">
                            {accessReport.rows.map((r) => (
                                <tr key={r.memberId}>
                                    <td className="py-2 pr-3">
                                        <span className="font-medium text-ink">{r.name}</span>
                                        {r.email && <span className="block text-xs text-ink/65">{r.email}</span>}
                                    </td>
                                    <td className="py-2 pr-3 capitalize text-ink/85">{r.customRole ?? r.role}</td>
                                    <td className="py-2 pr-3">
                                        {r.twoFactor
                                            ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"><ShieldCheck aria-hidden className="size-3.5" />On</span>
                                            : <span className="text-xs text-ink/65">Off</span>}
                                    </td>
                                    <td className="py-2 pr-3 text-xs text-ink/75">{when(r.lastSeen)}</td>
                                    <td className="py-2 text-xs text-ink/70">{r.role === "owner" || r.role === "admin" ? "Everything" : `${r.permissions.length} things`}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <Button type="button" variant="outline" size="sm" className="mt-4 h-9 gap-1.5" onClick={downloadAccess}>
                    <Download aria-hidden className="size-4" />Download as a spreadsheet
                </Button>
            </Panel>

            <Panel title="What has been changing" line="Admin actions in this workspace, grouped so you can see where the activity is.">
                <div className="flex flex-wrap gap-1.5">
                    {[7, 30, 90].map((d) => (
                        <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
                            className={cn("rounded-full px-3 py-1 text-xs font-medium transition", days === d ? "bg-ink text-cream-soft" : "bg-cream-deep2 text-ink/75 hover:bg-cream-deep")}>
                            {d} days
                        </button>
                    ))}
                </div>
                {activity === undefined ? <Loader aria-label="Loading" className="my-6 size-5 animate-spin text-brand" /> : activity === null ? null : activity.total === 0 ? (
                    <p className="mt-4 text-sm text-ink/70">Nothing changed in the last {activity.days} days.</p>
                ) : (
                    <>
                        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                            {activity.groups.filter((g) => g.count > 0).map((g) => (
                                <li key={g.key} className="flex items-center justify-between rounded-xl bg-cream-deep2 px-3 py-2 text-sm">
                                    <span className="text-ink/80">{g.label}</span>
                                    <span className="font-semibold tabular-nums text-ink">{g.count}</span>
                                </li>
                            ))}
                        </ul>
                        {activity.top.length > 0 && (
                            <p className="mt-3 text-xs text-ink/70">Most changes by: {activity.top.map((t) => `${t.name} (${t.count})`).join(", ")}.</p>
                        )}
                        <ul className="mt-4 divide-y divide-plum/8 text-sm">
                            {activity.recent.slice(0, 10).map((r, i) => (
                                <li key={i} className="flex flex-wrap items-baseline gap-x-2 py-2">
                                    <span className="font-medium text-ink">{r.by}</span>
                                    <span className="text-ink/75">{r.detail ?? r.action}</span>
                                    <span className="ml-auto text-xs text-ink/65">{when(r.at)}</span>
                                </li>
                            ))}
                        </ul>
                        {activity.capped && <p className="mt-2 text-xs text-ink/65">Showing the most recent 1,000 entries.</p>}
                    </>
                )}
            </Panel>

            {backups !== null && backups !== undefined && (
                <Panel title="Automatic backup" line="A copy of the workspace on the 1st of each month, keeping the last three. Only you, the owner, can see or download them.">
                    <div className="flex flex-wrap items-center gap-3">
                        <Switch on={backups.on} label="Monthly backup" disabled={busy}
                            onChange={(on) => { setBusy(true); setAuto({ workspaceId, on }).then(() => toast.success(on ? "Monthly backup is on" : "Monthly backup is off")).catch((e) => toast.error(friendlyError(e, "Couldn't change that"))).finally(() => setBusy(false)) }} />
                        <span className="text-sm text-ink/80">{backups.on ? "On, on the 1st of each month" : "Off"}</span>
                        <Button type="button" variant="outline" size="sm" disabled={busy} className="ml-auto h-9 gap-1.5"
                            onClick={() => { setBusy(true); now({ workspaceId }).then(() => toast.success("Taking a copy now. It appears here in a moment.")).catch((e) => toast.error(friendlyError(e, "Couldn't start that"))).finally(() => setBusy(false)) }}>
                            <HardDriveDownload aria-hidden className="size-4" />Take one now
                        </Button>
                    </div>
                    {backups.rows.length === 0 ? (
                        <p className="mt-4 text-sm text-ink/70">No copies yet. Switch it on, or take one now to see what goes into it.</p>
                    ) : (
                        <ul className="mt-4 divide-y divide-plum/8 text-sm">
                            {backups.rows.map((b) => (
                                <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                                    <Clock aria-hidden className="size-4 shrink-0 text-ink/60" />
                                    <span className="font-medium text-ink">{new Date(b.at).toLocaleString()}</span>
                                    <span className="text-xs text-ink/70">{size(b.bytes)} · {b.counts.messages} messages, {b.counts.tasks} tasks, {b.counts.channels} channels</span>
                                    {b.partial
                                        ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">Partial</span>
                                        : <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"><Check aria-hidden className="size-3" />Complete</span>}
                                    {b.url && <a href={b.url} download className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-orange-ink underline-offset-4 hover:underline"><Download aria-hidden className="size-3.5" />Download</a>}
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink/70">
                        <Users aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                        A backup holds members, channels, tasks and channel messages. Direct messages, files and documents are not in it, so use the full export in Settings for everything.
                    </p>
                </Panel>
            )}
        </div>
    )
}
