"use client"
import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { Loader, Plus, Sparkles, Trash2, Workflow } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { useLimitHandler } from "@/hooks/use-limit-handler"
import { Switch } from "./agents-panel"

type Trigger = "task.created" | "task.completed" | "member.joined" | "meeting.ended"
type Action = "post" | "task"
type Draft = { name: string; trigger: Trigger; action: Action; text: string }

export const TRIGGER_LABEL: Record<Trigger, string> = {
    "task.created": "a task is created", "task.completed": "a task is completed", "member.joined": "someone joins the workspace", "meeting.ended": "a meeting ends",
}
// the words a rule can use, per trigger
const WORDS: Record<Trigger, string[]> = { "task.created": ["{task}", "{person}"], "task.completed": ["{task}", "{person}"], "member.joined": ["{member}"], "meeting.ended": ["{meeting}"] }

// Ready-made rules: one click to add, then they can be edited like any other rule.
export const RECIPES: (Draft & { blurb: string })[] = [
    { name: "Celebrate finished tasks", blurb: "Cheer when someone completes a task.", trigger: "task.completed", action: "post", text: "{person} finished: {task}" },
    { name: "Welcome new people", blurb: "Say hello when someone joins.", trigger: "member.joined", action: "post", text: "Welcome, {member}! Say hi and tell us what you're working on." },
    { name: "Recap after every meeting", blurb: "Add a to-do to send the recap.", trigger: "meeting.ended", action: "task", text: "Send the recap for {meeting}" },
    { name: "Announce new tasks", blurb: "Post every new task in a channel.", trigger: "task.created", action: "post", text: "New task from {person}: {task}" },
    { name: "Meeting ended notice", blurb: "Tell a channel when a meeting is over.", trigger: "meeting.ended", action: "post", text: "{meeting} has ended. Check the summary for next steps." },
]

type RuleRow = { _id: string; name: string; trigger: string; action: Action; text: string; enabled: boolean; channelId: string | null; channelName: string | null }
type Channel = { _id: string; name: string; isPrivate?: boolean }

