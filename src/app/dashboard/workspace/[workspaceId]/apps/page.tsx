"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import Link from "next/link"
import { CalendarDays, ChevronRight, GitBranch, KeyRound, Plug, Send, Webhook, Workflow } from "lucide-react"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { usePermissions } from "@/hooks/use-permissions"
import { PageHeader } from "@/components/app/page-header"
import { EmailInboxes } from "@/features/inbox/email-inboxes"
import { IntegrationsPanel } from "@/features/integrations/integrations-panel"
import { APPS, type AppCard } from "@/lib/apps"
import { cn } from "@/lib/utils"

const ICONS: Record<string, typeof Workflow> = { zapier: Workflow, make: Workflow, github: GitBranch, alerts: Webhook, webhooks: Send, calendar: CalendarDays }

const Card = ({ app, workspaceId, admin }: { app: AppCard; workspaceId: string; admin: boolean }) => {
  const [open, setOpen] = useState(false)
  const Icon = ICONS[app.id] ?? KeyRound
  return (
    <li className="flex flex-col rounded-2xl border border-plum/12 bg-surface p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"><Icon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">{app.name}
            <span className="rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-ink/60 ring-1 ring-plum/12">{app.plan}</span>
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink/65">{app.tagline}</p>
        </div>
      </div>
      {/* the steps open in a window, so the cards never move around */}
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="mt-3 flex h-9 items-center gap-1.5 self-start rounded-lg px-2 text-xs font-medium text-brand hover:bg-brand/10">
        How to connect <ChevronRight aria-hidden className="size-3.5" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
          <DialogTitle>{app.name}</DialogTitle>
          <DialogDescription className="text-xs text-ink/65">{app.tagline}</DialogDescription>
          <div className="flex flex-col gap-3 text-sm leading-relaxed text-ink/80">
            <ol className="flex list-decimal flex-col gap-1.5 pl-5">{app.steps.map((s) => <li key={s}>{s.replace(/ below\.$/, " in Your connections at the bottom of this page.")}</li>)}</ol>
            {app.recipes && (
              <div>
                <p className="font-semibold text-ink">Ideas to try</p>
                <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5">{app.recipes.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            )}
            {app.note && <p className="text-xs text-ink/60">{app.note}</p>}
            {app.uses === "calendar"
              ? <Link href={`/dashboard/workspace/${workspaceId}/calendar`} className="self-start font-medium text-brand hover:underline">Open Calendar</Link>
              : !admin && <p className="text-xs text-ink/60">Ask an owner or admin to set this up.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </li>
  )
}

// A friendly front door to what people can connect. The tools that do the work (API keys, webhooks, GitHub) sit below the cards.
const AppsPage = () => {
  const workspaceId = useWorkspaceId()
  const perms = usePermissions()
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={Plug} title="Apps" subtitle="Connect WebflowX to the tools you already use" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
          {perms.isAdmin && <EmailInboxes workspaceId={workspaceId} />}
          <h2 className="-mb-3 text-sm font-semibold text-ink">Connect other tools</h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{APPS.map((a) => <Card key={a.id} app={a} workspaceId={workspaceId} admin={perms.isAdmin} />)}</ul>
          <p className="text-xs text-ink/60">Need an app that isn&apos;t here? Anything that can send a web request works with the tools below, and we add the most-asked-for apps first. Email <a className="text-brand hover:underline" href="mailto:support@northfoundry.co?subject=App%20request">support@northfoundry.co</a>.</p>
          {perms.isAdmin ? (
            <section aria-labelledby="conn-h" className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
              <h2 id="conn-h" className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-tight text-ink"><KeyRound className="size-4 text-brand" aria-hidden="true" />Your connections <span className="text-xs font-normal text-ink/60">(for people who set up automations)</span></h2>
              <IntegrationsPanel workspaceId={workspaceId} />
            </section>
          ) : (
            <p className="rounded-xl border border-dashed border-plum/15 px-4 py-6 text-center text-sm text-ink/60">Only the owner and admins can create connections.</p>
          )}
        </div>
      </div>
    </div>
  )
}

export default AppsPage
