"use client"
import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useQuery } from "convex/react"
import { Hash } from "lucide-react"
import {
    Home20Regular, Chat20Regular, Alert20Regular, TaskListSquareLtr20Regular, Notebook20Regular,
    DocumentText20Regular, Video20Regular, CommentMultiple20Regular, Send20Regular,
} from "@fluentui/react-icons"
import { FileSpreadsheet, Lock, Megaphone, MessageSquare, Table2 } from "lucide-react"
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { api } from "../../../../../../convex/_generated/api"
import { useWorkspaceId } from "@/hooks/use-workspace-id"
import { useGetChannels } from "@/features/channels/api/use-get-channels"
import { useGetMembers } from "@/features/members/api/use-get-members"
import { useCurrentMember } from "@/features/members/api/use-current-member"
import { useQuickSwitcher } from "@/features/workspaces/store/use-quick-switcher"
import { RenderIcon } from "@/features/pages/page-icons"
import { cleanChannelName } from "./channel-icon"
import { useSearchMessages } from "@/features/messages/api/use-search-messages"
import { useGetConversations } from "@/features/conversations/api/use-get-conversations"
import { quillToText } from "@/features/messages/lib/quill-to-text"
import { messageLink } from "@/features/messages/lib/message-link"

const SECTIONS = [
    { label: "Home", path: "", icon: Home20Regular },
    { label: "Direct messages", path: "/dms", icon: Chat20Regular },
    { label: "Activity", path: "/activity", icon: Alert20Regular },
    { label: "Threads", path: "/threads", icon: CommentMultiple20Regular },
    { label: "Drafts & sent", path: "/drafts", icon: Send20Regular },
    { label: "Tasks", path: "/tasks", icon: TaskListSquareLtr20Regular },
    { label: "Notes", path: "/notes", icon: Notebook20Regular },
    { label: "Docs", path: "/docs", icon: DocumentText20Regular },
    { label: "Meetings", path: "/meeting", icon: Video20Regular },
]

