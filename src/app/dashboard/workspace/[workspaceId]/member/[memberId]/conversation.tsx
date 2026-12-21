import { useMemberId } from "@/hooks/use-member-id";
import { Id } from "../../../../../../../convex/_generated/dataModel";
import { useGetMember } from "@/features/members/api/use-get-member";
import { useGetMembers } from "@/features/members/api/use-get-members";
import { recallMessages, rememberMessages } from "@/lib/message-cache";
import { useGetMessages } from "@/features/messages/api/use-get-messages";
import { Loader } from "lucide-react";
import { Header } from "./header";
import { ChatInput } from "./Chat-Input";
import { MessageList } from "../../components/message-list";
import { usePanel } from "@/hooks/use-panel";
import { useWorkspaceId } from "@/hooks/use-workspace-id";
import { NotFoundState } from "@/components/states/not-found-state";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "../../../../../../../convex/_generated/api";
import { useCurrentMember } from "@/features/members/api/use-current-member";
import { errorMessage } from "@/lib/error-message";
import { VoiceBar } from "@/features/voice/voice-bar";

interface ConversationProps {
    id: Id<"conversations">
}

export const Conversation = ({id}: ConversationProps) => {
    const memberId = useMemberId()
    const workspaceId = useWorkspaceId()

    const {onOpenProfile} = usePanel()
    const router = useRouter()
    const {data: me} = useCurrentMember({workspaceId})
    const createMeeting = useMutation(api.meetings.create)
    const [calling, setCalling] = useState(false)

    const {data: fetched, isLoading: fetchedLoading} = useGetMember({id: memberId})
    // the member list is already loaded for @mentions and the sidebar: draw the header from it without waiting
    const {data: members} = useGetMembers({workspaceId})
    const fromList = members?.find((m) => m._id === memberId)
    const member = fetched ?? fromList
    const memberLoading = fetchedLoading && !fromList
    const {results: live, status, loadMore} = useGetMessages({
        conversationId: id,
    });
    const firstPage = status === "LoadingFirstPage"
    const results = firstPage ? recallMessages<typeof live[number]>(id) ?? [] : live
    useEffect(() => { if (!firstPage) rememberMessages(id, live) }, [firstPage, live, id])

    // Reading it is what marks it read. Before this the badge stayed until the person cleared every
    // notification at once, which also wiped mentions and replies they had not looked at.
    const markConversationRead = useMutation(api.notifications.markConversationRead)
    const newest = live[0]?._id
    // a call that starts while this conversation is open adds an alert but no message, so watch for those too
    const callsWaiting = useQuery(api.notifications.unreadCallsIn, { workspaceId, conversationId: id }) ?? 0
    useEffect(() => {
        if (firstPage) return
        void markConversationRead({ workspaceId, conversationId: id }).catch(() => { /* the badge can wait */ })
        // runs again when a new message lands, or a call starts, while the conversation is open
    }, [firstPage, newest, callsWaiting, id, workspaceId, markConversationRead])

    if(memberLoading){
        return(
           <div className="h-full flex items-center justify-center">
                  <Loader className="size-6 animate-spin  text-brand "/>
              </div>
        )
      }

    if(!member){
        return(
            <NotFoundState
                title="Member not found"
                description="This person may have left the workspace, or you may not have access to this conversation."
                href={`/dashboard/workspace/${workspaceId}`}
                linkLabel="Back to workspace"
            />
        )
    }
  
 
    // Private call of up to 15 minutes: create it, notify them, and join right away from the Meetings page.
    const canCall = !!me && me.role !== "guest" && member.role !== "guest" && me._id !== memberId
    const startCall = async () => {
        if (calling) return
        setCalling(true)
        try {
            const meetingId = await createMeeting({
                workspaceId,
                title: "Call",
                roomName: `${workspaceId}-${Date.now()}`,
                kind: "oneToOne",
                inviteeId: memberId,
            })
            router.push(`/dashboard/workspace/${workspaceId}/meeting?join=${meetingId}`)
        } catch (e) {
            toast.error(errorMessage(e) || "Couldn't start the call")
            setCalling(false)
        }
    }

    return(
        <div className="flex flex-col h-full min-h-0">
            <Header
            memberName={member?.user.name}
            memberImage={member?.user.image}
            onClick={() => onOpenProfile(memberId)}
            conversationId={id}
            otherMemberId={memberId}
            onCall={canCall ? startCall : undefined}
            calling={calling}
            />
            {/* guests can't use direct messages, so the bar only shows where a call is possible */}
            {canCall && <VoiceBar conversationId={id} name={member.user.name} />}
            <MessageList
            data={results}
            loading={firstPage && results.length === 0}
            variant="conversation"
            memberImage={member?.user.image}
            memberName={member?.user.name}
            loadMore={loadMore}
            isLoadingMore={status === "LoadingMore"}
            canLoadMore={status === "CanLoadMore"}
            />


            <ChatInput
            placeholder={`Message ${member?.user.name}`}
            conversationId={id}
            />
        </div>
    )
}