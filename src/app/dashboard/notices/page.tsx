"use client"

import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { BellRing, Check, Clock, Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { NOTICE_KINDS, NoticeBar, type NoticeLevel } from "@/components/notice-bar"
import { errorMessage } from "@/lib/error-message"

const LEVELS = Object.keys(NOTICE_KINDS) as NoticeLevel[]
const DURATIONS = [1, 2, 4, 8, 24, 48, 72]
const MAX = 300

// Written for 3am: when something is down the words are the hard part, so there is a starting point for
// each kind. They say only what is true of any outage; the specifics are for the sender to fill in.
const STARTERS: { label: string; level: NoticeLevel; hours: number; body: string; push: boolean }[] = [
    { label: "Something is down", level: "incident", hours: 4, push: true, body: "We are having trouble with WebflowX. We know about it and are working on it. Your data is safe." },
    { label: "Maintenance tonight", level: "maintenance", hours: 24, push: false, body: "Planned maintenance tonight. WebflowX may be unavailable for a few minutes. Nothing you have saved will be lost." },
    { label: "Back to normal", level: "update", hours: 2, push: false, body: "WebflowX is working normally again. Thanks for your patience." },
]

const field = "rounded-xl border border-plum/15 bg-cream-soft px-3 py-2 text-sm text-ink outline-none focus:border-brand focus-visible:ring-2 focus-visible:ring-brand/30"

const timeLeft = (until: number) => {
    const mins = Math.max(0, Math.round((until - Date.now()) / 60_000))
    if (mins < 60) return `${mins} min left`
    const h = Math.round(mins / 60)
    return h < 48 ? `${h} h left` : `${Math.round(h / 24)} days left`
}

// Sending to every customer at once deserves a plain screen, a preview of exactly what they will see, and a
// confirmation. Only an address in PLATFORM_ADMIN_EMAILS can use it; everyone else is told nothing exists here.
export default function NoticesPage() {
    const allowed = useQuery(api.notices.canSend, {})
    const recent = useQuery(api.notices.listRecent, allowed ? {} : "skip")
    const send = useMutation(api.notices.send)
    const clear = useMutation(api.notices.clear)

    const [body, setBody] = useState("")
    const [level, setLevel] = useState<NoticeLevel>("incident")
    const [hours, setHours] = useState(4)
    const [link, setLink] = useState("")
    const [push, setPush] = useState(false)
    const [busy, setBusy] = useState(false)
    const [confirming, setConfirming] = useState(false)

    if (allowed === undefined) return <main className="p-10 text-sm text-ink/65">Loading…</main>
    if (!allowed) return <main className="p-10 text-sm text-ink/65">Nothing here.</main>

    const ready = body.trim().length > 0
    const live = recent?.find((n) => n.live)

    const submit = async () => {
        setBusy(true)
        try {
            await send({ body: body.trim(), level, hours, link: link.trim() || undefined, push })
            toast.success(push ? "Sent, and push notifications are on their way" : "Now showing in every workspace")
            setBody(""); setLink(""); setPush(false); setConfirming(false)
        } catch (e) {
            toast.error(errorMessage(e))
            setConfirming(false)
        } finally {
            setBusy(false)
        }
    }

    return (
        <main className="mx-auto w-full max-w-5xl p-5 sm:p-10">
            <h1 className="text-2xl font-bold tracking-tight text-ink">Tell everyone</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/70">
                One notice, shown at the top of every workspace until it expires. A new one replaces the old. Use it when something
                is broken, when you are about to break it on purpose, or for a change people would otherwise trip over.
            </p>

            {live && (
                <div className="mt-5 overflow-hidden rounded-xl border border-plum/12">
                    <p className="flex items-center gap-2 bg-surface px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-ink/65">
                        <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-emerald-500" /></span>
                        Showing to everyone now · {timeLeft(live.until)}
                    </p>
                    <div className="bg-surface pt-2"><NoticeBar level={live.level} body={live.body} /></div>
                    <div className="flex justify-end bg-surface px-4 py-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => clear({ id: live.id }).then(() => toast.success("Taken down")).catch((e) => toast.error(errorMessage(e)))}>
                            Take it down
                        </Button>
                    </div>
                </div>
            )}

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
                <div className="flex flex-col gap-5 rounded-2xl border border-plum/12 bg-surface p-5">
                    <div>
                        <p className="text-sm font-medium text-ink">Start from</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {STARTERS.map((s) => (
                                <button key={s.label} type="button" onClick={() => { setBody(s.body); setLevel(s.level); setHours(s.hours); setPush(s.push) }}
                                    className="rounded-full border border-plum/15 bg-cream-soft px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand hover:text-brand focus-visible:ring-2 focus-visible:ring-brand/30">
                                    {s.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <fieldset>
                        <legend className="text-sm font-medium text-ink">What kind</legend>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                            {LEVELS.map((l) => {
                                const k = NOTICE_KINDS[l]
                                const Icon = k.icon
                                const on = level === l
                                return (
                                    <label key={l} className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-brand/30 ${on ? k.pick : "border-plum/12 bg-cream-soft hover:border-plum/30"}`}>
                                        <input type="radio" name="kind" value={l} checked={on} onChange={() => setLevel(l)} className="sr-only" />
                                        <span className="flex items-center gap-2 text-sm font-semibold text-ink"><Icon aria-hidden className={`size-4 ${k.mark}`} />{k.tag}</span>
                                        <span className="text-xs leading-snug text-ink/70">{k.hint}</span>
                                    </label>
                                )
                            })}
                        </div>
                    </fieldset>

                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">What is happening</span>
                        <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, MAX))} rows={4}
                            placeholder="Meetings are failing to start. We know, and we are on it." className={field} />
                        <span className={`text-xs ${body.length > MAX - 30 ? "font-semibold text-amber-800 dark:text-amber-300" : "text-ink/65"}`}>{body.length}/{MAX} · plain words, no jargon</span>
                    </label>

                    <fieldset>
                        <legend className="flex items-center gap-1.5 text-sm font-medium text-ink"><Clock aria-hidden className="size-3.5" />Show for</legend>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {DURATIONS.map((h) => (
                                <label key={h} className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold focus-within:ring-2 focus-within:ring-brand/30 ${hours === h ? "border-brand bg-brand text-white" : "border-plum/15 bg-cream-soft text-ink hover:border-plum/35"}`}>
                                    <input type="radio" name="hours" checked={hours === h} onChange={() => setHours(h)} className="sr-only" />
                                    {h < 24 ? `${h} h` : `${h / 24} day${h === 24 ? "" : "s"}`}
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    <label className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-ink">Link <span className="font-normal text-ink/65">(optional, shown as &ldquo;Details&rdquo;)</span></span>
                        <input value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://webflowx.northfoundry.co/status" className={field} />
                    </label>

                    <label htmlFor="notice-push" className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 focus-within:ring-2 focus-within:ring-brand/30 ${push ? "border-brand/50 bg-brand/[0.07]" : "border-plum/12 bg-cream-soft"}`}>
                        <input id="notice-push" type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="mt-1 size-4 accent-brand" />
                        <span className="flex flex-col">
                            <span className="flex items-center gap-1.5 text-sm font-medium text-ink"><BellRing aria-hidden className="size-3.5" />Also send a push notification</span>
                            <span className="text-xs text-ink/70">Wakes a phone, but only for people who turned push on. Worth it when something is broken; not for &ldquo;we shipped a thing&rdquo;.</span>
                        </span>
                    </label>
                </div>

                <div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
                    <div>
                        <p className="text-sm font-medium text-ink">What people will see</p>
                        <div className="mt-2 overflow-hidden rounded-xl border border-plum/12 bg-surface">
                            <div className="flex items-center gap-1.5 border-b border-plum/10 px-3 py-2" aria-hidden>
                                <span className="size-2 rounded-full bg-ink/15" /><span className="size-2 rounded-full bg-ink/15" /><span className="size-2 rounded-full bg-ink/15" />
                                <span className="ml-2 h-2 w-24 rounded bg-ink/10" />
                            </div>
                            <NoticeBar level={level} body={body.trim()} link={link.trim() || undefined} onDismiss={() => {}} />
                            <div className="space-y-2 p-4" aria-hidden>
                                <div className="h-2.5 w-2/5 rounded bg-ink/10" /><div className="h-2.5 w-4/5 rounded bg-ink/[0.07]" /><div className="h-2.5 w-3/5 rounded bg-ink/[0.07]" />
                            </div>
                        </div>
                    </div>
                    {push && (
                        <div>
                            <p className="text-sm font-medium text-ink">And on their phone</p>
                            <div className="mt-2 flex gap-3 rounded-2xl border border-plum/12 bg-surface p-3 shadow-sm">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">W</span>
                                <span className="min-w-0">
                                    <span className="block text-sm font-semibold text-ink">{level === "incident" ? "WebflowX is having trouble" : level === "maintenance" ? "Planned maintenance" : "WebflowX update"}</span>
                                    <span className="block text-sm leading-snug text-ink/75">{(body.trim() || "Your message appears here.").slice(0, 160)}</span>
                                </span>
                            </div>
                        </div>
                    )}
                    <Button type="button" size="lg" onClick={() => setConfirming(true)} disabled={!ready} className="gap-2 self-start">
                        <Send aria-hidden className="size-4" />Review and send
                    </Button>
                </div>
            </div>

            <h2 className="mt-10 text-sm font-semibold text-ink">Recent</h2>
            <ul className="mt-3 flex flex-col gap-2">
                {recent === undefined && <li className="text-sm text-ink/65">Loading…</li>}
                {recent?.length === 0 && <li className="text-sm text-ink/65">Nothing sent yet.</li>}
                {recent?.map((n) => {
                    const k = NOTICE_KINDS[n.level]
                    return (
                        <li key={n.id} className="flex items-start gap-3 rounded-xl border border-plum/12 bg-surface px-4 py-3">
                            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${n.live ? k.dot : "bg-ink/20"}`} />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm text-ink">{n.body}</p>
                                <p className="mt-0.5 text-xs text-ink/65">
                                    {k.tag} · {n.live ? `live, ${timeLeft(n.until)}` : `ended ${new Date(n.until).toLocaleString()}`}
                                </p>
                            </div>
                        </li>
                    )
                })}
            </ul>

            <Dialog open={confirming} onOpenChange={(o) => !busy && setConfirming(o)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Show this to everyone using WebflowX?</DialogTitle>
                        <DialogDescription>
                            It appears at the top of every workspace for {hours < 24 ? `${hours} hour${hours === 1 ? "" : "s"}` : `${hours / 24} day${hours === 24 ? "" : "s"}`}
                            {live ? ", and replaces the notice that is showing now" : ""}.{push ? " Phones with push turned on will get a notification too." : ""}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="overflow-hidden rounded-xl border border-plum/12">
                        <NoticeBar level={level} body={body.trim()} link={link.trim() || undefined} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={busy}>Go back</Button>
                        <Button type="button" onClick={submit} disabled={busy} className="gap-2">
                            {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}
                            {busy ? "Sending…" : "Yes, show it"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    )
}