// The one search box in the workspace (the bar in the top toolbar and Ctrl/Cmd+K both open it): channels (locked ones you
// can open are marked), people, pages, sections and the text of messages. Also powers "New message".
// What each part returns is already limited by the server to what this person may see: channels they can open, DMs they
// are in, pages they can read.
export const QuickSwitcherDialog = () => {
    const router = useRouter()
    const workspaceId = useWorkspaceId()
    const [{ open, mode }, setState] = useQuickSwitcher()
    const { data: channels } = useGetChannels({ workspaceId })
    const { data: members } = useGetMembers({ workspaceId })
    const { data: me } = useCurrentMember({ workspaceId })
    // pages are only fetched while the box is open
    const pages = useQuery(api.docs.get, open && mode === "all" ? { workspaceId } : "skip")
    const [search, setSearch] = useState("")
    // forget the search text once the box closes (adjusting state during render, as React recommends, not in an effect)
    const [wasOpen, setWasOpen] = useState(open)
    if (open !== wasOpen) { setWasOpen(open); if (!open) setSearch("") }
    // Messages are searched on the server, and only once there is something worth searching for.
    const term = open && mode === "all" ? search.trim() : ""
    const { data: found } = useSearchMessages({ workspaceId, query: term.length >= 2 ? term : "" })
    const { data: conversations } = useGetConversations({ workspaceId })
    const channelById = useMemo(() => new Map((channels ?? []).map((c) => [c._id as string, c])), [channels])

    const go = (path: string) => {
        setState({ open: false, mode: "all" })
        router.push(`/dashboard/workspace/${workspaceId}${path}`)
    }

    const people = (members ?? []).filter((m) => m._id !== me?._id)

    const openMessage = (m: { _id: string; channelId?: string; conversationId?: string; parentMessagesId?: string }) => {
        const memberId = m.conversationId ? conversations?.find((c) => c._id === m.conversationId)?.otherMember?._id : undefined
        if (!m.channelId && !memberId) return
        setState({ open: false, mode: "all" })
        router.push(messageLink({ workspaceId, channelId: m.channelId, memberId, messageId: m._id, parentMessageId: m.parentMessagesId }))
    }

    return (
        <CommandDialog
            open={open}
            onOpenChange={(o) => setState({ open: o, mode: "all" })}
            title={mode === "dm" ? "New message" : "Jump to"}
            description="Search channels, people and pages"
            showCloseButton={false}
        >
            <CommandInput value={search} onValueChange={setSearch} placeholder={mode === "dm" ? "Who do you want to message?" : "Search channels, people, pages and messages…"} />
            <CommandList className="max-h-[min(70vh,520px)]">
                <CommandEmpty>Nothing found.</CommandEmpty>
                {mode === "all" && (
                    <>
                        <CommandGroup heading="Channels">
                            {(channels ?? []).map((c) => {
                                const Icon = c.isPrivate ? Lock : c.readOnly ? Megaphone : Hash
                                return (
                                    <CommandItem key={c._id} value={`channel ${cleanChannelName(c.name)}${c.isPrivate ? " locked private" : ""}`} onSelect={() => go(`/channel/${c._id}`)}>
                                        <Icon className="size-4 text-muted-foreground" aria-hidden />
                                        {cleanChannelName(c.name)}
                                        {c.isPrivate && <span className="ml-1 text-xs text-muted-foreground">Locked<span className="sr-only"> channel</span></span>}
                                    </CommandItem>
                                )
                            })}
                        </CommandGroup>
                    </>
                )}
                <CommandGroup heading="People">
                    {people.map((m) => (
                        <CommandItem key={m._id} value={`person ${m.user.name ?? ""} ${m.user.email ?? ""}`} onSelect={() => go(`/member/${m._id}`)}>
                            <Avatar className="size-5 rounded-md">
                                <AvatarImage className="rounded-md" src={m.user.image} alt="" />
                                <AvatarFallback className="rounded-md bg-brand text-white text-[10px]">
                                    {(m.user.name ?? "?").charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                            {m.user.name}
                            {m.user.title ? <span className="ml-1 truncate text-xs text-muted-foreground">{m.user.title}</span> : null}
                        </CommandItem>
                    ))}
                </CommandGroup>
                {mode === "all" && (pages?.length ?? 0) > 0 && (
                    <CommandGroup heading="Pages">
                        {(pages ?? []).slice(0, 200).map((d) => (
                            <CommandItem key={d._id} value={`page ${d.title} ${d._id}`} onSelect={() => go(`/docs/${d._id}`)}>
                                {d.icon
                                    ? <RenderIcon value={d.icon} className="size-4 text-muted-foreground" />
                                    : d.type === "database" ? <Table2 className="size-4 text-muted-foreground" aria-hidden />
                                    : d.type === "spreadsheet" ? <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden />
                                    : <DocumentText20Regular className="size-4 text-muted-foreground" aria-hidden />}
                                <span className="truncate">{d.title || "Untitled"}</span>
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                {mode === "all" && (found?.length ?? 0) > 0 && (
                    <>
                        <CommandSeparator alwaysRender />
                        <CommandGroup heading="Messages" forceMount>
                            {(found ?? []).map((m) => {
                                const ch = m.channelId ? channelById.get(m.channelId as string) : undefined
                                const dmWith = m.conversationId ? conversations?.find((c) => c._id === m.conversationId)?.otherMember?.user?.name : undefined
                                const where = ch ? `${cleanChannelName(ch.name)}${m.parentMessagesId ? " · thread" : ""}` : dmWith ? `Direct message with ${dmWith}` : "Direct message"
                                return (
                                    // forceMount on the group and its items: the server already matched these to the search, so the box's own text filter must not hide them
                                    <CommandItem key={m._id} forceMount value={`message ${m._id}`} onSelect={() => openMessage(m)} className="items-start">
                                        {ch?.isPrivate ? <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /> : <MessageSquare className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}
                                        <span className="flex min-w-0 flex-col">
                                            <span className="truncate text-xs text-muted-foreground">{ch ? "# " : ""}{where}</span>
                                            <span className="line-clamp-2 break-words text-sm"><span className="font-semibold">{m.authorName}:</span> {quillToText(m.body).slice(0, 240)}</span>
                                        </span>
                                    </CommandItem>
                                )
                            })}
                        </CommandGroup>
                    </>
                )}
                {mode === "all" && (
                    <CommandGroup heading="Go to">
                        {SECTIONS.map((s) => (
                            <CommandItem key={s.label} value={`go ${s.label}`} onSelect={() => go(s.path)}>
                                <s.icon className="size-4 text-muted-foreground" aria-hidden />
                                {s.label}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
            </CommandList>
        </CommandDialog>
    )
}
