// Public and cheap on purpose: uptime monitors call this.
//
// It checks the pieces the app cannot work without, so a monitor pointed here notices a broken
// backend and not only a broken web server. 200 when everything answers, 503 when something does
// not, which is what a monitor watches for.
import { ConvexHttpClient } from "convex/browser"
import { api } from "../../../../convex/_generated/api"

export const dynamic = "force-dynamic"

const TIMEOUT_MS = 4_000

type Check = { name: string; ok: boolean; ms: number; note?: string }

const timed = async (name: string, run: () => Promise<unknown>): Promise<Check> => {
    const started = Date.now()
    try {
        await Promise.race([run(), new Promise((_, no) => setTimeout(() => no(new Error("timed out")), TIMEOUT_MS))])
        return { name, ok: true, ms: Date.now() - started }
    } catch (e) {
        return { name, ok: false, ms: Date.now() - started, note: e instanceof Error && e.message === "timed out" ? "timed out" : "unreachable" }
    }
}

export async function GET() {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL
    const checks: Check[] = [{ name: "web", ok: true, ms: 0 }]

    // One cheap public read. If the database is down or unreachable, nothing in the app works.
    checks.push(await timed("database", async () => {
        if (!url) throw new Error("not configured")
        await new ConvexHttpClient(url).query(api.push.config, {})
    }))

    // Configuration, not a live call: meetings and voice cannot start without it. Read the same way the
    // meeting routes read it, or a deployment that sets only LIVEKIT_URL would be reported as broken.
    const livekit = process.env.LIVEKIT_URL ?? process.env.NEXT_PUBLIC_LIVEKIT_URL
    checks.push({ name: "meetings", ok: !!livekit, ms: 0, note: livekit ? undefined : "not configured" })

    const ok = checks.every((c) => c.ok)
    return Response.json(
        { ok, service: "webflowx-web", time: new Date().toISOString(), checks },
        { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
    )
}
