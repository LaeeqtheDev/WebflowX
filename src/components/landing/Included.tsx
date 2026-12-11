import Link from "next/link"
import { Bot, Check, Headphones, Plug, Workflow } from "lucide-react"
import { Say } from "./audience"
import { Heading, Label, Reveal } from "./ui"
import { wrap } from "./tokens"

// What a flat price per workspace includes. Every item is something that ships today and appears on the pricing table.
const ITEMS = [
  { icon: Bot, t: <Say t={"AI help that grows with your team"} p={"A helper that grows with your team"} />, b: <Say t={"Agent runs scale with every person you add, and Help me do this turns a stuck task into steps and a first draft."} p={"The more people join, the more help you get. Stuck on a to-do? Get simple steps and a first draft."} /> },
  { icon: Headphones, t: <Say t={"Voice rooms in every channel"} p={"Talk in any channel"} />, b: <Say t={"Drop in and out with no meeting to schedule. Audio only, nothing recorded."} p={"Join a voice room whenever you like. Nothing is recorded."} /> },
  { icon: Workflow, t: <Say t={"Your own automation rules"} p={"Rules that do the boring parts"} />, b: <Say t={"When a task is done or a meeting ends, post a message or add a follow-up. Start from a ready-made rule."} p={"When a to-do is finished or a meeting ends, WebflowX posts a message or adds the next step for you."} /> },
  { icon: Plug, t: <Say t={"Apps and imports"} p={"Bring your tools and history"} />, b: <Say t={"Connect Zapier, Make and GitHub, and import from Slack, Discord and Notion."} p={"Connect the tools you use, and bring your old chats and pages with you."} /> },
]

export default function Included() {
  return (
    <section id="included" className="w-full bg-white py-16 md:py-28">
      <div className={wrap}>
        <Reveal variant="blur">
          <Label>Value for money</Label>
          <Heading className="mt-5 max-w-3xl">One flat price. Everything in it.</Heading>
          <p className="mt-4 max-w-2xl text-lg text-[#1b1017]/75">
            Plans are priced per workspace, not per person, so adding a teammate never raises your bill. Startup is $29 a month: for 20 people that is about $1.45 each.
          </p>
        </Reveal>
        <ul className="mt-10 grid gap-4 md:grid-cols-2">
          {ITEMS.map(({ icon: Icon, t, b }, i) => (
            <li key={i}>
              <Reveal delay={i * 100} variant="scale" className="h-full">
                <div className="lp-lift h-full rounded-3xl border border-[#381d2a]/12 bg-[#fbf9f7] p-6">
                  <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-xl bg-[#ff5018]/10 text-[#a82d0a]"><Icon className="size-5" /></span>
                  <h3 className="mt-4 text-lg font-semibold text-[#1b1017]">{t}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#1b1017]/70">{b}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-[#1b1017]/80">
          {["Cancel any time", "Full message history on every plan", "Free for up to 50 people, no card"].map((x) => (
            <li key={x} className="flex items-center gap-1.5"><Check className="size-4 text-emerald-600" aria-hidden="true" />{x}</li>
          ))}
          <li><Link href="/templates" className="font-semibold text-[#a82d0a] underline-offset-4 hover:underline">Start from a ready-made workspace</Link></li>
        </ul>
      </div>
    </section>
  )
}
