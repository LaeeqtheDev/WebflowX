"use client"

import { Smile } from "lucide-react"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { KudosWall } from "@/features/team-apps/kudos"

const Page = () => {
  const workspaceId = useWorkspaceId()
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={Smile} title="Kudos wall" subtitle="Say thanks to your teammates" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-6"><KudosWall workspaceId={workspaceId} /></div>
      </div>
    </div>
  )
}

export default Page
