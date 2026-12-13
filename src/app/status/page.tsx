import type { Metadata } from "next"
import Link from "next/link"
import { headers } from "next/headers"

export const metadata: Metadata = {
  title: "Status",
  description: "Whether WebflowX is working right now: the web app, the database behind it, and meetings and voice.",
  alternates: { canonical: "/status" },
  openGraph: { title: "Status | WebflowX", description: "Whether WebflowX is working right now.", url: "/status" },
}

// Always checked when someone opens the page; a cached answer would be worse than none.
export const dynamic = "force-dynamic"

type Check = { name: string; ok: boolean; ms: number; note?: string }
type Health = { ok: boolean; time: string; checks: Check[] }

const LABELS: Record<string, { title: string; what: string }> = {
  web: { title: "The website and app", what: "Pages load and sign-in works." },
  database: { title: "Messages, tasks and documents", what: "Everything you read or write is stored here." },
  meetings: { title: "Meetings and voice rooms", what: "Video calls, voice rooms and live captions." },
}

const read = async (): Promise<Health | null> => {
  try {
    const h = await headers()
    const host = h.get("host")
    if (!host) return null
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
    const res = await fetch(`${proto}://${host}/api/health`, { cache: "no-store" })
    return (await res.json()) as Health
  } catch {
    return null
  }
}

const Dot = ({ ok }: { ok: boolean }) => (
  <span aria-hidden className={`mt-1.5 inline-block size-2.5 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
)

export default async function StatusPage() {
  const health = await read()
  const checks = health?.checks ?? []
  const allOk = !!health?.ok

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a82d0a]">Status</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight text-[#1b1017]">
        {!health ? "We could not check just now" : allOk ? "Everything is working" : "Something is not working"}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-[#1b1017]/70">
        {!health
          ? "This page could not reach our own health check. That may mean the site is having trouble, or just that this one request failed. Try again in a minute."
          : allOk
            ? "Checked the moment you opened this page. If WebflowX is slow or broken for you while this says everything is fine, the problem may be between you and us — tell us and we will look."
            : "One of the parts below is not answering. We are looking at it. You can keep this page open and reload it."}
        {health && (
          <>
            {" "}Last checked <time dateTime={health.time}>{new Date(health.time).toUTCString()}</time>.
          </>
        )}
      </p>

      <ul className="mt-8 flex flex-col divide-y divide-[#381d2a]/10 rounded-2xl border border-[#381d2a]/12 bg-white">
        {checks.length === 0 && <li className="px-5 py-5 text-sm text-[#1b1017]/65">No checks could be run.</li>}
        {checks.map((c) => {
          const label = LABELS[c.name] ?? { title: c.name, what: "" }
          return (
            <li key={c.name} className="flex items-start gap-3 px-5 py-4">
              <Dot ok={c.ok} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#1b1017]">{label.title}</p>
                {label.what && <p className="mt-0.5 text-[13px] text-[#1b1017]/65">{label.what}</p>}
              </div>
              <span className={`shrink-0 text-sm font-semibold ${c.ok ? "text-emerald-700" : "text-red-700"}`}>
                {c.ok ? "Working" : c.note === "not configured" ? "Not set up" : "Not answering"}
              </span>
            </li>
          )
        })}
      </ul>

      <div className="mt-8 rounded-2xl border border-[#381d2a]/12 bg-[#f7f2ee] p-5">
        <h2 className="text-sm font-semibold text-[#1b1017]">What this page is, and what it is not</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[#1b1017]/70">
          It checks, right now, that the app is serving pages and that the database behind it answers. It is not a
          history of past outages, and we do not promise an uptime figure in a contract. If something is wrong and this
          page says otherwise, email{" "}
          <a className="font-semibold text-[#a82d0a] underline-offset-2 hover:underline" href="mailto:support@northfoundry.co">support@northfoundry.co</a>.
        </p>
        <p className="mt-3 text-[13.5px] text-[#1b1017]/70">
          Read more about <Link className="font-semibold text-[#a82d0a] underline-offset-2 hover:underline" href="/security">how we protect your data</Link>.
        </p>
      </div>
    </main>
  )
}
