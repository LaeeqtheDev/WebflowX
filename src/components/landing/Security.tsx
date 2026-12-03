import { Say } from "./audience";
import React from "react";
import Link from "next/link";
import { ArrowRight, Download, KeyRound, Lock, ScrollText, ShieldCheck, UserCog } from "lucide-react";
import { Label, Reveal } from "./ui";
import { wrap } from "./tokens";

// Short reassurance for buyers; the full detail (and what isn't offered yet) is on /security.
const points = [
  { icon: UserCog, t: <Say t={"Roles and custom permissions"} p={"Choose who can do what"} />, b: <Say t={"Four built-in roles, or build your own from 14 permissions."} p={"Pick from four ready-made access levels, or create your own."} /> },
  { icon: ShieldCheck, t: <Say t={"Checked on the server"} p={"Rules that can’t be dodged"} />, b: <Say t={"Permissions are enforced in the backend, not just hidden in the interface."} p={"Access rules are checked by our system itself, not just by hiding buttons."} /> },
  { icon: Lock, t: <Say t={"Private and read-only channels"} p={"Private chats and announcements"} />, b: <Say t={"Lock a channel to chosen members, or make it announcements-only."} p={"Keep a group chat to chosen people, or let only some people post."} /> },
  { icon: KeyRound, t: <Say t={"Two-step verification"} p={"Extra sign-in protection"} />, b: <Say t={"For anyone, and required for everyone on Growth and Enterprise."} p={"Add a code from your phone when signing in. Bigger plans can make it compulsory."} /> },
  { icon: ScrollText, t: <Say t={"Audit log"} p={"A history of changes"} />, b: <Say t={"Role, channel, invite, member and ownership changes are on record."} p={"See who changed access, invited someone or removed them."} /> },
  { icon: Download, t: <Say t={"Your data, exportable"} p={"Your information stays yours"} />, b: <Say t={"Export the workspace any time. No lock-in."} p={"Download your team’s information whenever you like. You’re never stuck with us."} /> },
];

export default function SecuritySection() {
  return (
    <section id="security" className="w-full bg-white py-14 md:py-24">
      <div className={wrap}>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <Reveal>
            <Label><Say t={"Security and control"} p={"Safety and control"} /></Label>
            <h2 className="lp-h mt-5 text-3xl text-[#1b1017] sm:text-4xl">You decide who sees and does what.</h2>
            <Link href="/security" className="mt-6 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#a82d0a] hover:text-[#ff5018]">
              How we protect your workspace <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {points.map(({ icon: Icon, t, b }, i) => (
              <li key={i}>
                <Reveal delay={(i % 3) * 60} className="flex gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#ff5018]" aria-hidden="true" />
                  <span>
                    <span className="block text-[15px] font-semibold text-[#1b1017]">{t}</span>
                    <span className="mt-1 block text-[14px] leading-relaxed text-[#1b1017]/65">{b}</span>
                  </span>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
