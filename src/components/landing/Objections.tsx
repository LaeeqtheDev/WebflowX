import Link from "next/link";
import { ArrowRight, Download, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { Say } from "./audience";
import { Heading, Label, Reveal } from "./ui";
import { wrap } from "./tokens";

// The four reasons teams stall right before signing up, answered in one place next to the price.
const answers = [
  {
    icon: Wallet,
    q: <Say t={"“We already pay for Slack and Notion.”"} p={"“We already pay for other apps.”"} />,
    a: <Say t={"Keep them while you try this. Most teams run both for a fortnight, then cancel the ones they stopped opening. You are not locked into anything on day one."} p={"Keep them while you try this. Most teams use both for two weeks, then cancel what they stopped opening."} />,
  },
  {
    icon: RefreshCw,
    q: <Say t={"“Moving everything sounds like a week of work.”"} p={"“Moving everything sounds like a lot of work.”"} />,
    a: <Say t={"An afternoon. Import your channels from a Slack export and your pages from a Notion export, pick a template, send one invite link."} p={"An afternoon. Bring your old chats and pages across, pick a template and send your team one link."} />,
  },
  {
    icon: ShieldCheck,
    q: <Say t={"“Can we trust AI with our workspace?”"} p={"“Can we trust the AI helpers?”"} />,
    a: <Say t={"Agents are off until an admin switches them on, they can be set to suggest and wait for approval, they never read direct messages, and every action is in the audit log."} p={"The helpers stay off until an admin turns them on, they can ask before doing anything, they never read private messages, and every action is recorded."} />,
  },
  {
    icon: Download,
    q: <Say t={"“What if it does not work out?”"} p={"“What if it does not work out?”"} />,
    a: <Say t={"Cancel in one click and export the whole workspace whenever you like. No notice period, no call with a retentions team, no lock-in."} p={"Cancel in one click and download everything whenever you like. No notice period and no phone call."} />,
  },
];

export default function Objections() {
  return (
    <section id="objections" className="w-full bg-white py-16 md:py-24">
      <div className={wrap}>
        <Reveal>
          <Label><Say t={"Before you switch"} p={"Before you switch"} /></Label>
          <Heading className="mt-5 max-w-3xl"><Say t={"The four things teams ask us first."} p={"The four things teams ask us first."} /></Heading>
        </Reveal>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2">
          {answers.map(({ icon: Icon, q, a }, i) => (
            <li key={i} className="rounded-2xl border border-[#381d2a]/10 bg-[#fbf9f7] p-6">
              <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ff5018]/10 text-[#c2370d]">
                <Icon className="h-5 w-5" />
              </span>
              <p className="mt-4 text-[17px] font-semibold leading-snug text-[#1b1017]">{q}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-[#1b1017]/75">{a}</p>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/auth?mode=signup" className="inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#e8430f]">
            <Say t={"Try it with your team"} p={"Try it with your team"} /> <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
          <span className="text-sm text-[#1b1017]/65">
            <Say t={"Free for up to 10 people. 14-day trial of any paid plan, no card needed."} p={"Free for up to 10 people. Try any paid plan free for 14 days, no bank card."} />
          </span>
        </div>
      </div>
    </section>
  );
}
