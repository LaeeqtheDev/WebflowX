import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";
import { Say } from "./audience";
import { Heading, Label, Reveal } from "./ui";
import { wrap } from "./tokens";
import { CASE_STUDIES } from "@/lib/marketing-content";

// Social proof in the customers' own words. Static, no client JS. Every line here comes from the team named,
// so nothing is added, sharpened or invented: if a claim is not in their write-up, it is not on this page.
const SHOWN = ["north-foundry", "routelane", "arvex-fleet-solutions"];
const studies = SHOWN.map((slug) => CASE_STUDIES.find((c) => c.slug === slug)).filter((c) => c !== undefined);

export default function Results() {
  if (studies.length === 0) return null;
  return (
    <section id="results" className="w-full bg-white py-16 md:py-24">
      <div className={wrap}>
        <Reveal>
          <Label><Say t={"Teams already running on it"} p={"Teams already using it"} /></Label>
          <Heading className="mt-5 max-w-3xl">
            <Say t={"Teams that stopped chasing updates."} p={"Real teams stopped chasing people for updates."} />
          </Heading>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[#1b1017]/75">
            <Say
              t={"The studio that builds WebflowX runs on it every day, and so do dispatch and fleet teams where a missed detail costs money. Each one moved the conversation, the to-do and the document into the same workspace."}
              p={"The software team that builds WebflowX uses it every day, and so do delivery teams where a missed detail costs money. Each one put the chat, the to-do and the file in the same place."}
            />
          </p>
        </Reveal>
        <ul className="mt-10 grid gap-5 lg:grid-cols-3">
          {studies.map((c) => (
            <li key={c.slug} className="flex flex-col rounded-2xl border border-[#381d2a]/10 bg-[#fbf9f7] p-6">
              {c.headline ? (
                <p className="mb-4">
                  <span className="block text-[1.6rem] font-semibold leading-tight tracking-tight text-[#1b1017]">{c.headline.stat}</span>
                  <span className="mt-1 block text-[13px] font-medium uppercase tracking-wide text-[#1b1017]/65">{c.headline.label}</span>
                </p>
              ) : (
                <Quote aria-hidden="true" className="h-5 w-5 text-[#ff5018]" />
              )}
              <p className="flex-1 text-[15px] leading-relaxed text-[#1b1017]/80">{c.results[0]}.</p>
              <p className="mt-5 text-[15px] font-semibold text-[#1b1017]">{c.name}</p>
              <p className="mt-0.5 text-[13px] text-[#1b1017]/65">{c.client.split(" · ")[1]}</p>
              <Link href={`/case-studies/${c.slug}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#c2370d] underline-offset-4 hover:underline">
                <Say t={"Read what changed"} p={"See what changed"} /> <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/auth?mode=signup" className="inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#e8430f]">
            <Say t={"Start free for your team"} p={"Start free for your team"} /> <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
          <Link href="/use-cases/software-teams" className="text-sm font-semibold text-[#1b1017]/75 underline-offset-4 hover:underline">
            <Say t={"For software and product teams"} p={"For software teams"} />
          </Link>
          <Link href="/case-studies" className="text-sm font-semibold text-[#1b1017]/75 underline-offset-4 hover:underline">
            <Say t={"All customer stories"} p={"All customer stories"} />
          </Link>
          <span className="text-sm text-[#1b1017]/65">
            <Say t={"Free for up to 10 people. No card needed."} p={"Free for up to 10 people. No bank card needed."} />
          </span>
        </div>
        <div className="mt-4">
          <p className="text-xs text-[#1b1017]/60">
            <Say t={"Figures are each team's own estimate of their before and after, in their words."} p={"These figures are each team's own estimate of how things changed, in their words."} />
          </p>
        </div>
      </div>
    </section>
  );
}
