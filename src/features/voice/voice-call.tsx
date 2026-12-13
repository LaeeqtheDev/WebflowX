"use client"

// The connected half of the voice bar. It lives in its own file so the LiveKit client code (a large download) is only
// fetched when someone actually joins, not for everyone who opens a channel.
import { LiveKitRoom, RoomAudioRenderer, useLocalParticipant, useParticipants } from "@livekit/components-react"
import { Mic, MicOff } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Mute button and speaking dots, shown only while connected (needs the LiveKit room around it).
const InCall = ({ people }: { people: { memberId: string; name: string }[] }) => {
    const { localParticipant, isMicrophoneEnabled } = useLocalParticipant()
    const speaking = new Set(useParticipants().filter((p) => p.isSpeaking).map((p) => p.identity))
    return (
        <>
            <RoomAudioRenderer />
            <ul className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                {people.map((p) => (
                    <li key={p.memberId} className="flex items-center gap-1.5 text-xs font-medium text-ink/80">
                        <span aria-hidden className={cn("size-2 rounded-full", speaking.has(p.memberId) ? "bg-emerald-500" : "bg-ink/25")} />
                        <span className="truncate">{p.name}</span>
                        {speaking.has(p.memberId) && <span className="sr-only">is speaking</span>}
                    </li>
                ))}
            </ul>
            <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5 rounded-lg"
                aria-pressed={!isMicrophoneEnabled}
                onClick={() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch(() => toast.error("Couldn't reach your microphone. Check the browser's permission."))}>
                {isMicrophoneEnabled ? <Mic className="size-4" /> : <MicOff className="size-4 text-red-600" />}
                {isMicrophoneEnabled ? "Mute" : "Unmute"}
            </Button>
        </>
    )
}

export const VoiceCall = ({ conn, people, onDisconnected }: {
    conn: { token: string; url: string }
    people: { memberId: string; name: string }[]
    onDisconnected: () => void
}) => (
    <LiveKitRoom token={conn.token} serverUrl={conn.url} connect audio video={false}
        onDisconnected={onDisconnected}
        onMediaDeviceFailure={() => toast.error("Couldn't reach your microphone. Check the browser's permission.")}
        className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <InCall people={people} />
    </LiveKitRoom>
)
