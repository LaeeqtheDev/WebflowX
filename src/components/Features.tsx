"use client";

import { Say } from "./landing/audience";
import React from "react";
import Link from "next/link";
import { ArrowRight, BellRing, CalendarDays, FileText, MessagesSquare, Search, UserRoundPlus, Video, Webhook } from "lucide-react";
import { Heading, Label, Reveal } from "./landing/ui";
import { ChatPane, DocPane, PaneFrame, ScaledFrame, TasksPane } from "./landing/mock";
import { wrap } from "./landing/tokens";

type Tone = "white" | "plum" | "orange";

const tones: Record<Tone, { box: string; title: string; body: string }> = {
  white: { box: "bg-white border border-[#381d2a]/10", title: "text-[#1b1017]", body: "text-[#1b1017]/65" },
  plum: { box: "bg-[#381d2a]", title: "text-white", body: "text-white/65" },
  orange: { box: "bg-[#ff5018]", title: "text-white", body: "text-white/85" },
};

function Cell({
  tone,
  title,
  body,
  className = "",
  visualH,
  children,
  delay = 0,
}: {
  delay?: number;
  tone: Tone;
  title: React.ReactNode;
  body: React.ReactNode;
  className?: string;
  visualH?: string;
  children?: React.ReactNode;
}) {
  const t = tones[tone];
  return (
    <Reveal variant="scale" delay={delay} className={`h-full min-w-0 ${className}`}><div className={`lp-lift flex h-full flex-col overflow-hidden rounded-3xl p-7 ${t.box}`}>
      <h3 className={`lp-h text-2xl ${t.title}`}>{title}</h3>
      <p className={`mt-2 max-w-sm text-[15px] leading-relaxed ${t.body}`}>{body}</p>
      {children && (
        <div className={`-mx-7 -mb-7 mt-7 overflow-hidden px-7 ${visualH ?? "h-[260px]"}`}>{children}</div>
      )}
    </div></Reveal>
  );
}

const small = [
  { icon: MessagesSquare, t: <Say t={"Conversations"} p={"Messaging"} />, b: <Say t={"Everything around a message, handled."} p={"Everything you need to talk."} />, items: [<Say key="s24" t={"Workspaces and direct messages"} p={"Team spaces and private messages"} />, <Say key="s23" t={"Threads, reactions, rich text"} p={"Replies, emoji reactions, text styles"} />, <Say key="s22" t={"Mentions, pins, saved messages"} p={"Tag people, pin and save messages"} />] },
  { icon: Search, t: <Say t={"Find anything"} p={"Find anything"} />, b: <Say t={"Nothing gets lost in the scroll."} p={"No more endless scrolling."} />, items: [<Say key="s21" t={"Message search"} p={"Search old messages"} />, <Say key="s20" t={"Ctrl/Cmd+K quick switcher"} p={"A keyboard shortcut to jump anywhere"} />, <Say key="s19" t={"One Files page with previews"} p={"All shared files in one place"} />] },
  { icon: FileText, t: <Say t={"Docs and notes"} p={"Files and notes"} />, b: <Say t={"Write together, keep your own."} p={"Share some, keep some private."} />, items: [<Say key="s18" t={"Real-time documents"} p={"Documents you edit together"} />, <Say key="s17" t={"Shared spreadsheets"} p={"Shared spreadsheets"} />, <Say key="s16" t={"Personal and workspace notes"} p={"Private notes and team notes"} />] },
  { icon: CalendarDays, t: <Say t={"Calendar"} p={"Calendar"} />, b: <Say t={"Deadlines where you already look."} p={"See what’s due and when."} />, items: [<Say key="s15" t={"Task due dates on a calendar"} p={"Deadlines shown on a calendar"} />, <Say key="s14" t={"Google, Apple, Outlook feed"} p={"Works with Google, Apple and Outlook"} />, <Say key="s13" t={"Reminders before a deadline"} p={"Reminders before a deadline"} />] },
  { icon: BellRing, t: <Say t={"Notifications"} p={"Alerts"} />, b: <Say t={"Told once, only when it matters."} p={"Only told when it matters."} />, items: [<Say key="s12" t={"Email, only if still unread"} p={"Email only if you haven’t seen it"} />, <Say key="s11" t={"Push on phone and desktop"} p={"Pop-up alerts on phone and computer"} />, <Say key="s10" t={"Per-member switches"} p={"Each person chooses their alerts"} />] },
  { icon: UserRoundPlus, t: <Say t={"Guests and access"} p={"Clients and visitors"} />, b: <Say t={"Clients see only what you share."} p={"Clients see only what you share."} />, items: [<Say key="s9" t={"Guests in chosen channels"} p={"Invite outsiders to chosen chats"} />, <Say key="s8" t={"Roles and permissions"} p={"Decide who can do what"} />, <Say key="s7" t={"Storage caps by plan"} p={"File space depends on your plan"} />] },
  { icon: Video, t: <Say t={"Meetings"} p={"Meetings"} />, b: <Say t={"Calls that leave a record."} p={"Calls you don’t have to take notes in."} />, items: [<Say key="s6" t={"Video calls in the browser"} p={"Video calls, nothing to install"} />, <Say key="s5" t={"Live transcripts"} p={"Words written down as you speak"} />, <Say key="s4" t={"AI summaries and writing help"} p={"Short summaries and writing help"} />] },
  { icon: Webhook, t: <Say t={"Developers"} p={"Works with other tools"} />, b: <Say t={"Connect the tools you already use."} p={"Connect the tools you already use."} />, items: [<Say key="s3" t={"REST API and API keys"} p={"Ways for your tech person to connect tools"} />, <Say key="s2" t={"Incoming and signed outgoing webhooks"} p={"Automatic updates in and out"} />, <Say key="s1" t={"GitHub, Zapier and Make"} p={"Works with GitHub, Zapier and Make"} />] },
];

