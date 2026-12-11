"use client"

import { cleanAiText } from "@/lib/plain-text"
import { useState } from "react"
import { useAction } from "convex/react"
import { Copy, Loader, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useLimitHandler } from "@/hooks/use-limit-handler"
import { api } from "../../../../../../../convex/_generated/api"
import { Id } from "../../../../../../../convex/_generated/dataModel"

export const TaskHelp = ({ taskId }: { taskId: Id<"tasks"> }) => {
    const ask = useAction(api.taskHelp.run)
    const { handleLimitError } = useLimitHandler()
    const [busy, setBusy] = useState(false)
    const [answer, setAnswer] = useState<string | null>(null)

    const run = async () => {
        setBusy(true)
        try { setAnswer(await ask({ taskId })) }
        catch (e) { handleLimitError(e, "Couldn't get help right now") }
        finally { setBusy(false) }
    }

    const copy = async () => {
        try { await navigator.clipboard.writeText(cleanAiText(answer ?? "")); toast.success("Copied") }
        catch { toast.error("Couldn't copy. Select it and copy by hand.") }
    }

    return (
        <section aria-label="Help with this task" className="rounded-xl border border-brand/30 bg-brand/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-ink/70">Not sure where to start? Get simple steps and a first draft.</p>
                <Button type="button" size="sm" onClick={run} disabled={busy} className="h-9 gap-1.5 rounded-lg bg-brand text-white hover:bg-brand-hover">
                    {busy ? <Loader className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                    {busy ? "Thinking…" : answer ? "Try again" : "Help me do this"}
                </Button>
            </div>
            <div aria-live="polite">
                {answer && (
                    <div className="mt-3 border-t border-plum/10 pt-3">
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{cleanAiText(answer)}</p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] text-ink/60">Only you see this. AI can be wrong, so check it. Uses one agent run.</p>
                            <Button type="button" size="sm" variant="outline" onClick={copy} className="h-8 gap-1.5 rounded-lg text-xs"><Copy className="size-3.5" /> Copy</Button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    )
}
