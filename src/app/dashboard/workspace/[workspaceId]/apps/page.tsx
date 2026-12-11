"use client"

import { useMutation, useQuery } from "convex/react"
import Link from "next/link"
import { Check, Lightbulb, Loader, Plus, Smile, HeartPulse, Settings2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { friendlyError } from "@/hooks/use-limit-handler"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { TEAM_APPS } from "@/lib/apps"
import { Plug } from "lucide-react"
import { StarterPacks } from "@/features/apps/starter-packs"

const ICONS = { ideas: Lightbulb, kudos: Smile, pulse: HeartPulse }

// One click to add an app to the workspace. The technical connections (API keys, webhooks) live in Settings, out of the way.
const AppsPage = () => {
  const workspaceId = useWorkspaceId()
  const data = useQuery(api.apps.installed, { workspaceId })
  const set = useMutation(api.apps.setInstalled)
  const toggle = (app: string, on: boolean) => set({ workspaceId, app, on }).then(() => toast.success(on ? "Added. Find it in the left bar." : "Removed")).catch((e) => toast.error(friendlyError(e, "Couldn't do that")))
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={Plug} title="Apps" subtitle="Set up your whole workspace, or add extras, in one click" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6">
          {data === undefined && <Loader className="mx-auto my-12 size-5 animate-spin text-brand" aria-label="Loading" />}
          {data && (
            <>
              {!data.canManage && <p className="rounded-xl bg-cream-deep2 px-4 py-3 text-sm text-ink/75">Only the owner and admins can add apps. Ask one of them if you want something here.</p>}
              {data.fresh && data.isAdmin && <StarterPacks workspaceId={workspaceId} installed={data.apps} isAdmin={data.isAdmin} />}
              <h2 className="-mb-2 text-sm font-semibold text-ink">Extras you can switch on</h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {TEAM_APPS.map((a) => {
                  const Icon = ICONS[a.id]
                  const on = data.apps.includes(a.id)
                  return (
                    <li key={a.id} className="flex flex-col rounded-2xl border border-plum/12 bg-surface p-5">
                      <span aria-hidden className="flex size-11 items-center justify-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
                      <h2 className="mt-3 text-base font-semibold text-ink">{a.name}</h2>
                      <p className="mt-1 text-sm leading-relaxed text-ink/75">{a.tagline}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink/60">{a.detail}</p>
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {on ? (
                          <>
                            <Button asChild className="h-10 bg-brand text-white hover:bg-brand-hover"><Link href={`/dashboard/workspace/${workspaceId}/${a.path}`}><Check aria-hidden className="mr-1.5 size-4" />Open</Link></Button>
                            {data.canManage && <Button type="button" variant="ghost" className="h-10 text-ink/70" onClick={() => toggle(a.id, false)}>Remove</Button>}
                          </>
                        ) : data.canManage ? (
                          <Button type="button" className="h-10 bg-brand text-white hover:bg-brand-hover" onClick={() => toggle(a.id, true)}><Plus aria-hidden className="mr-1.5 size-4" />Add to workspace</Button>
                        ) : <span className="text-xs text-ink/60">Not added yet</span>}
                      </div>
                    </li>
                  )
                })}
              </ul>
              {data.canManage && (
                <p className="flex items-center gap-2 text-xs text-ink/60"><Settings2 aria-hidden className="size-3.5 shrink-0" />Connecting Zapier, Make, GitHub or your own tools? Open <strong className="font-semibold">Settings, then Integrations</strong>.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default AppsPage
