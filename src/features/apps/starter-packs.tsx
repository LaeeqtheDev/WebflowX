"use client"

import { useState } from "react"
import { useConvex, useMutation } from "convex/react"
import { Check, Hash, ListChecks, Loader, NotebookText, Sparkles, Workflow } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { errorMessage } from "@/lib/error-message"
import { parseLimitError } from "@/lib/plans"
import { PACKS, packCount, type Pack } from "@/lib/packs"
import { TEAM_APPS } from "@/lib/apps"

const appName = (id: string) => TEAM_APPS.find((a) => a.id === id)?.name ?? id

export const StarterPacks = ({ workspaceId, installed, isAdmin }: { workspaceId: Id<"workspaces">; installed: string[]; isAdmin: boolean }) => {
  const convex = useConvex()
  const createChannel = useMutation(api.channels.create)
  const createTask = useMutation(api.tasks.create)
  const createNote = useMutation(api.notes.create)
  const saveRule = useMutation(api.rules.save)
  const setApp = useMutation(api.apps.setInstalled)
  const [open, setOpen] = useState<Pack | null>(null)
  const [busy, setBusy] = useState(false)

  const apply = async (pack: Pack) => {
    setBusy(true)
    const done = { channels: 0, tasks: 0, rules: 0, apps: 0 }
    const skipped: string[] = []
    try {
      // Everything below only ADDS. Nothing in the workspace is renamed, moved or deleted,
      // and anything with the same name is left alone so applying twice changes nothing.
      for (const c of pack.channels) {
        try { await createChannel({ name: c, workspaceId }); done.channels++ } catch (e) {
          const msg = errorMessage(e)
          if (/already exists/i.test(msg)) continue
          if (parseLimitError(msg)) { skipped.push("some channels (plan limit)"); break }
        }
      }
      const [existingTasks, existingNotes] = await Promise.all([
        convex.query(api.tasks.get, { workspaceId }).catch(() => []),
        convex.query(api.notes.get, { workspaceId, type: "workspace" }).catch(() => []),
      ])
      const haveTask = new Set(existingTasks.map((t) => t.title.trim().toLowerCase()))
      for (const t of pack.tasks) {
        if (haveTask.has(t.title.trim().toLowerCase())) continue
        try { await createTask({ workspaceId, title: t.title, status: t.status, priority: t.priority }); done.tasks++ } catch { skipped.push("some to-dos") }
      }
      if (!existingNotes.some((n) => n.title.trim().toLowerCase() === pack.note.title.trim().toLowerCase())) {
        try { await createNote({ workspaceId, title: pack.note.title, body: pack.note.body, type: "workspace" }) } catch { skipped.push("the note") }
      }
      for (const a of pack.apps) { if (!installed.includes(a)) { try { await setApp({ workspaceId, app: a, on: true }); done.apps++ } catch { skipped.push("some apps") } } }
      const [channels, existing] = await Promise.all([convex.query(api.channels.get, { workspaceId }), convex.query(api.rules.list, { workspaceId })])
      const have = new Set((existing?.rules ?? []).map((r) => r.name))
      const target = channels.find((c) => pack.channels.includes(c.name) && !c.isPrivate) ?? channels.find((c) => !c.isPrivate)
      for (const r of pack.rules) {
        if (have.has(r.name) || (r.action === "post" && !target)) continue
        try { await saveRule({ workspaceId, name: r.name, trigger: r.trigger, action: r.action, channelId: r.action === "post" ? target?._id : undefined, text: r.text, enabled: true }); done.rules++ } catch { skipped.push("the rules") }
      }
      const bits = [done.channels && `${done.channels} channels`, done.tasks && `${done.tasks} to-dos`, done.rules && `${done.rules} rules`, done.apps && `${done.apps} apps`].filter(Boolean).join(", ")
      toast.success(bits ? `Done. Added ${bits}.` : "Everything from this pack was already here, so nothing changed.")
      if (skipped.length) toast.message(`Couldn't add ${[...new Set(skipped)].join(" and ")}. Nothing was removed.`)
      setOpen(null)
    } finally { setBusy(false) }
  }

  return (
    <section aria-labelledby="packs-h">
      <div className="flex items-center gap-2">
        <Sparkles aria-hidden className="size-4 text-brand" />
        <h2 id="packs-h" className="text-sm font-semibold text-ink">Finish setting up this workspace</h2>
      </div>
      <p className="mt-1 text-sm text-ink/70">Your workspace is still empty, so pick the one that sounds like your team. It only <strong className="font-semibold">adds</strong> channels, first to-dos, a note, ready rules and the right apps. Nothing is ever renamed or deleted, and anything you already have is left alone.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PACKS.map((p) => {
          const n = packCount(p)
          return (
            <li key={p.key}>
              <button type="button" disabled={!isAdmin} onClick={() => setOpen(p)}
                className="group flex h-full w-full flex-col rounded-2xl border border-plum/12 bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_8px_24px_-12px_rgba(20,12,40,.25)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0">
                <span className="text-sm font-semibold text-ink">{p.name}</span>
                <span className="mt-0.5 text-xs text-ink/60">{p.audience}</span>
                <span className="mt-2 flex-1 text-sm leading-relaxed text-ink/75">{p.blurb}</span>
                <span className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-medium text-ink/65">
                  {[`${n.channels} channels`, `${n.tasks} to-dos`, `${n.rules} rules`, `${n.apps} apps`].map((x) => <span key={x} className="rounded-full bg-cream-deep2 px-2 py-0.5">{x}</span>)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <Dialog open={!!open} onOpenChange={(v) => !v && !busy && setOpen(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.name}</DialogTitle>
                <DialogDescription>This is exactly what gets added. Nothing is deleted or renamed, and anything you already have is skipped.</DialogDescription>
              </DialogHeader>
              <ul className="space-y-3 text-sm text-ink/85">
                <li className="flex gap-2"><Hash aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" /><span>Channels: {open.channels.map((c) => `#${c}`).join(", ")}</span></li>
                <li className="flex gap-2"><ListChecks aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" /><span>To-dos: {open.tasks.map((t) => t.title).join("; ")}</span></li>
                <li className="flex gap-2"><NotebookText aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" /><span>Note: {open.note.title}</span></li>
                <li className="flex gap-2"><Workflow aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" /><span>Rules: {open.rules.map((r) => r.name).join(", ")}</span></li>
                <li className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" /><span>Apps: {open.apps.map(appName).join(", ")}</span></li>
              </ul>
              <Button type="button" disabled={busy} className="h-11 w-full bg-brand text-white hover:bg-brand-hover" onClick={() => apply(open)}>
                {busy ? <><Loader aria-hidden className="mr-2 size-4 animate-spin" />Setting up...</> : "Set it all up"}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
