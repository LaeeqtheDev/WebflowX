"use client"

import { useQuery } from "convex/react"
import { CreditCard } from "lucide-react"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"

// A failed card is emailed to the owner, but email gets missed. This is the other half: it sits at the
// top of the workspace until it is dealt with, and only the owner sees it - nobody else can fix it, and
// telling a team their workspace is about to be downgraded just worries them.
export const BillingBanner = () => {
    const workspaceId = useWorkspaceId()
    const alert = useQuery(api.billing.needsAttention, { workspaceId })
    if (!alert) return null

    const unpaid = alert.reason === "unpaid"
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm">
            <CreditCard aria-hidden className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <p className="min-w-0 text-ink/85">
                <strong className="font-semibold text-ink">
                    {unpaid ? "This workspace's payments have stopped." : "We couldn't take your last payment."}
                </strong>{" "}
                {unpaid
                    ? "It will go back to the Free plan. Nothing is deleted, and updating your card brings the plan back."
                    : "It's usually an expired card. We'll try again over the next few days, and nothing changes in the meantime."}
            </p>
            <a
                href={`/dashboard/workspace/${workspaceId}?billing=open`}
                className="ml-auto shrink-0 rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
            >
                Update payment details
            </a>
        </div>
    )
}
