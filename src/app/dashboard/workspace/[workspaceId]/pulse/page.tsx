"use client"

import { HeartPulse } from "lucide-react"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { TeamPulse } from "@/features/team-apps/pulse"

const Page = () => {
  const workspaceId = useWorkspaceId()
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={HeartPulse} title="Team pulse" subtitle="A weekly check-in on how everyone is doing" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-6"><TeamPulse workspaceId={workspaceId} /></div>
      </div>
    </div>
  )
}

export default Page
