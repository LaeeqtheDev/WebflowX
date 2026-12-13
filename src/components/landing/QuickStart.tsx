import Link from "next/link";
import { ArrowRight, Hash, ListChecks } from "lucide-react";
import { Say } from "./audience";
import { Heading, Label, Reveal } from "./ui";
import { wrap } from "./tokens";
import { TEMPLATES } from "@/lib/templates";

// Static (no client JS): shows the one-click starter packs that live under Apps in the product.
export default function QuickStart() {
  return (
    <section id="templates" className="w-full bg-[#f7f2ee] py-16 md:py-24">
      <div className={wrap}>
        <Reveal>
          <Label><Say t={"Templates"} p={"Templates"} /></Label>
          <Heading className="mt-5 max-w-3xl"><Say t={"Pick a template when you sign up. Your workspace is ready."} p={"Pick your kind of team when you sign up. It is ready straight away."} /></Heading>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[#1b1017]/75">
            <Say t={"The sign-up steps let you pick a template. It adds the channels, first to-dos and a note, and you can change all of it later."} p={"The sign-up steps let you pick a template. It adds the chats, first to-dos and a note, and you can change it all later."} />
          </p>
        </Reveal>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...TEMPLATES].sort((a, b) => Number(b.key === "software") - Number(a.key === "software")).map((p) => (
            <li key={p.key} className="flex flex-col rounded-2xl border border-[#381d2a]/10 bg-white p-6 shadow-[0_1px_0_rgba(56,29,42,.04)]">
              <h3 className="text-[17px] font-semibold text-[#1b1017]">{p.name}</h3>
              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#1b1017]/70">{p.description}</p>
              <p className="mt-4 flex flex-wrap gap-1.5 text-xs font-medium text-[#381d2a]/80">
                {p.channels.slice(0, 3).map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[#f7f2ee] px-2.5 py-1"><Hash aria-hidden="true" className="h-3 w-3" />{t}</span>)}
              </p>
              <Link href={`/auth?mode=signup&next=${encodeURIComponent(`/dashboard?template=${p.key}`)}`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#c2370d] underline-offset-4 hover:underline">
                <Say t={"Use this template"} p={"Start with this"} /> <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-[#1b1017]/65">
          <span className="inline-flex items-center gap-1.5"><ListChecks aria-hidden="true" className="h-4 w-4 text-[#ff5018]" /><Say t={"Starter to-dos and a note"} p={"First to-dos and a note"} /></span>
          <Link href="/auth?mode=signup" className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#e8430f]">
            <Say t={"Start free"} p={"Start free"} /> <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
