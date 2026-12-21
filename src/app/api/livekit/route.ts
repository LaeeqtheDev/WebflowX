import { AccessToken, TrackSource } from "livekit-server-sdk"
import { NextRequest, NextResponse } from "next/server"
import { fetchQuery } from "convex/nextjs"
import { api } from "../../../../convex/_generated/api"
import { getAuthToken, unauthorized, limited, tooMany } from "@/lib/api-guard"

export async function GET(req: NextRequest) {
    try {
        const token = await getAuthToken()
        if (!token) return unauthorized()

        const room = req.nextUrl.searchParams.get("room")
        if (!room || room.length > 200) {
            return NextResponse.json({ error: "Missing room" }, { status: 400 })
        }

        const apiKey = process.env.LIVEKIT_API_KEY
        const apiSecret = process.env.LIVEKIT_API_SECRET
        const wsUrl = process.env.LIVEKIT_URL ?? process.env.NEXT_PUBLIC_LIVEKIT_URL

        const missing = [
            !apiKey && "LIVEKIT_API_KEY",
            !apiSecret && "LIVEKIT_API_SECRET",
            !wsUrl && "LIVEKIT_URL",
        ].filter(Boolean)
        if (missing.length) {
            console.error(`[livekit] missing env: ${missing.join(", ")} (add to .env.local and restart npm run dev)`)
            return NextResponse.json(
                { error: `LiveKit is not configured (missing ${missing.join(", ")})` },
                { status: 500 }
            )
        }

        // Voice rooms (one per channel or direct message): audio only, and only for someone who has joined through the app.
        if (room.startsWith("voice-")) {
            const v = await fetchQuery(api.voice.authorizeRoom, { room }, { token })
            if (!v) return NextResponse.json({ error: "You can't join this voice room" }, { status: 403 })
            if (!(await limited(token, "livekit", v.identity))) return tooMany()
            const at = new AccessToken(apiKey!, apiSecret!, { identity: v.identity, name: v.name, ttl: "2h" })
            at.addGrant({ roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] })
            return NextResponse.json({ token: await at.toJwt(), url: wsUrl })
        }

        // Identity and display name come from the signed-in user, never from the query string.
        const who = await fetchQuery(api.meetings.authorizeRoom, { roomName: room }, { token })
        if (!who) {
            return NextResponse.json(
                { error: "You can't join this meeting. It may have ended, be full, or have reached your plan's meeting length." },
                { status: 403 }
            )
        }

        if (!(await limited(token, "livekit", who.identity))) return tooMany()

        // The token lasts only as long as the plan allows this call to run, so a forgotten tab cannot
        // keep billing us: when it expires the browser asks again and the server decides afresh.
        const ttlMinutes = Math.max(1, Math.min(who.oneToOne ? 16 : 60, who.minutesLeft ?? 60))
        const at = new AccessToken(apiKey!, apiSecret!, {
            identity: who.identity,
            name: who.name,
            metadata: JSON.stringify({ host: who.host, minutesLeft: who.minutesLeft, capMinutes: who.capMinutes }),
            ttl: `${ttlMinutes}m`,
        })
        at.addGrant({
            roomJoin: true,
            room,
            canPublish: true,
            canSubscribe: true,
            canPublishData: true,
        })

        return NextResponse.json({ token: await at.toJwt(), url: wsUrl })
    } catch (e) {
        console.error("[livekit] token error:", e)
        return NextResponse.json(
            { error: "Could not create a meeting token. Check the server log." },
            { status: 500 }
        )
    }
}
