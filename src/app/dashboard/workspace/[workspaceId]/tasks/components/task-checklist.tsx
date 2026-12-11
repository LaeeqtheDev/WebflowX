"use client"

import { useState } from "react"
import { useMutation } from "convex/react"
import { CheckSquare, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../../../../../convex/_generated/api"
import type { Id } from "../../../../../../../convex/_generated/dataModel"
import { friendlyError } from "@/hooks/use-limit-handler"
import { cn } from "@/lib/utils"

type Item = { text: string; done: boolean }

// A tick-list inside a task. Anyone who can update the task can tick items; the whole list is saved each time.
export const TaskChecklist = ({ taskId, items, canEdit }: { taskId: Id<"tasks">; items: Item[]; canEdit: boolean }) => {
    const save = useMutation(api.tasks.setChecklist)
    const [draft, setDraft] = useState("")
    if (!canEdit && items.length === 0) return null
    const done = items.filter((i) => i.done).length
    const push = (next: Item[]) => save({ id: taskId, items: next }).catch((e) => toast.error(friendlyError(e, "Couldn't save the checklist")))
    return (
        <section>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold tracking-tight text-ink">
                <CheckSquare aria-hidden className="size-4 text-brand" />Checklist
                {items.length > 0 && <span className="text-xs font-normal text-ink/60">{done} of {items.length}</span>}
            </h3>
            {items.length > 0 && (
                <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-cream-deep2" role="progressbar" aria-label="Checklist progress" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(done / items.length) * 100}%` }} />
                </div>
            )}
            <ul className="flex flex-col">
                {items.map((it, i) => (
                    <li key={i} className="group flex min-h-9 items-center gap-2">
                        <input type="checkbox" id={`cl-${taskId}-${i}`} checked={it.done} disabled={!canEdit} className="size-4"
                            onChange={() => void push(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} />
                        <label htmlFor={`cl-${taskId}-${i}`} className={cn("min-w-0 flex-1 text-sm", it.done ? "text-ink/65 line-through" : "text-ink")}>{it.text}</label>
                        {canEdit && <button type="button" aria-label={`Remove ${it.text}`} onClick={() => void push(items.filter((_, j) => j !== i))} className="flex size-8 items-center justify-center rounded-lg text-ink/60 hover:bg-cream-deep2 hover:text-red-700"><Trash2 className="size-4" /></button>}
                    </li>
                ))}
            </ul>
            {canEdit && items.length < 30 && (
                <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (!v) return; setDraft(""); void push([...items, { text: v, done: false }]) }}>
                    <input aria-label="Add a checklist item" value={draft} maxLength={120} onChange={(e) => setDraft(e.target.value)} placeholder="Add an item" className="h-9 min-w-0 flex-1 rounded-lg border border-plum/15 bg-surface px-3 text-sm" />
                    <button type="submit" aria-label="Add item" className="flex size-9 items-center justify-center rounded-lg border border-plum/15 text-ink/70 hover:bg-cream-deep2"><Plus className="size-4" /></button>
                </form>
            )}
        </section>
    )
}
