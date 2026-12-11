"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { Copy, Loader, Mail, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { friendlyError } from "@/hooks/use-limit-handler"
import { useGetChannels } from "@/features/channels/api/use-get-channels"

const field = "h-10 rounded-lg border border-plum/15 bg-surface px-3 text-sm text-ink"

const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success("Copied") } catch { toast.error("Couldn't copy. Select it and copy by hand.") }
}

// Forward an email to a workspace address and it becomes a task or a channel post.
export const EmailInboxes = ({ workspaceId }: { workspaceId: Id<"workspaces"> }) => {
    const data = useQuery(api.inbox.list, { workspaceId })
    const { data: channels } = useGetChannels({ workspaceId })
    const create = useMutation(api.inbox.create)
    const setEnabled = useMutation(api.inbox.setEnabled)
    const remove = useMutation(api.inbox.remove)
    const [name, setName] = useState("")
    const [mode, setMode] = useState<"task" | "channel">("task")
    const [channelId, setChannelId] = useState("")
    const [senders, setSenders] = useState("")
    const [busy, setBusy] = useState(false)
    const [more, setMore] = useState(false)

    // Not switched on for this site yet: show nothing rather than a setup puzzle
    if (!data || !data.ready) return null
    const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast.error(friendlyError(e, "Couldn't do that")))
    const submit = async () => {
        setBusy(true)
        try {
            await create({ workspaceId, name, mode, channelId: mode === "channel" && channelId ? (channelId as Id<"channels">) : undefined, allowedSenders: senders.split(/[\s,]+/).filter(Boolean) })
            setName(""); setSenders(""); setMore(false)
        } catch (e) { toast.error(friendlyError(e, "Couldn't create the inbox")) } finally { setBusy(false) }
    }

    return (
        <section aria-labelledby="inbox-h" className="rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5">
            <h2 id="inbox-h" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink"><Mail className="size-4 text-brand" aria-hidden="true" />Email to task</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink/65">Get an email address for your team. Anything sent or forwarded to it becomes a task. Press the button, copy the address, done.</p>
            {!data.allowed ? (
                <p className="mt-3 text-sm text-ink/70">Email inboxes come with the Startup plan and above.</p>
            ) : (
                <>
                    <ul className="mt-3 flex flex-col gap-2">
                        {data.inboxes.map((b) => (
                            <li key={b._id} className="flex flex-col gap-2 rounded-xl border border-plum/10 p-3 text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="font-medium text-ink">{b.name} <span className="text-xs font-normal text-ink/60">{b.mode === "task" ? "makes tasks" : `posts in #${b.channelName ?? "channel"}`}{b.enabled ? "" : " (paused)"}</span></p>
                                    <div className="flex gap-1">
                                        <Button type="button" variant="ghost" size="sm" className="h-9 text-xs" onClick={() => run(() => setEnabled({ id: b._id, enabled: !b.enabled }))}>{b.enabled ? "Pause" : "Resume"}</Button>
                                        <button type="button" aria-label={`Delete ${b.name}`} onClick={() => run(() => remove({ id: b._id }))} className="flex size-9 items-center justify-center rounded-lg text-ink/60 hover:bg-cream-deep2"><Trash2 className="size-4" /></button>
                                    </div>
                                </div>
                                {b.address && (
                                    <button type="button" onClick={() => copy(b.address!)} className="flex items-center gap-2 self-start break-all rounded-lg bg-cream-deep2 px-2.5 py-1.5 text-left text-xs text-ink"><Copy aria-hidden className="size-3.5 shrink-0" />{b.address}</button>
                                )}
                                <p className="text-xs text-ink/60">{b.allowedSenders.length ? `Only from: ${b.allowedSenders.join(", ")}` : "Anyone who has the address can send to it"}</p>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {data.inboxes.length === 0 && (
                            <Button type="button" disabled={busy} className="h-10 bg-brand text-white hover:bg-brand-hover" onClick={() => { setName("Tasks"); setMode("task"); setSenders(""); setBusy(true); create({ workspaceId, name: "Tasks", mode: "task" }).catch((e) => toast.error(friendlyError(e, "Couldn't create the inbox"))).finally(() => setBusy(false)) }}>
                                {busy && <Loader className="mr-2 size-4 animate-spin" />}Get my email address
                            </Button>
                        )}
                        <Button type="button" variant="outline" className="h-10" onClick={() => setMore(true)}>{data.inboxes.length === 0 ? "More choices" : "Add another"}</Button>
                    </div>
                    <Dialog open={more} onOpenChange={setMore}><DialogContent className="max-w-md"><DialogTitle>New email address</DialogTitle><DialogDescription className="sr-only">Choose what happens to mail sent to this address</DialogDescription>
                    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                        <label className="flex flex-col gap-1 text-xs font-medium text-ink">Name
                            <input className={field} value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} placeholder="Customer requests" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-medium text-ink">What it does
                            <select className={field} value={mode} onChange={(e) => setMode(e.target.value as "task" | "channel")}>
                                <option value="task">Make a task</option>
                                <option value="channel">Post in a channel</option>
                            </select>
                        </label>
                        {mode === "channel" && (
                            <label className="flex flex-col gap-1 text-xs font-medium text-ink">Channel
                                <select className={field} value={channelId} required onChange={(e) => setChannelId(e.target.value)}>
                                    <option value="">Pick a channel</option>
                                    {(channels ?? []).map((c) => <option key={c._id} value={c._id}>#{c.name}</option>)}
                                </select>
                            </label>
                        )}
                        <label className="flex flex-col gap-1 text-xs font-medium text-ink sm:col-span-2">Only accept mail from (optional)
                            <input className={field} value={senders} onChange={(e) => setSenders(e.target.value)} placeholder="ava@example.com, @mycompany.com" />
                        </label>
                        <Button type="submit" disabled={busy} className="h-10 bg-brand text-white hover:bg-brand-hover sm:col-span-2 sm:w-fit">{busy && <Loader className="mr-2 size-4 animate-spin" />}Create address</Button>
                    </form></DialogContent></Dialog>
                </>
            )}
        </section>
    )
}
