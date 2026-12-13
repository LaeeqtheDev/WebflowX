"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useMutation } from "convex/react"
import { Sparkles, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { useGetWorkspace } from "@/features/workspaces/api/use-get-workspace"
import { errorMessage } from "@/lib/error-message"

const daysUntil = (at?: number) => (at ? Math.max(0, Math.ceil((at - Date.now()) / 86_400_000)) : null)

// Says plainly that this one is an example, so nobody starts doing real work in it by mistake.
export const DemoBanner = () => {
    const workspaceId = useWorkspaceId()
    const { data: workspace } = useGetWorkspace({ id: workspaceId })
    const remove = useMutation(api.demoWorkspace.remove)
    const router = useRouter()
    const [busy, setBusy] = useState(false)

    if (!workspace?.isDemo) return null
    const daysLeft = daysUntil(workspace.demoEndsAt)

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-brand/20 bg-brand/10 px-4 py-2 text-sm">
            <Sparkles aria-hidden className="size-4 shrink-0 text-brand" />
            <p className="min-w-0 text-ink/85">
                <strong className="font-semibold text-ink">This is an example.</strong>{" "}
                Everyone in it is made up, so try anything you like.{" "}
                {daysLeft === null
                    ? "It stays until you delete it."
                    : daysLeft === 0
                        ? "It goes today, now that you have a workspace of your own."
                        : `It goes in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}, now that you have a workspace of your own.`}
            </p>
            <button
                type="button"
                disabled={busy}
                onClick={() => {
                    setBusy(true)
                    remove({ workspaceId })
                        .then(() => { toast.success("Example deleted"); router.replace("/dashboard?fresh=1") })
                        .catch((e) => { toast.error(errorMessage(e) || "Couldn't delete it"); setBusy(false) })
                }}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-ink/75 transition hover:bg-brand/15 hover:text-ink disabled:opacity-60"
            >
                <Trash2 aria-hidden className="size-3.5" />Delete the example
            </button>
        </div>
    )
}
