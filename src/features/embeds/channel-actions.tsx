"use client"

import { useState } from "react"
import { useMutation } from "convex/react"
import { BarChart3, Loader, Megaphone, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../convex/_generated/api"
import type { Id } from "../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { friendlyError } from "@/hooks/use-limit-handler"
import { usePermissions } from "@/hooks/use-permissions"

const field = "h-10 rounded-lg border border-plum/15 bg-surface px-3 text-sm text-ink"

const PollDialog = ({ open, onClose, workspaceId, channelId }: { open: boolean; onClose: () => void; workspaceId: Id<"workspaces">; channelId: Id<"channels"> }) => {
    const create = useMutation(api.embeds.createPoll)
    const [question, setQuestion] = useState("")
    const [options, setOptions] = useState(["", ""])
    const [multi, setMulti] = useState(false)
    const [busy, setBusy] = useState(false)
    const submit = async () => {
        setBusy(true)
        try {
            await create({ workspaceId, channelId, question, options, multi })
            setQuestion(""); setOptions(["", ""]); setMulti(false); onClose()
        } catch (e) { toast.error(friendlyError(e, "Couldn't create the poll")) } finally { setBusy(false) }
    }
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogTitle>New poll</DialogTitle>
                <DialogDescription className="sr-only">Ask the channel a question with a few options</DialogDescription>
                <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink">Question
                        <input className={field} value={question} maxLength={200} required autoFocus onChange={(e) => setQuestion(e.target.value)} placeholder="Where do we eat?" />
                    </label>
                    <div className="flex flex-col gap-2">
                        <p className="text-xs font-medium text-ink">Options</p>
                        {options.map((o, i) => (
                            <div key={i} className="flex gap-2">
                                <input aria-label={`Option ${i + 1}`} className={`${field} min-w-0 flex-1`} value={o} maxLength={80} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Option ${i + 1}`} />
                                {options.length > 2 && <button type="button" aria-label={`Remove option ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))} className="flex size-10 items-center justify-center rounded-lg text-ink/60 hover:bg-cream-deep2"><X className="size-4" /></button>}
                            </div>
                        ))}
                        {options.length < 8 && <Button type="button" variant="ghost" size="sm" className="h-9 self-start gap-1.5 px-2 text-xs" onClick={() => setOptions([...options, ""])}><Plus className="size-4" />Add option</Button>}
                    </div>
                    <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />Allow more than one choice</label>
                    <Button type="submit" disabled={busy} className="h-10 bg-brand text-white hover:bg-brand-hover">{busy && <Loader className="mr-2 size-4 animate-spin" />}Post poll</Button>
                </form>
            </DialogContent>
        </Dialog>
    )
}

const AnnouncementDialog = ({ open, onClose, workspaceId, channelId }: { open: boolean; onClose: () => void; workspaceId: Id<"workspaces">; channelId: Id<"channels"> }) => {
    const create = useMutation(api.embeds.createAnnouncement)
    const [title, setTitle] = useState("")
    const [body, setBody] = useState("")
    const [busy, setBusy] = useState(false)
    const submit = async () => {
        setBusy(true)
        try { await create({ workspaceId, channelId, title, body }); setTitle(""); setBody(""); onClose() }
        catch (e) { toast.error(friendlyError(e, "Couldn't post the announcement")) } finally { setBusy(false) }
    }
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogTitle>New announcement</DialogTitle>
                <DialogDescription>People mark it as read, and you can see who still hasn&apos;t.</DialogDescription>
                <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink">Title
                        <input className={field} value={title} maxLength={120} required autoFocus onChange={(e) => setTitle(e.target.value)} placeholder="New pickup route from Monday" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink">Details (optional)
                        <textarea className="min-h-24 rounded-lg border border-plum/15 bg-surface px-3 py-2 text-sm text-ink" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
                    </label>
                    <Button type="submit" disabled={busy} className="h-10 bg-brand text-white hover:bg-brand-hover">{busy && <Loader className="mr-2 size-4 animate-spin" />}Post announcement</Button>
                </form>
            </DialogContent>
        </Dialog>
    )
}

// Small buttons above the chat: a poll for anyone, an announcement for admins.
export const ChannelActions = ({ workspaceId, channelId }: { workspaceId: Id<"workspaces">; channelId: Id<"channels"> }) => {
    const perms = usePermissions()
    const [open, setOpen] = useState<"poll" | "announce" | null>(null)
    if (perms.isLoading || perms.isGuest) return null
    return (
        <div className="flex items-center justify-end gap-1 border-b border-plum/10 bg-cream-soft px-3 py-1">
            <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-xs text-ink/75" onClick={() => setOpen("poll")}><BarChart3 className="size-4" aria-hidden />Poll</Button>
            {perms.can("manageContent") && <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-xs text-ink/75" onClick={() => setOpen("announce")}><Megaphone className="size-4" aria-hidden />Announcement</Button>}
            <PollDialog open={open === "poll"} onClose={() => setOpen(null)} workspaceId={workspaceId} channelId={channelId} />
            <AnnouncementDialog open={open === "announce"} onClose={() => setOpen(null)} workspaceId={workspaceId} channelId={channelId} />
        </div>
    )
}