export const RulesView = ({ rules, admin, limit, channels, onSave, onToggle, onRemove }: {
    rules: RuleRow[]; admin: boolean; limit: number; channels: Channel[]
    onSave: (d: Draft & { channelId?: string }) => Promise<unknown>
    onToggle: (id: string, on: boolean) => Promise<unknown>
    onRemove: (id: string) => Promise<unknown>
}) => {
    const publicChannels = channels.filter((c) => !c.isPrivate)
    const [draft, setDraft] = useState<(Draft & { channelId: string }) | null>(null)
    const [busy, setBusy] = useState(false)
    const channelFallback = publicChannels[0]?._id ?? ""
    const run = async (fn: () => Promise<unknown>) => {
        setBusy(true)
        try { await fn() } finally { setBusy(false) }
    }
    const submit = () => {
        if (!draft || busy) return
        return run(async () => { if (await onSave({ ...draft, channelId: draft.action === "post" ? draft.channelId : undefined })) setDraft(null) })
    }
    // A rule name has to be unique, so a ready-made one that is already here can't be added again.
    const taken = new Set(rules.map((r) => r.name.trim().toLowerCase()))
    const startFrom = (r: Draft) => setDraft({ ...r, channelId: channelFallback })

    return (
        <section aria-labelledby="rules-h" className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Workflow className="size-4 text-brand" aria-hidden="true" />
                    <h2 id="rules-h" className="text-sm font-semibold tracking-tight text-ink">Your rules</h2>
                    {limit !== -1 && <span className="text-xs text-ink/60">{rules.length} of {limit}</span>}
                </div>
                {admin && !draft && <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5" onClick={() => startFrom({ name: "", trigger: "task.completed", action: "post", text: "" })}><Plus className="size-4" />New rule</Button>}
            </div>
            <p className="mt-1 text-xs text-ink/60">{admin ? "When something happens, WebflowX posts a message or adds a task for you. Rules never trigger other rules." : "Only the owner and admins can change these."}</p>

            {draft && admin && (
                <form className="mt-4 flex flex-col gap-3 rounded-xl border border-plum/12 bg-cream-soft p-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink">Name
                        <input value={draft.name} maxLength={80} required onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-9 rounded-lg border border-plum/15 bg-surface px-2 text-sm font-normal" placeholder="Celebrate finished tasks" />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs font-medium text-ink">When
                            <select value={draft.trigger} onChange={(e) => setDraft({ ...draft, trigger: e.target.value as Trigger })} className="h-9 rounded-lg border border-plum/15 bg-surface px-2 text-sm font-normal">
                                {(Object.keys(TRIGGER_LABEL) as Trigger[]).map((t) => <option key={t} value={t}>{TRIGGER_LABEL[t]}</option>)}
                            </select>
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-medium text-ink">Then
                            <select value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value as Action })} className="h-9 rounded-lg border border-plum/15 bg-surface px-2 text-sm font-normal">
                                <option value="post">post a message in a channel</option>
                                <option value="task">add a task</option>
                            </select>
                        </label>
                    </div>
                    {draft.action === "post" && (
                        <label className="flex flex-col gap-1 text-xs font-medium text-ink">Channel
                            <select value={draft.channelId} required onChange={(e) => setDraft({ ...draft, channelId: e.target.value })} className="h-9 rounded-lg border border-plum/15 bg-surface px-2 text-sm font-normal">
                                <option value="">Choose a channel</option>
                                {publicChannels.map((c) => <option key={c._id} value={c._id}># {c.name}</option>)}
                            </select>
                        </label>
                    )}
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink">{draft.action === "post" ? "Message" : "Task title"}
                        <textarea value={draft.text} rows={2} maxLength={500} required onChange={(e) => setDraft({ ...draft, text: e.target.value })} className="rounded-lg border border-plum/15 bg-surface px-2 py-1.5 text-sm font-normal" />
                    </label>
                    <p className="text-[11px] text-ink/60">You can use {WORDS[draft.trigger].join(" and ")} to fill in what happened.</p>
                    <div className="flex gap-2">
                        <Button type="submit" size="sm" disabled={busy} className="h-9">{busy && <Loader className="mr-2 size-4 animate-spin" />}Save rule</Button>
                        <Button type="button" size="sm" variant="outline" className="h-9" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
                    </div>
                </form>
            )}

            {rules.length === 0 && !draft ? (
                <p className="mt-4 rounded-xl border border-dashed border-plum/15 px-4 py-6 text-center text-sm text-ink/60">No rules yet. Start from a ready-made one below.</p>
            ) : (
                <ul className="mt-4 flex flex-col divide-y divide-plum/10">
                    {rules.map((r) => (
                        <li key={r._id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-ink">{r.name}</p>
                                <p className="mt-0.5 text-xs leading-relaxed text-ink/60">
                                    When {TRIGGER_LABEL[r.trigger as Trigger] ?? r.trigger}, {r.action === "post" ? `post in #${r.channelName ?? "a channel"}` : "add a task"}: &ldquo;{r.text}&rdquo;
                                </p>
                            </div>
                            {admin && (
                                <div className="flex items-center gap-2">
                                    <Switch on={r.enabled} label={r.name} disabled={busy} onChange={(on) => void run(() => onToggle(r._id, on))} />
                                    <button type="button" aria-label={`Delete ${r.name}`} disabled={busy} onClick={() => void run(() => onRemove(r._id))} className="flex size-9 items-center justify-center rounded-lg text-ink/60 hover:bg-red-50 hover:text-red-700"><Trash2 className="size-4" /></button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {admin && (
                <div className="mt-5 border-t border-plum/10 pt-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Sparkles className="size-3.5 text-brand" aria-hidden="true" />Ready-made rules</p>
                    <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                        {RECIPES.map((r) => {
                            const added = taken.has(r.name.trim().toLowerCase())
                            return (
                                <li key={r.name}>
                                    <button type="button" disabled={added || busy} onClick={() => startFrom(r)}
                                        className="flex h-full w-full flex-col items-start rounded-xl border border-plum/12 px-3 py-2.5 text-left hover:border-brand/40 hover:bg-cream-soft disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-plum/12 disabled:hover:bg-transparent">
                                        <span className="flex w-full items-center gap-2 text-sm font-medium text-ink">
                                            {r.name}
                                            {added && <span className="ml-auto rounded-full bg-cream-deep2 px-2 py-0.5 text-[11px] font-semibold text-ink/70">Added</span>}
                                        </span>
                                        <span className="text-xs text-ink/60">{added ? "Already in your rules above." : r.blurb}</span>
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                </div>
            )}
        </section>
    )
}

export const RulesPanel = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
    const data = useQuery(api.rules.list, { workspaceId })
    const channels = useQuery(api.channels.get, { workspaceId })
    const save = useMutation(api.rules.save)
    const setEnabled = useMutation(api.rules.setEnabled)
    const remove = useMutation(api.rules.remove)
    const { handleLimitError } = useLimitHandler()
    if (!data) return null
    const guard = async (fn: () => Promise<unknown>, fallback: string) => {
        try { await fn(); return true } catch (e) { handleLimitError(e, fallback); return false }
    }
    return (
        <RulesView rules={data.rules} admin={data.admin} limit={data.limit} channels={channels ?? []}
            onSave={(d) => guard(() => save({ workspaceId, name: d.name, trigger: d.trigger, action: d.action, text: d.text, enabled: true, channelId: d.channelId as Id<"channels"> | undefined }), "Couldn't save that rule")}
            onToggle={(id, enabled) => guard(() => setEnabled({ id: id as Id<"automationRules">, enabled }), "Couldn't change that rule")}
            onRemove={(id) => guard(() => remove({ id: id as Id<"automationRules"> }), "Couldn't delete that rule")} />
    )
}
