"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery } from "convex/react"
import dynamic from "next/dynamic"
import { Headphones, Loader, PhoneOff } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useLimitHandler } from "@/hooks/use-limit-handler"
import { api } from "../../../convex/_generated/api"
import { Id } from "../../../convex/_generated/dataModel"

const BEAT_MS = 25_000

// Loaded only once someone joins, so opening a channel never downloads the call code.
const VoiceCall = dynamic(() => import("./voice-call").then((m) => m.VoiceCall), {
    ssr: false,
    loading: () => <Loader aria-label="Connecting" className="size-4 animate-spin text-brand" />,
})

// A channel's room, or the call inside a direct message (pass the other person's name for the wording).
type Props = { channelId: Id<"channels">; conversationId?: undefined; name?: undefined } | { conversationId: Id<"conversations">; name?: string; channelId?: undefined }

export const VoiceBar = ({ channelId, conversationId, name }: Props) => {
    const room = useMemo(() => (channelId ? { channelId } : { conversationId: conversationId! }), [channelId, conversationId])
    const dm = !!conversationId
    const info = useQuery(api.voice.who, room)
    const join = useMutation(api.voice.join)
    const beat = useMutation(api.voice.heartbeat)
    const leave = useMutation(api.voice.leave)
    const { handleLimitError } = useLimitHandler()
    const [conn, setConn] = useState<{ token: string; url: string } | null>(null)
    const [busy, setBusy] = useState(false)
    const live = useRef(false)

    const hangUp = useCallback(async () => {
        live.current = false
        setConn(null)
        try { await leave(room) } catch { /* the heartbeat timing out clears it */ }
    }, [leave, room])

    const start = async () => {
        setBusy(true)
        try {
            const joined = await join(room)
            const res = await fetch(`/api/livekit?room=${encodeURIComponent(joined.room)}`)
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.token) throw new Error(data.error || "Voice isn't available right now")
            live.current = true
            setConn({ token: data.token, url: data.url })
        } catch (e) {
            await leave(room).catch(() => {})
            handleLimitError(e, "Couldn't join voice")
        } finally {
            setBusy(false)
        }
    }

    // keep the seat while connected; hang up if the month's minutes run out or the seat is gone
    useEffect(() => {
        if (!conn) return
        const t = setInterval(async () => {
            try {
                const r = await beat(room)
                if (!r.active) {
                    toast.message(r.reason === "limit" ? "This workspace has used its voice minutes for the month" : dm ? "You left the call" : "You left the voice room")
                    live.current = false
                    setConn(null)
                }
            } catch { /* a missed beat is fine; the next one catches up */ }
        }, BEAT_MS)
        return () => clearInterval(t)
    }, [conn, beat, room, dm])

    // leaving the channel or conversation hangs up
    useEffect(() => () => { if (live.current) void leave(room).catch(() => {}) }, [leave, room])

    if (!info) return null
    const people = info.people
    const inCall = !!conn
    if (!inCall && people.length === 0 && !busy) {
        return (
            <div className="flex items-center justify-between gap-3 border-b border-plum/10 bg-cream-soft px-4 py-2">
                <p className="flex items-center gap-2 text-xs text-ink/65"><Headphones aria-hidden className="size-4 text-brand" />{dm ? `Voice call with ${name ?? "them"}. Start it and they get a notification.` : "Voice room is empty. Start one and others can drop in."}</p>
                <Button type="button" size="sm" onClick={start} className="h-9 gap-1.5 rounded-lg bg-brand text-white hover:bg-brand-hover"><Headphones className="size-4" />{dm ? "Start call" : "Start voice"}</Button>
            </div>
        )
    }
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-plum/10 bg-cream-soft px-4 py-2" role="region" aria-label={dm ? "Voice call" : "Voice room"}>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                <p className="flex shrink-0 items-center gap-2 text-xs font-semibold text-ink"><Headphones aria-hidden className="size-4 text-brand" />{dm ? "Voice call" : "Voice room"}</p>
                {inCall ? (
                    <VoiceCall conn={conn} people={people} onDisconnected={() => { if (live.current) void hangUp() }} />
                ) : (
                    <ul className="flex min-w-0 flex-wrap items-center gap-x-3 text-xs font-medium text-ink/80">
                        {people.map((p) => <li key={p.memberId} className="truncate">{p.name}</li>)}
                    </ul>
                )}
            </div>
            <div className="flex items-center gap-3">
                {info.minutesLeft < 60 && <span className="text-[11px] text-ink/60">{info.minutesLeft} voice min left this month</span>}
                {inCall ? (
                    <Button type="button" size="sm" variant="outline" onClick={hangUp} className="h-9 gap-1.5 rounded-lg border-red-200 text-red-700 hover:bg-red-50"><PhoneOff className="size-4" />Leave</Button>
                ) : (
                    <Button type="button" size="sm" onClick={start} disabled={busy || info.full} className="h-9 gap-1.5 rounded-lg bg-brand text-white hover:bg-brand-hover">
                        {busy ? <Loader className="size-4 animate-spin" /> : <Headphones className="size-4" />}{info.full ? (dm ? "Call full" : "Room full") : dm ? "Join call" : "Join voice"}
                    </Button>
                )}
            </div>
        </div>
    )
}
