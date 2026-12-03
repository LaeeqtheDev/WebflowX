import { Say } from "./audience";
import React from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Reveal } from "./ui";
import { wrap } from "./tokens";

const points = [<Say key="s44" t={"Free plan, no card needed"} p={"Free to start, no bank card"} />, <Say key="s43" t={"14-day trial of any paid plan"} p={"Try any paid plan free for 14 days"} />, <Say key="s42" t={"AI agents included in every plan"} p={"AI helpers in every plan"} />, <Say key="s41" t={"Cancel or export any time"} p={"Cancel or download your data any time"} />];

// The last push before the footer: one clear ask.
export default function FinalCta() {
  return (
    <section className="w-full bg-[#f7f2ee] py-14 md:py-28">
      <div className={wrap}>
        <Reveal variant="scale">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#381d2a] px-6 py-14 text-center text-white sm:px-12 md:py-20">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse 60% 70% at 50% 0%, rgba(255,80,24,0.28), rgba(255,80,24,0) 70%)" }} />
            <div aria-hidden="true" className="lp-glow" />
            <h2 className="lp-h relative mx-auto max-w-3xl text-[2.4rem] sm:text-5xl md:text-6xl"><Say t={"Stop chasing follow-ups. Let the agents do it."} p={"Stop reminding people. Let the helpers do it."} /></h2>
            <p className="relative mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-white/85">
              <Say t={"Bring your team into one workspace today. Your next meeting can assign its own tasks."} p={"Bring your team together today. After your next meeting, everyone knows what to do."} />
            </p>
            <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/auth?mode=signup" className="inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-7 py-4 text-[16px] font-semibold text-white transition-colors hover:bg-[#ff6a3a]">
                Start free <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#pricing" className="rounded-lg border border-white/25 px-7 py-4 text-[16px] font-semibold text-white transition-colors hover:bg-white/10">
                Compare plans
              </a>
            </div>
            <ul className="relative mx-auto mt-8 flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-white/80">
              {points.map((p, i) => (
                <li key={i} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-[#ff8a63]" aria-hidden="true" />{p}</li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
