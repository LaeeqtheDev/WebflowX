"use client";

import { Say } from "./landing/audience";
import React, { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { Heading, Label, Reveal } from "./landing/ui";
import { wrap } from "./landing/tokens";

const rows = [
  "Workspaces",
  "Members",
  "Channels",
  "Personal notes",
  "Workspace notes",
  "Pages and databases",
  "Database rows",
  "Meetings / month",
  "AI summaries / month",
  "Agent runs / month",
  "File storage",
  "Message history",
  "Guests",
  "API keys",
  "Incoming webhooks",
  "Outgoing webhooks",
  "GitHub connections",
  "Voice minutes / month",
  "Live caption minutes / month",
  "Writing assistant uses / month",
  "Meeting length",
  "People in a meeting",
  "Automation rules",
];

// the same rows in everyday words, in the same order
const plainRows = ["Team spaces", "People", "Group chats", "Private notes", "Team notes", "Pages and lists", "Entries in lists", "Meetings each month", "Meeting summaries each month", "AI helper jobs each month", "Space for files", "Old messages you can see", "Invited outsiders", "Keys to connect other tools", "Updates from other tools", "Updates sent to other tools", "Links to code projects (GitHub)", "Voice chat minutes each month", "Live subtitle minutes each month", "Writing helper uses each month", "How long one video call can last", "People in one video call", "Your own if-this-then-that rules"];

const plans = [
  { name: "Free", price: "$0", v: ["1", "10", "5", "10", "20", "10", "300", "3", "1", "5", "100 MB", "Unlimited", "None", "None", "None", "None", "None", "120", "60", "20", "40 min", "5", "3"] },
  { key: "startup", name: "Startup", price: "$49", v: ["3", "75", "20", "50", "100", "100", "5,000", "20", "10", "50", "5 GB", "Unlimited", "5", "3", "5", "None", "None", "3,000", "600", "300", "90 min", "12", "15"] },
  { key: "growth", name: "Growth", price: "$129", v: ["10", "150", "50", "Unlimited", "Unlimited", "500", "50,000", "50", "30", "200", "50 GB", "Unlimited", "25", "10", "20", "10", "5", "12,000", "2,400", "1,000", "3 hours", "30", "50"] },
  { key: "enterprise", name: "Enterprise", price: "$399", v: ["25", "500", "200", "2,000", "2,000", "2,000", "250,000", "200", "150", "1,000", "250 GB", "Unlimited", "100", "50", "100", "50", "25", "50,000", "10,000", "5,000", "5 hours", "100", "200"] },
  { key: "custom", name: "Custom", price: "Let's talk", v: ["Unlimited", "Unlimited", "Unlimited", "Unlimited", "Unlimited", "Unlimited", "Unlimited", "By agreement", "By agreement", "By agreement", "2 TB", "Unlimited", "Unlimited", "Unlimited", "Unlimited", "Unlimited", "Unlimited", "By agreement", "By agreement", "By agreement", "24 hours", "300", "Unlimited"] },
];

// Matches STRIPE_TRIAL_DAYS on the Convex deployment (default 14). Checkout gives a no-card trial to workspaces that never subscribed.
const TRIAL_DAYS = 14

// what each plan is for, in the words a buyer uses; the full limits table sits below for anyone checking details
const cards = [
  { key: "free", name: "Free", price: "$0", for: "Try it with a small team", cta: "Start free", points: ["Up to 10 people", <Say key="s66" t={"Chat, docs, tasks and meetings"} p={"Messages, files, to-dos and video calls"} />, <Say key="s65" t={"3 meetings a month, 40 minutes each"} p={"3 video calls a month, 40 minutes each"} />, <Say key="s64" t={"25 agent runs in your first two weeks, then 5 a month"} p={"25 AI helper jobs in your first two weeks, then 5 a month"} />, "Voice rooms in channels and DMs", <Say key="s63" t={"Full message history"} p={"Keep every old message"} />] },
  { key: "startup", name: "Startup", price: "$49", for: <Say t={"Small teams moving off four apps"} p={"Small teams tired of juggling apps"} />, cta: "Start with Startup", popular: true, points: ["Up to 75 people", <Say key="s62a" t={"90-minute meetings, up to 12 people"} p={"90-minute video calls, up to 12 people"} />, <Say key="s62" t={"Unlimited message history"} p={"Keep every message"} />, <Say key="s61" t={"20 meetings and 10 AI summaries a month"} p={"20 meetings and 10 meeting summaries a month"} />, <Say key="s60" t={"50 agent runs a month, plus 2 per person"} p={"50 AI helper jobs a month, plus 2 per person"} />, <Say key="s59" t={"Guests, API keys and webhooks"} p={"Invite clients and connect other tools"} />] },
  { key: "growth", name: "Growth", price: "$129", for: <Say t={"Growing teams that run on meetings"} p={"Growing teams with lots of meetings"} />, cta: "Start with Growth", points: ["Up to 150 people", <Say key="s58a" t={"3-hour meetings, up to 30 people"} p={"3-hour video calls, up to 30 people"} />, <Say key="s58" t={"50 meetings and 30 AI summaries a month"} p={"50 meetings and 30 meeting summaries a month"} />, <Say key="s57" t={"200 agent runs a month, plus 4 per person"} p={"200 AI helper jobs a month, plus 4 per person"} />, <Say key="s56" t={"GitHub and outgoing webhooks"} p={"Send updates to your other tools"} />, <Say key="s55" t={"Require two-step verification"} p={"Make extra sign-in protection compulsory"} />] },
  { key: "enterprise", name: "Enterprise", price: "$399", for: "Whole companies", cta: "Start with Enterprise", points: [<Say key="s54" t={"Up to 500 people per workspace, and 25 workspaces"} p={"Up to 500 people in each team space, and 25 team spaces"} />, <Say key="s53" t={"200 meetings and 150 AI summaries a month"} p={"200 meetings and 150 meeting summaries a month"} />, <Say key="s52" t={"1,000 agent runs a month"} p={"1,000 AI helper jobs a month"} />, <Say key="s51" t={"250 GB of storage"} p={"250 GB of space for files"} />, "Everything in Growth"] },
  { key: "custom", name: "Custom", price: "Let's talk", for: <Say t={"More than 500 people, or limits of your own"} p={"Bigger than 500 people, or your own limits"} />, cta: "Talk to us", points: [<Say key="s50" t={"Unlimited people, workspaces and channels"} p={"No limit on people, team spaces or group chats"} />, <Say key="s49" t={"Meetings, voice and AI agreed with you"} p={"Video calls, voice and AI helper agreed with you"} />, <Say key="s48" t={"A price set once we know how you work"} p={"A price we agree together"} />, "Everything in Enterprise"] },
];

const PricingSection = () => {
  const [yearly, setYearly] = useState(false);
  return (
  <section id="pricing" className="w-full bg-[#f7f2ee] py-16 md:py-32">
    <div className={wrap}>
      <Reveal variant="blur">
        <Label>Pricing</Label>
        <Heading className="mt-5 max-w-3xl"><Say t={"One flat price for the whole team. Not per seat."} p={"One price for your whole team. Not per person."} /></Heading>
        <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-[#1b1017]/70">
          Add people without the bill going up. Every paid plan starts with a {TRIAL_DAYS}-day free trial, no card needed, and you can change or cancel any time.
        </p>
      </Reveal>
      <Reveal delay={80}>
        <div className="mt-8 inline-flex rounded-full border border-[#381d2a]/15 bg-white p-1 text-sm font-semibold" role="group" aria-label="Billing period">
          {([false, true] as const).map((y) => (
            <button
              key={String(y)}
              type="button"
              aria-pressed={yearly === y}
              onClick={() => setYearly(y)}
              className={`rounded-full px-4 py-2 transition-colors ${yearly === y ? "bg-[#381d2a] text-white" : "text-[#381d2a] hover:bg-[#381d2a]/5"}`}
            >
              {y ? "Yearly · 2 months free" : "Monthly"}
            </button>
          ))}
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {cards.map((p, i) => {
            const hot = !!p.popular;
            return (
              <Reveal key={p.name} delay={i * 110} variant="scale" className={`h-full ${hot ? "order-first sm:order-none" : ""}`}>
              <div className={`relative flex h-full flex-col rounded-3xl p-7 ${hot ? "lp-shine " : "lp-lift "}${hot ? "bg-[#381d2a] text-white shadow-2xl shadow-[#381d2a]/30" : "border border-[#381d2a]/12 bg-white text-[#1b1017]"}`}>
                {hot && <span className="absolute -top-3 left-7 rounded-full bg-[#ff5018] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">Most popular</span>}
                <p className={`lp-label ${hot ? "text-white/65" : "text-[#381d2a]/75"}`}>{p.name}</p>
                {(() => {
                  const n = p.key === "custom" ? 0 : Number(p.price.slice(1));
                  const per = yearly && n > 0 ? `$${(Math.round((n * 10 * 100) / 12) / 100).toFixed(2).replace(/\.00$/, "")}` : p.price;
                  return (
                    <>
                      <p className={`lp-h mt-4 ${p.key === "custom" ? "text-4xl" : "text-5xl"}`}>{per}</p>
                      <p className={`mt-1 text-sm ${hot ? "text-white/65" : "text-[#1b1017]/65"}`}>
                        {p.key === "custom"
                          ? "monthly or yearly, whichever suits you"
                          : yearly && n > 0 ? `per month, billed $${n * 10} a year` : "per month, for the whole team"}
                      </p>
                    </>
                  );
                })()}
                <p className={`mt-2 min-h-[2.5rem] text-sm ${hot ? "text-white/75" : "text-[#1b1017]/70"}`}>{p.for}</p>
                <ul className="mt-6 flex-1 space-y-2.5 text-[14.5px]">
                  {p.points.map((x, n) => (
                    <li key={n} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5018]" aria-hidden="true" />
                      <span className={hot ? "text-white/90" : "text-[#1b1017]/80"}>{x}</span>
                    </li>
                  ))}
                </ul>
                {/* the same footer on every card, so the buttons line up */}
                <div className="mt-8">
                  <Link
                    href={p.key === "custom" ? "/demo?plan=custom" : p.key === "free" ? "/auth?mode=signup" : `/auth?mode=signup&plan=${p.key}`}
                    className={`block rounded-lg px-5 py-3 text-center text-sm font-semibold transition-colors ${
                      hot ? "bg-[#ff5018] text-white hover:bg-[#ff6a3a]" : "bg-[#381d2a] text-white hover:bg-[#ff5018]"
                    }`}
                  >
                    {p.cta}
                  </Link>
                  <p className={`mt-2.5 text-center text-xs ${hot ? "text-white/70" : "text-[#1b1017]/60"}`}>
                    {p.key === "custom" ? "We reply within two working days" : p.key === "free" ? "Free forever, no card needed" : `${TRIAL_DAYS}-day free trial, no card`}
                  </p>
                  {(p.key === "growth" || p.key === "enterprise") && (
                    <p className="mt-1.5 text-center text-xs">
                      <Link href={`/demo?plan=${p.key}`} className="font-semibold text-[#a82d0a] underline-offset-2 hover:underline">Book a demo first</Link>
                    </p>
                  )}
                </div>
              </div>
              </Reveal>
            );
          })}
        </div>
        <p className="mt-6 text-sm text-[#1b1017]/65"><Say t={"Prices in US dollars, excluding tax. Limits apply per workspace; meetings, AI summaries, caption minutes and agent runs reset monthly."} p={"Prices in US dollars, before tax. Limits are for each team space; meetings, summaries, subtitle minutes and helper jobs start again every month."} /></p>
      </Reveal>

      <details className="group mt-10 rounded-2xl border border-[#381d2a]/12 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-5 text-[15px] font-semibold text-[#1b1017]">
          <Say t={"See every limit, plan by plan"} p={"Compare everything in each plan"} />
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="overflow-x-auto border-t border-[#381d2a]/10 px-6 pb-6">
          <table className="mt-4 w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-[#381d2a]/75">
                <th className="py-3 font-medium">Limit</th>
                {plans.map((p) => <th key={p.name} className="py-3 font-semibold text-[#1b1017]">{p.name} <span className="font-normal text-[#1b1017]/60">{p.price}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r} className="border-t border-[#381d2a]/10">
                  <td className="py-3 text-[#1b1017]/65"><Say t={r} p={plainRows[i]} /></td>
                  {plans.map((p) => <td key={p.name} className="py-3 font-semibold text-[#1b1017]">{p.v[i]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-[#1b1017]/70">
            <Say t={"Every plan keeps full message history. The number of workspaces is per owner, and every member limit is per workspace. Enterprise storage is 250 GB under fair use. Quick one-to-one calls from a direct message end after 15 minutes on every plan and don’t count as meetings. When a workspace reaches a limit, WebflowX tells you which one and shows the next plan."} p={"Every plan keeps all your messages. The number of team spaces is counted per owner, and every people limit is per team space. Enterprise file space is 250 GB under fair use. Quick one-to-one calls from a private message end after 15 minutes on every plan and don’t count as meetings. When you reach a limit, WebflowX tells you which one and shows the next plan."} />
          </p>
        </div>
      </details>

      <details className="group mt-4 rounded-2xl border border-[#381d2a]/12 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-5 text-[15px] font-semibold text-[#1b1017]">
          <Say t={"Why meetings, AI summaries and agent runs have caps"} p={"Why meetings and AI have monthly limits"} />
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="grid gap-10 border-t border-[#381d2a]/10 px-6 py-8 lg:grid-cols-[1fr_2fr]">
          <div>
            <Label><Say t={"Why meetings and AI have caps"} p={"Why there are limits"} /></Label>
            <h3 className="lp-h mt-5 text-3xl"><Say t={"Everything else is flat. These two cost us money every time they run."} p={"Most things are included. Meetings and AI cost us money each time."} /></h3>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            <div>
              <p className="font-semibold">Meetings</p>
              <p className="mt-2 text-[15px] leading-relaxed text-[#1b1017]/70">
                <Say t={"A meeting streams live audio and video through LiveKit and, with transcripts on, sends the audio to Deepgram. Both bill us by usage, so a meeting costs more the longer it runs and the more people join. A monthly count keeps that cost predictable for us, so we do not have to push it into a per-seat price."} p={"Video calls and writing down what’s said are run by other companies that charge us by how long the meeting is and how many people join. A monthly number keeps this affordable without charging you per person."} />
              </p>
            </div>
            <div>
              <p className="font-semibold">AI summaries</p>
              <p className="mt-2 text-[15px] leading-relaxed text-[#1b1017]/70">
                <Say t={"Each summary runs a model over the full transcript. The provider charges for every request, so the allowance is a count per month. The writing help in the editor (improve, shorten, fix grammar) is not counted as a summary."} p={"Every meeting summary is written by an AI service that charges us each time, so each plan includes a number per month. Help with your writing (improve, shorten, fix grammar) doesn’t count."} />
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="font-semibold">Agent runs</p>
              <p className="mt-2 text-[15px] leading-relaxed text-[#1b1017]/70">
                <Say t={"One run is one piece of agent work: following up on a meeting, reading a minute of requests in a watched channel, writing the morning standup or answering one @agent question. Each run calls an AI model, so the allowance is a count per month that grows with every person you add. Chat messages that don&apos;t look like requests are never sent to the model and don&apos;t count."} p={"One helper job is one piece of work: following up after a meeting, picking up requests from a chat, writing the morning update or answering one question. Every person you add brings a few more. Ordinary messages that aren’t asking for anything don’t count."} />
              </p>
            </div>
            <div className="sm:col-span-2 rounded-xl bg-white p-6 text-[15px] leading-relaxed text-[#1b1017]/75 ring-1 ring-[#381d2a]/10">
              <p className="font-semibold text-[#1b1017]">What this means in practice</p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5">
                <li><Say t={"Chat, tasks, notes, documents and databases are not metered by use. Only storage and the limits in the table apply."} p={"Messages, to-dos, notes and files aren’t charged by use. Only file space and the limits in the table apply."} /></li>
                <li><Say t={"Counts reset each month and are per workspace, not per person, so adding teammates does not use them up faster."} p={"The counts start again each month and are for the whole team space, so adding people doesn’t use them up faster."} /></li>
                <li><Say t={"When you reach a cap, WebflowX tells you which one and what the next plan allows. Nothing is deleted and nothing is billed extra."} p={"When you reach a limit, WebflowX tells you and shows what the next plan includes. Nothing is deleted and there’s no surprise charge."} /></li>
                <li><Say t={"Even Enterprise has a cap (200 meetings and 150 summaries a month). If you need more, email us and we will work out a limit that covers our provider costs."} p={"Even Enterprise has a limit (200 meetings and 150 summaries a month). If you need more, email us and we’ll work something out."} /></li>
              </ul>
            </div>
          </div>
        </div>
      </details>
    </div>
  </section>
);
};

export default PricingSection;
