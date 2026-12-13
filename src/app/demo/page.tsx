import type { Metadata } from "next"
import Link from "next/link"
import { CalendarCheck, MessagesSquare, ShieldCheck, Users } from "lucide-react"

export const metadata: Metadata = {
  title: "Book a demo",
  description: "See WebflowX with your own team's work in a short walkthrough. For teams of about 20 or more, or anyone choosing between Growth, Enterprise and a Custom plan.",
  alternates: { canonical: "/demo" },
  openGraph: { title: "Book a demo | WebflowX", description: "A short walkthrough of WebflowX using your team's real work.", url: "/demo" },
}

const MAIL = "mailto:sales@northfoundry.co?subject=WebflowX%20demo&body=" + encodeURIComponent(
  "Hi,\n\nI'd like a short WebflowX demo.\n\nTeam name:\nHow many people:\nWhat we use today (chat, tasks, docs, meetings):\nWhat we want to fix first:\nBest days and times (include our time zone):\n",
)

const POINTS = [
  { icon: Users, title: "Built around your team", body: "Tell us how you work today and we show those exact steps in WebflowX, not a generic tour." },
  { icon: MessagesSquare, title: "Move from your current tools", body: "We show how a chat app, a task tool and a notes app come into one place, and what a move involves." },
  { icon: ShieldCheck, title: "Security and plan questions", body: "Bring your questions about access, data and which plan fits. We answer them live or in writing." },
]

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-[#fbf9f7] text-[#1b1017]">
      <header className="border-b border-[#381d2a]/10 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="font-semibold">WebflowX</Link>
          <Link href="/auth?mode=signup" className="whitespace-nowrap rounded-full bg-[#381d2a] px-4 py-1.5 text-sm font-medium text-white">Start free</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#a82d0a]">Book a demo</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">See it with your own team&apos;s work</h1>
        <p className="mt-5 max-w-xl text-lg text-[#1b1017]/75">
          A short call with the people who build WebflowX. Best if your team is about 20 or more, or you are choosing between Growth, Enterprise and a Custom plan. Small team? Starting free is quicker.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <a href={MAIL} className="inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-6 py-3 text-sm font-semibold text-white hover:bg-[#e6430f]">
            <CalendarCheck className="size-4" aria-hidden /> Request a demo by email
          </a>
          <Link href="/#pricing" className="text-sm font-semibold text-[#a82d0a] underline-offset-4 hover:underline">Compare plans first</Link>
        </div>
        <p className="mt-3 text-sm text-[#1b1017]/65">The email opens ready to send to sales@northfoundry.co. We reply within two working days with times to choose from.</p>

        <ul className="mt-12 grid gap-4 sm:grid-cols-3">
          {POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-2xl border border-[#381d2a]/10 bg-white p-5">
              <span aria-hidden className="flex size-10 items-center justify-center rounded-xl bg-[#ff5018]/10 text-[#a82d0a]"><Icon className="size-5" /></span>
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#1b1017]/70">{body}</p>
            </li>
          ))}
        </ul>

        <p className="mt-12 text-sm text-[#1b1017]/65">
          Prefer to try it yourself? <Link href="/auth?mode=signup" className="font-semibold text-[#a82d0a] underline-offset-4 hover:underline">Start free</Link>, no card needed. Questions: <a href="mailto:support@northfoundry.co" className="font-semibold text-[#a82d0a] underline-offset-4 hover:underline">support@northfoundry.co</a>.
        </p>
      </main>
    </div>
  )
}
