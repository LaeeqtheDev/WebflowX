import type { Metadata } from "next"
import Link from "next/link"
import { CalendarCheck, ClipboardCheck, GraduationCap, LayoutTemplate, Users } from "lucide-react"

export const metadata: Metadata = {
  title: "We set it up for you",
  description: "Done-for-you WebflowX setup: your channels, tasks and templates built for your team, and a short walkthrough for your people. Starts from $150, one time.",
  alternates: { canonical: "/setup" },
  openGraph: { title: "We set WebflowX up for you", description: "Your channels, tasks and templates built for your team, plus a walkthrough for your people.", url: "/setup" },
}

const MAIL = "mailto:sales@northfoundry.co?subject=WebflowX%20setup&body=" + encodeURIComponent(
  "Hi,\n\nI'd like WebflowX set up for my team.\n\nTeam name:\nHow many people:\nWhat we use today (chat, tasks, docs, meetings):\nWhat the team does (for example dispatch, agency, class):\nWhat's most broken right now:\nBest days and times for a short call (include our time zone):\n",
)

const STEPS = [
  { icon: CalendarCheck, title: "A short call", body: "You tell us how your team works today and what keeps going wrong." },
  { icon: LayoutTemplate, title: "We build it", body: "Channels, to-do lists, notes and rules set up the way your team works, from a ready-made workspace for dispatch, agencies or classes." },
  { icon: GraduationCap, title: "We walk your people through it", body: "A short session for the team, so nobody has to figure it out alone." },
]

const INCLUDED = [
  "Your workspace, channels and roles set up",
  "Starter to-dos with names and dates",
  "A few automation rules for the jobs people forget",
  "Your Slack, Discord or Notion history imported if you want it",
  "A short walkthrough for your team",
]

export default function SetupPage() {
  return (
    <div className="min-h-screen bg-[#fbf9f7] text-[#1b1017]">
      <header className="border-b border-[#381d2a]/10 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="font-semibold">WebflowX</Link>
          <Link href="/auth?mode=signup" className="whitespace-nowrap rounded-full bg-[#381d2a] px-4 py-1.5 text-sm font-medium text-white">Start free</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#a82d0a]">Done-for-you setup</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">We set it up for you</h1>
        <p className="mt-5 max-w-xl text-lg text-[#1b1017]/75">
          No time to move your team over? We build your WebflowX workspace and show your people how to use it, so you start with a team that is ready, not an empty screen.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <a href={MAIL} className="inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-6 py-3 text-sm font-semibold text-white hover:bg-[#e6430f]">
            <ClipboardCheck className="size-4" aria-hidden /> Ask for setup by email
          </a>
          <Link href="/templates" className="text-sm font-semibold text-[#a82d0a] underline-offset-4 hover:underline">See the ready-made workspaces</Link>
        </div>
        <p className="mt-3 text-sm text-[#1b1017]/65">The email opens ready to send to sales@northfoundry.co. Setup starts from $150, one time, and we confirm the exact price after the short call. It is separate from your WebflowX plan, and you can cancel your plan any time.</p>

        <ul className="mt-12 grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="rounded-2xl border border-[#381d2a]/10 bg-white p-5">
              <span aria-hidden className="flex size-10 items-center justify-center rounded-xl bg-[#ff5018]/10 text-[#a82d0a]"><Icon className="size-5" /></span>
              <h2 className="mt-4 font-semibold"><span className="mr-1.5 text-[#1b1017]/50">{i + 1}.</span>{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#1b1017]/70">{body}</p>
            </li>
          ))}
        </ul>

        <section aria-labelledby="inc-h" className="mt-12 rounded-2xl border border-[#381d2a]/10 bg-white p-6">
          <h2 id="inc-h" className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5 text-[#a82d0a]" aria-hidden />What&apos;s included</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] text-[#1b1017]/80">{INCLUDED.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="mt-4 text-sm text-[#1b1017]/65">Moving a large team or several workspaces? Ask for a quote and tell us the size.</p>
        </section>

        <p className="mt-12 text-sm text-[#1b1017]/65">
          Rather do it yourself? <Link href="/auth?mode=signup" className="font-semibold text-[#a82d0a] underline-offset-4 hover:underline">Start free</Link>, no card needed, and pick a template. Questions: <a href="mailto:support@northfoundry.co" className="font-semibold text-[#a82d0a] underline-offset-4 hover:underline">support@northfoundry.co</a>.
        </p>
      </main>
    </div>
  )
}
