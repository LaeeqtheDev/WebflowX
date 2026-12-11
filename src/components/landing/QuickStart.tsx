import Link from "next/link";
import { ArrowRight, Hash, ListChecks, Workflow } from "lucide-react";
import { Say } from "./audience";
import { Heading, Label, Reveal } from "./ui";
import { wrap } from "./tokens";

const packs = [
  { name: "Dispatch and logistics", line: "Loads, drivers and issues, with finished loads cheered and a to-do after every meeting.", tags: ["#loads", "#drivers", "#issues"] },
  { name: "Class or study group", line: "Homework, questions and announcements in one place, plus an idea board.", tags: ["#homework", "#questions", "#announcements"] },
  { name: "Agency", line: "Client, delivery and design channels with a kickoff checklist and a brief template.", tags: ["#clients", "#delivery", "#design"] },
  { name: "Software team", line: "Engineering, releases and bugs with a starter backlog and a bug report template.", tags: ["#engineering", "#releases", "#bugs"] },
  { name: "Startup", line: "A lean set of channels, the quarter's goals as tasks and a weekly update note.", tags: ["#product", "#growth", "#ideas"] },
  { name: "Friends and projects", line: "Plans, the project and random chat, with a note on who does what.", tags: ["#plans", "#project", "#random"] },
];

// Static (no client JS): shows the one-click starter packs that live under Apps in the product.
export default function QuickStart() {
  return (
    <section id="quick-start" className="w-full bg-[#f7f2ee] py-16 md:py-24">
      <div className={wrap}>
        <Reveal>
          <Label><Say t={"Set up in one click"} p={"Ready in one click"} /></Label>
          <Heading className="mt-5 max-w-3xl"><Say t={"Pick your kind of team. We build the workspace."} p={"Pick your kind of team. We set everything up."} /></Heading>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[#1b1017]/75">
            <Say t={"Each starter pack adds the channels, first to-dos, a note, ready-made rules and the right apps. Nothing to configure, and you can change all of it later."} p={"Each starter pack adds the chats, first to-dos, a note and a few helpful automatic actions. Nothing to set up by hand, and you can change it all later."} />
          </p>
        </Reveal>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packs.map((p) => (
            <li key={p.name} className="flex flex-col rounded-2xl border border-[#381d2a]/10 bg-white p-6 shadow-[0_1px_0_rgba(56,29,42,.04)]">
              <h3 className="text-[17px] font-semibold text-[#1b1017]">{p.name}</h3>
              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#1b1017]/70">{p.line}</p>
              <p className="mt-4 flex flex-wrap gap-1.5 text-xs font-medium text-[#381d2a]/80">
                {p.tags.map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[#f7f2ee] px-2.5 py-1"><Hash aria-hidden="true" className="h-3 w-3" />{t.slice(1)}</span>)}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-[#1b1017]/65">
          <span className="inline-flex items-center gap-1.5"><ListChecks aria-hidden="true" className="h-4 w-4 text-[#ff5018]" /><Say t={"Starter to-dos"} p={"First to-dos"} /></span>
          <span className="inline-flex items-center gap-1.5"><Workflow aria-hidden="true" className="h-4 w-4 text-[#ff5018]" /><Say t={"Ready-made rules"} p={"Automatic helpers"} /></span>
          <Link href="/auth?mode=signup" className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#e8430f]">
            <Say t={"Start free and pick a pack"} p={"Start free and pick one"} /> <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
