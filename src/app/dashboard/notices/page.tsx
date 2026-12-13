"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { errorMessage } from "@/lib/error-message"

// Sending to every customer at once deserves a plain screen and a confirmation, not a hidden command.
// Only an address in PLATFORM_ADMIN_EMAILS can open it; everyone else is told nothing exists here.
export default function NoticesPage() {
    const recent = useQuery(api.notices.listRecent, {})
    const send = useMutation(api.notices.send)
    const clear = useMutation(api.notices.clear)

    const [body, setBody] = useState("")
    const [level, setLevel] = useState<"incident" | "maintenance" | "update">("incident")
    const [hours, setHours] = useState(4)
    const [link, setLink] = useState("")
    const [push, setPush] = useState(false)
    const [busy, setBusy] = useState(false)

    if (recent === undefined) return <main className="p-10 text-sm text-ink/60">Loading…</main>
    if (recent === null) return <main className="p-10 text-sm text-ink/60">Nothing here.</main>

    const submit = async () => {
        if (!body.trim()) return
        if (!window.confirm(`Show this to everyone using WebflowX${push ? ", and send a push notification" : ""}?`)) return
        setBusy(true)
        try {
            await send({ body: body.trim(), level, hours, link: link.trim() || undefined, push })
            toast.success("Notice sent")
            setBody("")
            setLink("")
            setPush(false)
        } catch (e) {
            toast.error(errorMessage(e))
        } finally {
            setBusy(false)
        }
    }

    return (
        <main className="mx-auto w-full max-w-2xl p-6 sm:p-10">
            <h1 className="text-2xl font-bold tracking-tight text-ink">Tell everyone</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink/65">
                One notice, shown at the top of every workspace until it expires. Use it when something is broken, when
                you are about to break it on purpose, or for a change people would otherwise trip over.
            </p>

            <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-plum/12 bg-surface p-5">
                <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-ink">What is happening</span>
                    <textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value.slice(0, 300))}
                        rows={3}
                        placeholder="Meetings are failing to start. We know, and we are on it."
                        className="rounded-xl border border-plum/15 bg-cream-soft px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                    />
                    <span className="text-xs text-ink/65">{body.length}/300 · plain words, no jargon</span>
                </label>

                <div className="flex flex-wrap gap-4">
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">Kind</span>
                        <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="rounded-xl border border-plum/15 bg-cream-soft px-3 py-2 text-sm text-ink">
                            <option value="incident">Something is broken</option>
                            <option value="maintenance">Planned maintenance</option>
                            <option value="update">A change worth knowing</option>
                        </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">Show for</span>
                        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="rounded-xl border border-plum/15 bg-cream-soft px-3 py-2 text-sm text-ink">
                            {[1, 2, 4, 8, 24, 48, 72].map((h) => <option key={h} value={h}>{h} hour{h === 1 ? "" : "s"}</option>)}
                        </select>
                    </label>
                    <label className="flex flex-1 flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">Link (optional)</span>
                        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://webflowx.northfoundry.co/status"
                            className="rounded-xl border border-plum/15 bg-cream-soft px-3 py-2 text-sm text-ink outline-none focus:border-brand" />
                    </label>
                </div>

                <label htmlFor="notice-push" className="flex items-start gap-3 rounded-xl border border-plum/12 bg-cream-soft px-4 py-3">
                    <input id="notice-push" type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="mt-1 size-4 accent-brand" />
                    <span className="flex flex-col">
                        <span className="text-sm font-medium text-ink">Also send a push notification</span>
                        <span className="text-xs text-ink/65">Wakes a phone. Worth it when something is broken; not for &ldquo;we shipped a thing&rdquo;.</span>
                    </span>
                </label>

                <Button type="button" onClick={submit} disabled={busy || !body.trim()} className="self-start">
                    {busy ? "Sending…" : "Show this to everyone"}
                </Button>
            </div>

            <h2 className="mt-10 text-sm font-semibold text-ink">Recent</h2>
            <ul className="mt-3 flex flex-col gap-2">
                {recent.length === 0 && <li className="text-sm text-ink/60">Nothing sent yet.</li>}
                {recent.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 rounded-xl border border-plum/12 bg-surface px-4 py-3">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm text-ink">{n.body}</p>
                            <p className="mt-0.5 text-xs text-ink/65">
                                {n.level} · {n.live ? `showing until ${new Date(n.until).toLocaleString()}` : "finished"}
                            </p>
                        </div>
                        {n.live && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => clear({ id: n.id }).then(() => toast.success("Taken down"))}>
                                Take it down
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
        </main>
    )
}
