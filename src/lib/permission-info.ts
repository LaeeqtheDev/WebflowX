import type { PermissionKey } from "@/hooks/use-permissions"

/**
 * What each permission is called in plain words, and which group it belongs to. Shared by the roles
 * editor and the access report, so a permission is described the same way wherever it appears.
 */
export const PERMISSION_GROUPS = ["Channels", "People", "Content", "Meetings", "Workspace"] as const
export type PermissionGroup = (typeof PERMISSION_GROUPS)[number]

export const PERMISSION_INFO: { key: PermissionKey; label: string; hint: string; group: PermissionGroup }[] = [
  { key: "createChannels", label: "Create channels", hint: "Start new public or locked channels", group: "Channels" },
  { key: "manageChannels", label: "Manage channels", hint: "Rename, lock/unlock, add people to and delete channels", group: "Channels" },
  { key: "viewPrivateChannels", label: "See all locked channels", hint: "Open locked channels without being added", group: "Channels" },
  { key: "postInReadOnly", label: "Post in read-only channels", hint: "Write in announcement channels", group: "Channels" },
  { key: "deleteMessages", label: "Delete others' messages", hint: "Moderate chat in channels", group: "People" },
  { key: "manageMembers", label: "Remove members", hint: "Remove people ranked below them", group: "People" },
  { key: "invite", label: "Invite people", hint: "See the join code, reset it, pause invites", group: "People" },
  { key: "mentionEveryone", label: "Use @everyone", hint: "Notify everyone who can see a channel", group: "People" },
  { key: "manageContent", label: "Manage shared content", hint: "Edit or delete others' tasks, notes, sprints and docs", group: "Content" },
  { key: "uploadFiles", label: "Upload files and images", hint: "Attach files and pictures to messages and docs", group: "Content" },
  { key: "createDocs", label: "Create documents", hint: "Start new docs", group: "Content" },
  { key: "startMeetings", label: "Start and schedule meetings", hint: "Workspace meetings. Everyone can still start a 15 minute one-to-one call", group: "Meetings" },
  { key: "moderateMeetings", label: "Moderate meetings", hint: "Mute, remove people and end calls for everyone", group: "Meetings" },
  { key: "editWorkspace", label: "Edit workspace", hint: "Name, photo and description", group: "Workspace" },
]

const LABELS = new Map(PERMISSION_INFO.map((p) => [p.key as string, p.label]))

/** A permission in plain words, for a list someone reads rather than edits. */
export const permissionLabel = (key: string) => LABELS.get(key) ?? key

/** "Invite people, Create channels and 3 more" — what someone can actually do, at a glance. */
export const summarisePermissions = (keys: string[], shown = 2): string => {
  if (keys.length === 0) return "Read and reply only"
  const named = keys.slice(0, shown).map(permissionLabel)
  const rest = keys.length - named.length
  if (rest <= 0) return named.join(", ")
  return `${named.join(", ")} and ${rest} more`
}

export const byGroup = PERMISSION_GROUPS.map((group) => ({ group, items: PERMISSION_INFO.filter((p) => p.group === group) }))
