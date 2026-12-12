import { ArrowRight, Check, X } from "lucide-react";
import { Say } from "./audience";
import { Heading, Label, Reveal } from "./ui";
import { wrap } from "./tokens";

// The cost of the way they work now, next to the way it works here. Static, no client JS.
const before = [
  { t: "Someone asks for something in chat", b: "It scrolls away. Nobody owns it. It comes back as a complaint." },
  { t: "The call ends", b: "Whoever took notes rewrites them into tasks, if they remember." },
  { t: "The shift changes", b: "The next person reads 200 messages, or asks what happened three times." },
  { t: "You need last month's decision", b: "It is in a thread, a doc, or somebody's head." },
];
const after = [
  { t: "Someone asks for something in chat", b: "The triage agent makes a task, assigns it and replies in the thread." },
  { t: "The call ends", b: "Action items are already tasks with owners and due dates, and a recap is posted." },
  { t: "The shift changes", b: "One workspace view and a written summary. Routelane says 35–45 minutes became 10–15." },
  { t: "You need last month's decision", b: "Ask @agent. It answers and says where it found it." },
];

export default function Problem() {
  return (
    <section id="problem" className="w-full bg-[#fbf9f7] py-16 md:py-24">
      <div className={wrap}>
        <Reveal>
          <Label><Say t={"The cost of four apps"} p={"Why this is worth changing"} /></Label>
          <Heading className="mt-5 max-w-3xl">
            <Say t={"Nothing is broken. Things just quietly don't happen."} p={"Nothing looks broken. Things just quietly don't get done."} />
          </Heading>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[#1b1017]/75">
            <Say
              t={"No team loses a load or a deadline on purpose. It goes missing between the chat, the spreadsheet and the call nobody wrote up."}
              p={"No team forgets a job on purpose. It gets lost between the chat, the spreadsheet and the call nobody wrote down."}
            />
          </p>
        </Reveal>
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#381d2a]/10 bg-white p-6">
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[#1b1017]/60">
              <X aria-hidden="true" className="h-4 w-4 text-[#1b1017]/45" /><Say t={"Today, across four apps"} p={"Today, across four apps"} />
            </p>
            <ul className="mt-5 space-y-5">
              {before.map((r) => (
                <li key={r.t}>
                  <p className="text-[15px] font-semibold text-[#1b1017]">{r.t}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-[#1b1017]/65">{r.b}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-[#ff5018]/25 bg-white p-6 shadow-[0_12px_40px_-24px_rgba(255,80,24,.6)]">
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[#c2370d]">
              <Check aria-hidden="true" className="h-4 w-4" /><Say t={"In WebflowX"} p={"In WebflowX"} />
            </p>
            <ul className="mt-5 space-y-5">
              {after.map((r) => (
                <li key={r.t}>
                  <p className="text-[15px] font-semibold text-[#1b1017]">{r.t}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-[#1b1017]/75">{r.b}</p>
                </li>
              ))}
            </ul>
            <a href="#agents" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#c2370d] underline-offset-4 hover:underline">
              <Say t={"See how the agents do it"} p={"See how the helpers do it"} /> <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
