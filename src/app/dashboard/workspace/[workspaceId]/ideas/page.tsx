"use client"

import { Lightbulb } from "lucide-react"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { PageHeader } from "@/components/app/page-header"
import { IdeaBoard } from "@/features/team-apps/ideas"

const Page = () => {
  const workspaceId = useWorkspaceId()
  return (
    <div className="flex h-full min-h-0 flex-col bg-cream-soft">
      <PageHeader icon={Lightbulb} title="Idea board" subtitle="Suggest, vote on and pick what to do next" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 py-6 md:px-6"><IdeaBoard workspaceId={workspaceId} /></div>
      </div>
    </div>
  )
}

export default Page
