"use client"

import { useEffect } from "react"
import dynamic from "next/dynamic"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { useWorkspaceId } from "@/hooks/use-workspace-id"

const MoreModal = dynamic(() => import("./more-modal").then((m) => m.MoreModal), { ssr: false })

// The payment page sends people back with ?billing=success or ?billing=cancelled, and the failed-card banner
// links here with ?billing=open to land on Plans & billing. Say so, then tidy the address bar. The plans screen
// stays open for as long as the address says so, and closing it clears the address.
export const BillingReturn = () => {
    const params = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()
    const workspaceId = useWorkspaceId()
    const result = params.get("billing")

    useEffect(() => {
        if (result !== "success" && result !== "cancelled") return
        if (result === "success") toast.success("Thanks! Your plan will be active in a few seconds.")
        else toast("Checkout cancelled. You haven't been charged.")
        router.replace(pathname)
    }, [result, router, pathname])

    return result === "open"
        ? <MoreModal open workspaceId={workspaceId} initialTab="plans" onClose={() => router.replace(pathname)} />
        : null
}
