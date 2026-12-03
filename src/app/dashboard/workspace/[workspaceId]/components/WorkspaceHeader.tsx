"use client"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Doc } from "../../../../../../convex/_generated/dataModel"
import { ChevronDown, Search, SquarePen } from "lucide-react"
import { useQuickSwitcher } from "@/features/workspaces/store/use-quick-switcher"
import { Hint } from "./hints"
import { useState } from "react"
import dynamic from "next/dynamic"
import { useMountOnce } from "@/hooks/use-mount-once"

// Settings and invite dialogs (the settings one pulls in integrations, import and Slack-unzip code) load on first use.
const PreferencesModal = dynamic(() => import("./preferences-modal").then((m) => m.PreferencesModal), { ssr: false })
const InviteModal = dynamic(() => import("./inviteModal").then((m) => m.InviteModal), { ssr: false })

interface WorkspaceHeaderProps {
  workspace: Doc<"workspaces"> & { imageUrl?: string | null }
  isAdmin: boolean
  canInvite: boolean
  canEdit: boolean
}

export const WorkspaceHeader = ({ workspace, isAdmin, canInvite, canEdit }: WorkspaceHeaderProps) => {
  const [preferencesOpen, setPreferencesOpen] =useState(false)
  const [startTab, setStartTab] = useState<"general" | "integrations">("general")
  const openSettings = (tab: "general" | "integrations") => { setStartTab(tab); setPreferencesOpen(true) }
  const [inviteOpen, setInviteOpen] = useState(false)
  const [, setSwitcher] = useQuickSwitcher()
  const inviteMounted = useMountOnce(inviteOpen)
  const preferencesMounted = useMountOnce(preferencesOpen)
  return (
   <>
   {inviteMounted && <InviteModal open={inviteOpen} setOpen={setInviteOpen}
   name={workspace.name} joinCode={workspace.joinCode}
   joinCodeExpiresAt={workspace.joinCodeExpiresAt}
   invitesDisabled={workspace.invitesDisabled}
   openInviteLink={workspace.openInviteLink}
   isAdmin={canInvite}
   />}
   {preferencesMounted && <PreferencesModal open={preferencesOpen} setOpen={setPreferencesOpen}  initialValue={workspace.name} startTab={startTab}/>}
    <div className="flex items-center justify-between px-3 h-14 gap-2 w-full border-b border-white/10">
      
      {/* Workspace Name Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            className="font-semibold tracking-tight text-base text-white hover:bg-white/10 rounded-lg w-auto px-2 py-1.5 overflow-hidden cursor-pointer"
            size="sm"
            variant="trasnparent"
          >
<span className="flex items-center truncate max-w-fit">
  {workspace.name}
  <ChevronDown className="text-white/55 size-4 ml-1 shrink-0 cursor-pointer" />
</span>

          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent side="bottom" align="start" className="w-64 rounded-xl p-1.5">
          <DropdownMenuItem className="cursor-pointer capitalize rounded-lg">
            <div className="size-9 relative overflow-hidden bg-avatar text-white font-semibold text-lg rounded-lg flex items-center justify-center mr-2">
              {workspace.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={workspace.imageUrl} alt="" className="size-full object-cover" />
              ) : workspace.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex flex-col items-start">
              <p className="font-semibold tracking-tight">{workspace.name}</p>
              <p className="text-xs text-muted-foreground">Active workspace</p>
            </div>
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          {canInvite && (
            <DropdownMenuItem className="cursor-pointer py-2 rounded-lg"
            onClick={() => setInviteOpen(true)}>
              Invite People to {workspace.name}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="cursor-pointer py-2 rounded-lg" onClick={() => openSettings("general")}>
            {isAdmin || canEdit ? "Workspace settings" : "Members & info"}
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem className="cursor-pointer py-2 rounded-lg" onClick={() => openSettings("integrations")}>
              Integrations
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 shrink-0">
      <Hint label="Jump to… (Ctrl K)" side="bottom">
        <Button variant="trasnparent" size="iconSm" aria-label="Jump to a channel, person or page" className="rounded-lg hover:bg-white/10" onClick={() => setSwitcher({ open: true, mode: "all" })}>
          <Search className="size-4 text-white/70" />
        </Button>
      </Hint>
      <Hint label="New message" side="bottom">
        <Button variant="trasnparent" size="iconSm" aria-label="New message" className="rounded-lg hover:bg-white/10" onClick={() => setSwitcher({ open: true, mode: "dm" })}>
          <SquarePen className="size-4 text-white/70" />
        </Button>
      </Hint>
      </div>

    </div>
    </>
  )
}
