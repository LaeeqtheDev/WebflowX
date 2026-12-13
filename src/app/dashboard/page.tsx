"use client"
import { Suspense, useEffect, useMemo } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "convex/react"
import { Loader } from "lucide-react"
import { useGetWorkspaces } from "@/features/workspaces/api/use-get-workspaces"
import { lastLocation } from "@/lib/last-location"
import { OnboardingWizard } from "@/features/onboarding/onboarding-wizard"
import { api } from "../../../convex/_generated/api"

// True for a few seconds after the wizard created the workspace (see onboarding-wizard.tsx).
function recentlyStartedSetup() {
  try { return Date.now() - Number(window.sessionStorage.getItem("wfx-setup") ?? 0) < 20_000 } catch { return false }
}

function Home() {
  const { data, isLoading } = useGetWorkspaces()
  const me = useQuery(api.users.current)
  // An account that still owes its two-step code is told "no workspaces": not the same as having none.
  const tf = useQuery(api.twoFactor.status)
  const verified = tf !== undefined && (!tf?.enabled || tf.verified)
  const params = useSearchParams()
  const router = useRouter()
  // Right after "Create workspace" the new workspace shows up a moment before the wizard moves to step 3.
  const justCreated = recentlyStartedSetup()
  const settingUp = !!params.get("setup") || justCreated

  // Go straight back to where they were while the workspace list loads (skipped after a stale link: ?fresh=1).
  // The saved page belongs to an account, so this waits for the account: jumping in before it is known
  // would find nothing and hand the person to the workspace root instead of the channel they were reading.
  useEffect(() => {
    if (me === undefined) return
    if (params.get("fresh") || params.get("setup") || recentlyStartedSetup()) return
    const last = lastLocation(me?._id)
    if (last) router.replace(last)
  }, [params, router, me])

  const workSpaceId = useMemo(() => data?.[0]?._id, [data])

  useEffect(() => {
    // Wait for the account too, so this cannot overtake the jump above and lose the saved channel.
    if (isLoading || me === undefined) return
    // People who already have a workspace go straight in, unless they are mid-way through the guided setup.
    if (workSpaceId && !settingUp) router.replace(`/dashboard/workspace/${workSpaceId}`)
  }, [workSpaceId, isLoading, settingUp, router, me])

  // me === undefined means the account is still on its way: hold the loader rather than flashing the wizard
  if (isLoading || me === undefined || !verified || (workSpaceId && !settingUp)) {
    return (
      <div className="min-h-screen bg-cream-soft flex items-center justify-center">
        <Loader className="size-6 animate-spin text-brand" />
      </div>
    )
  }

  return <OnboardingWizard firstName={me?.name?.split(" ")[0]} />
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream-soft" />}>
      <Home />
    </Suspense>
  )
}