const NewFeatures = () => {

  return (
    <section id="features" className="w-full bg-[#efe8e3] py-16 md:py-32">
      <div className={wrap}>
        <Reveal variant="blur">
          <Label>Product</Label>
          <Heading className="mt-5 max-w-3xl"><Say t={"Everything your team works in, in one app."} p={"Everything your team needs, in one app."} /></Heading>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-[#1b1017]/70">
            <Say t={"Chat, tasks, notes, documents, spreadsheets and meetings share one workspace, one search and one set of permissions."} p={"Messages, to-dos, notes, files and video calls live together. Search once to find any of them."} />
          </p>
        </Reveal>

        {/* the meeting and agent screens are in the hero; these are the three places a team spends the rest of its day */}
        <div className="mt-10 grid md:mt-14 gap-4 lg:grid-cols-3">
          <Cell tone="white" title={<Say t={"Channels and threads"} p={"Group chats"} />} body={<Say t={"Channels, DMs and threads with reactions, mentions and files, like the chat you use now."} p={"Chat with the whole team, a small group or one person, and share files, like the messaging app you use now."} />} visualH="h-[190px] sm:h-[240px]">
            <ScaledFrame w={680} h={440}>
              <PaneFrame>
                <ChatPane channel="product-launch" />
              </PaneFrame>
            </ScaledFrame>
          </Cell>
          <Cell delay={120} tone="plum" title={<Say t={"Tasks next to the conversation"} p={"To-dos beside the chat"} />} body={<Say t={"A board with sprints, priorities, owners and comments, so work agreed in chat lands somewhere."} p={"A simple board showing each job, who’s doing it and how urgent it is, so things agreed in chat actually get done."} />} visualH="h-[190px] sm:h-[240px]">
            <ScaledFrame w={680} h={440}>
              <PaneFrame>
                <TasksPane />
              </PaneFrame>
            </ScaledFrame>
          </Cell>
          <Cell delay={240} tone="white" title={<Say t={"Docs and spreadsheets"} p={"Documents and spreadsheets"} />} body={<Say t={"Write and edit together in real time, with live cursors so you see who is where."} p={"Work on the same file at the same time and see what each person is doing."} />} visualH="h-[190px] sm:h-[240px]">
            <ScaledFrame w={680} h={440}>
              <PaneFrame>
                <DocPane />
              </PaneFrame>
            </ScaledFrame>
          </Cell>
        </div>

        <div className="mt-16 flex flex-wrap items-end justify-between gap-4">
          <h3 className="lp-h text-3xl text-[#1b1017] sm:text-4xl">Everything in the box.</h3>
          <Link href="/features" className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#a82d0a] hover:text-[#ff5018]">
            See every feature <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {small.map(({ icon: Icon, t, b, items }, i) => (
            <Reveal key={i} delay={(i % 4) * 70} className="h-full">
              <div className="lp-lift h-full rounded-2xl border border-[#381d2a]/10 bg-[#f7f2ee] p-4 sm:rounded-3xl sm:p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#381d2a] text-[#ff5018] sm:h-10 sm:w-10">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h4 className="mt-4 text-base font-semibold tracking-tight text-[#1b1017] sm:mt-5 sm:text-lg">{t}</h4>
                <p className="mt-1 hidden text-sm text-[#1b1017]/60 sm:block">{b}</p>
                <ul className="mt-3 space-y-1.5 sm:mt-4">
                  {items.map((item, n) => (
                    <li key={n} className="flex items-start gap-2 text-[13px] leading-snug text-[#1b1017]/80 sm:text-sm">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff5018]" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
};

export default NewFeatures;
