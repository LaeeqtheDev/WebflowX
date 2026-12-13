"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { useParams } from "next/navigation"
import { useConvexAuth, useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import { Id } from "../../convex/_generated/dataModel"
import { UpgradeModal } from "@/components/upgrade-modal"
import { useLimitModal } from "@/features/workspaces/store/use-limit-modal"
import { takePlanIntent } from "@/lib/plan-intent"

const MoreModal = dynamic(
    () => import("@/app/dashboard/workspace/[workspaceId]/components/more-modal").then((m) => m.MoreModal),
    { ssr: false },
)

// Mounted once at the app root. Anything that hits a plan limit calls useLimitHandler().handleLimitError(err).
export const LimitModalHost = () => {
    const [info, setInfo] = useLimitModal()
    const [plansOpen, setPlansOpen] = useState(false)
    const params = useParams()
    const urlWorkspaceId = params?.workspaceId as Id<"workspaces"> | undefined

    // Outside a workspace (e.g. creating one) fall back to the user's first workspace for the plans view.
    const workspaces = useQuery(api.workspaces.get, info && !urlWorkspaceId ? {} : "skip")
    const workspaceId = urlWorkspaceId ?? workspaces?.[0]?._id
    const usage = useQuery(api.usage.get, info?.plan === "unknown" && workspaceId ? { workspaceId } : "skip")

    // Picked a paid plan on the pricing page before signing up: open the plans screen once the first workspace is open.
    // Not while the code screen is up: someone who owes a two-step code has not got into the app yet, and a
    // pricing pop-up over "enter your code" reads as a mistake. Wait until they are through (or have no two-step).
    // A null answer also means "no account yet": the sign-in token is restored a moment after the page loads, and
    // until then the status comes back null. Only an answer from a signed-in account counts as being through.
    const { isLoading: authLoading, isAuthenticated } = useConvexAuth()
    const twoFactor = useQuery(api.twoFactor.status, urlWorkspaceId && isAuthenticated ? {} : "skip")
    const throughTwoStep = !authLoading && isAuthenticated && twoFactor != null && !(twoFactor.enabled && !twoFactor.verified)
    // The plan note is for someone who signed up to buy a plan, so it only opens on a Free workspace. A workspace that
    // already pays (or was agreed by hand) has nothing to choose: the note is thrown away instead of popping the plans
    // over a workspace that is already set up. This reads the workspace the page already has open, so it costs nothing.
    const current = useQuery(api.workspaces.getById, urlWorkspaceId && throughTwoStep ? { id: urlWorkspaceId } : "skip")
    useEffect(() => {
        if (!urlWorkspaceId || !throughTwoStep || !current) return
        const wanted = takePlanIntent()
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time handoff from localStorage
        if (wanted && (current.plan ?? "free") === "free") setPlansOpen(true)
    }, [urlWorkspaceId, throughTwoStep, current])

    return (
        <>
            <UpgradeModal
                info={info}
                fallbackPlan={usage?.plan ?? "free"}
                onClose={() => setInfo(null)}
                onViewPlans={workspaceId ? () => { setInfo(null); setPlansOpen(true) } : undefined}
            />
            {plansOpen && workspaceId && (
                <MoreModal open workspaceId={workspaceId} initialTab="plans" onClose={() => setPlansOpen(false)} />
            )}
        </>
    )
}
