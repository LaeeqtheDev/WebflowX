"use client";

import { Say } from "./landing/audience";
import React, { useEffect, useRef } from "react";
import { MOTION_OK, whenGsap } from "./landing/gsap";
import { Heading, Label, Reveal } from "./landing/ui";
import { AppFrame, ScaledFrame, TasksPane } from "./landing/mock";
import { wrap } from "./landing/tokens";

const INK = "#381d2a";

function Sketch() {
  return (
    <svg viewBox="0 0 520 340" className="w-full" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect className="draw" x="16" y="16" width="488" height="308" rx="14" strokeDasharray="6 6" />
      <path className="draw" d="M150 16V324" strokeDasharray="6 6" />
      <path className="draw" d="M16 60H504" strokeDasharray="6 6" />
      {[90, 120, 150, 180].map((y) => (
        <path key={y} className="draw" d={`M34 ${y}H128`} />
      ))}
      {[100, 150, 200].map((y, i) => (
        <g key={y}>
          <circle className="draw" cx="178" cy={y} r="11" />
          <path className="draw" d={`M204 ${y - 4}H${330 + i * 40}M204 ${y + 8}H${290 + i * 30}`} />
        </g>
      ))}
      <rect className="draw" x="170" y="262" width="320" height="38" rx="8" />
      <text className="fade" x="318" y="56" fill={INK} stroke="none" fontSize="18" fontFamily="ui-monospace, monospace" transform="rotate(-3 318 56)">
        chat + tasks?
      </text>
      <path className="draw" stroke="#ff5018" d="M260 44C280 30 300 30 316 38" />
    </svg>
  );
}

function Architecture() {
  const node = (x: number, y: number, label: React.ReactNode) => (
    <g>
      <rect className="draw" x={x} y={y} width="120" height="56" rx="10" />
      <text className="fade" x={x + 60} y={y + 33} textAnchor="middle" fill={INK} stroke="none" fontSize="18" fontWeight="600" fontFamily="var(--font-geist-sans), sans-serif">
        {label}
      </text>
    </g>
  );
  return (
    <svg viewBox="0 0 520 340" className="w-full" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {node(24, 142, <Say t={"Client"} p={"You"} />)}
      {node(200, 40, <Say t={"Socket.IO"} p={"Live link"} />)}
      {node(200, 244, <Say t={"Server"} p={"Our system"} />)}
      {node(376, 142, <Say t={"Database"} p={"Storage"} />)}
      <path className="draw" d="M144 160L200 78" />
      <path className="draw" d="M260 96V244" />
      <path className="draw" d="M320 272L376 190" />
      <path className="draw" d="M144 190L200 262" />
      <path className="draw" stroke="#ff5018" strokeDasharray="5 6" d="M60 142C60 90 120 30 200 30" />
      <text className="fade" x="24" y="228" fill="#ff5018" stroke="none" fontSize="15" fontFamily="ui-monospace, monospace">
        <Say t={"WebRTC (failed)"} p={"Calls (not yet)"} />
      </text>
      <path className="draw" stroke="#ff5018" d="M118 112l14 14M132 112l-14 14" />
    </svg>
  );
}

function Stable() {
  return (
    <div className="w-full">
      <ScaledFrame w={1120} h={640}>
        <AppFrame active="Tasks">
          <TasksPane />
        </AppFrame>
      </ScaledFrame>
    </div>
  );
}

function Scale() {
  const box = (x: number, y: number, w: number, label: React.ReactNode) => (
    <g>
      <rect className="draw" x={x} y={y} width={w} height="50" rx="10" />
      <text className="fade" x={x + w / 2} y={y + 31} textAnchor="middle" fill={INK} stroke="none" fontSize="17" fontWeight="600" fontFamily="var(--font-geist-sans), sans-serif">
        {label}
      </text>
    </g>
  );
  return (
    <svg viewBox="0 0 520 340" className="w-full" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {box(20, 145, 110, "Teams")}
      {box(200, 40, 120, <Say t={"Server A"} p={"Computer 1"} />)}
      {box(200, 145, 120, <Say t={"Server B"} p={"Computer 2"} />)}
      {box(200, 254, 120, <Say t={"Server C"} p={"Computer 3"} />)}
      {box(390, 145, 110, <Say t={"Database"} p={"Storage"} />)}
      <path className="draw" d="M130 170L200 65M130 170H200M130 170L200 279" />
      <path className="draw" d="M320 65L390 170M320 170H390M320 279L390 170" />
      <path className="draw" stroke="#ff5018" d="M445 232l22 8v16c0 13-9 22-22 28-13-6-22-15-22-28v-16z" />
      <path className="draw" stroke="#ff5018" d="M436 258l7 7 13-14" />
      <text className="fade" x="445" y="314" textAnchor="middle" fill="#ff5018" stroke="none" fontSize="16" fontFamily="ui-monospace, monospace">secured</text>
    </svg>
  );
}

function Together() {
  return (
    <svg viewBox="0 0 520 340" className="w-full" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id="tg-a"><rect x="30" y="80" width="150" height="150" rx="30" /></clipPath>
        <clipPath id="tg-b"><rect x="340" y="80" width="150" height="150" rx="30" /></clipPath>
      </defs>
      <rect x="30" y="80" width="150" height="150" rx="30" fill="#fff" stroke="none" />
      <image href="/logo-sm.png" x="55" y="105" width="100" height="100" preserveAspectRatio="xMidYMid meet" clipPath="url(#tg-a)" />
      <rect className="draw" x="30" y="80" width="150" height="150" rx="30" />
      <rect x="340" y="80" width="150" height="150" rx="30" fill="#fff" stroke="none" />
      <image href="/northfoundry-logo.png" x="340" y="80" width="150" height="150" preserveAspectRatio="xMidYMid slice" clipPath="url(#tg-b)" />
      <rect className="draw" x="340" y="80" width="150" height="150" rx="30" />
      <path className="draw" stroke="#ff5018" d="M180 155H340" />
      <circle cx="260" cy="155" r="26" fill="#fbf9f7" stroke="#ff5018" />
      <path className="draw" stroke="#ff5018" d="M249 144l22 22M271 144l-22 22" />
      <text className="fade" x="105" y="272" textAnchor="middle" fill={INK} stroke="none" fontSize="20" fontWeight="600" fontFamily="var(--font-geist-sans), sans-serif">WebflowX</text>
      <text className="fade" x="415" y="272" textAnchor="middle" fill={INK} stroke="none" fontSize="20" fontWeight="600" fontFamily="var(--font-geist-sans), sans-serif">North Foundry</text>
    </svg>
  );
}

const steps = [
  {
    when: "Mid 2024",
    title: <Say t={"Idea, doubt, and first prototype"} p={"An idea and a first rough version"} />,
    body: <Say t={"WebflowX began as an attempt to unify chat, tasks, and collaboration into one focused workspace. The first versions were rough, slow, and frequently rewritten, but they validated the core idea."} p={"WebflowX started with a simple wish: chat, to-dos and teamwork in one place. Early versions were slow and rebuilt often, but they showed the idea worked."} />,
    points: [<Say key="s40" t={"Basic routing and authentication"} p={"Basic pages and sign-in"} />, <Say key="s39" t={"Unstable UI experiments"} p={"Trying out different designs"} />, <Say key="s38" t={"Multiple folder structure rewrites"} p={"Several fresh starts behind the scenes"} />],
    focus: <Say t={"Prove the core idea"} p={"Test the idea"} />,
    outcome: <Say t={"A prototype that validated one workspace for chat and tasks."} p={"A first version showing chat and to-dos belong together."} />,
    visual: <Sketch />,
  },
  {
    when: "Late 2024",
    title: <Say t={"Core architecture and painful refactors"} p={"Rebuilding the foundations"} />,
    body: <Say t={"As complexity increased, the focus shifted to architecture. Several early decisions were rolled back to improve scalability, real-time sync, and maintainability."} p={"As the app grew, we rebuilt what was underneath, undoing some early choices so it could handle more people and update instantly."} />,
    points: [<Say key="s37" t={"Socket.IO integration for live updates"} p={"Messages that appear instantly"} />, <Say key="s36" t={"Early WebRTC experiments (many failed)"} p={"First attempts at video calls (many failed)"} />, <Say key="s35" t={"Reworked data models and permissions"} p={"Better ways to store information and control access"} />],
    focus: <Say t={"Scalability and real-time sync"} p={"Handling more people, instantly"} />,
    outcome: <Say t={"Early decisions rolled back; data models and permissions reworked."} p={"Early choices undone and the foundations improved."} />,
    visual: <Architecture />,
  },
  {
    when: "Early 2025",
    title: <Say t={"Stabilization and feature lock"} p={"Making it reliable"} />,
    body: <Say t={"Feature development slowed intentionally. The focus moved to stability, performance, and a consistent experience across the platform."} p={"We deliberately stopped adding new things for a while to make the app steady, fast and consistent."} />,
    points: [<Say key="s34" t={"Task system finalized"} p={"To-do lists finished"} />, <Say key="s33" t={"Chat and video call flow stabilized"} p={"Chat and video calls made dependable"} />, <Say key="s32" t={"AI summaries integrated cautiously"} p={"First AI meeting summaries, added carefully"} />],
    focus: <Say t={"Stability and performance"} p={"Reliability and speed"} />,
    outcome: <Say t={"Task system finalized; chat and video calls stabilized."} p={"To-dos finished; chat and calls dependable."} />,
    visual: <Stable />,
  },
  {
    when: "Mid 2025 to Jun 2026",
    title: <Say t={"Scale and security"} p={"Growing safely"} />,
    body: <Say t={"With the product stable, the focus moved to growth. The backend moved to Convex for real-time data at scale, security was strengthened across the platform, and more than 100 teams were onboarded."} p={"Once it was reliable, we focused on growing. We moved to stronger technology behind the scenes, improved safety and welcomed more than 100 teams."} />,
    points: [<Say key="s31" t={"Real-time backend on Convex"} p={"Stronger technology behind the scenes"} />, <Say key="s30" t={"Security strengthened across the platform"} p={"Better protection everywhere"} />, <Say key="s29" t={"100+ teams onboarded"} p={"100+ teams joined"} />],
    focus: <Say t={"Scalability and security"} p={"Growth and safety"} />,
    outcome: <Say t={"A real-time backend, stronger security and 100+ teams onboarded."} p={"A stronger system, better safety and 100+ teams."} />,
    visual: <Scale />,
  },
  {
    when: "Today",
    title: <Say t={"AI agents, and joining North Foundry"} p={"AI helpers, and joining North Foundry"} />,
    body: <Say t={"WebflowX now has AI agents that turn meetings and chat requests into tasks, a flat price for the whole team, and North Foundry behind it to keep shipping."} p={"WebflowX now has AI helpers that turn meetings and requests into to-dos, one price for the whole team, and North Foundry behind it to keep improving."} />,
    points: [<Say key="s28" t={"Agents for meeting follow-up, chat triage, the daily standup and @agent"} p={"Helpers for meetings, requests, morning updates and questions"} />, <Say key="s27" t={"Chat, tasks, docs with comments and history, meetings with transcripts"} p={"Chat, to-dos, documents with comments, meetings written down"} />, <Say key="s26" t={"Free, Startup, Growth and Enterprise plans, priced per team"} p={"Four plans, one price per team"} />, <Say key="s25" t={"Calendar, guests, two-step verification, push alerts, API and webhooks"} p={"Calendar, client access, safer sign-in and more"} />],
    focus: <Say t={"Growing the product"} p={"Improving WebflowX"} />,
    outcome: <Say t={"One team behind the workspace and the studio around it."} p={"One team looking after it all."} />,
    visual: <Together />,
  },
];

export function WebflowXTimeline() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    return whenGsap(({ gsap, ScrollTrigger }) => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const q = gsap.utils.selector(el);

      // progress line that draws as you scroll
      gsap.fromTo(
        q(".tl-fill"),
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: "none",
          scrollTrigger: { trigger: q(".tl-body")[0], start: "top 60%", end: "bottom 70%", scrub: 0.6 },
        }
      );

      q(".tl-step").forEach((step) => {
        const s = gsap.utils.selector(step);
        // node + year light up
        gsap.timeline({
          scrollTrigger: { trigger: step, start: "top 62%", toggleActions: "play none none reverse" },
        })
          .to(s(".tl-node"), { backgroundColor: "#ff5018", borderColor: "#ff5018", scale: 1.25, duration: 0.3 }, 0)
          .to(s(".tl-year"), { color: "#1b1017", duration: 0.3 }, 0);

        gsap.from(s(".tl-copy > *"), {
          y: 24,
          opacity: 0,
          stagger: 0.08,
          duration: 0.8,
          ease: "power3.out",
          scrollTrigger: { trigger: step, start: "top 72%", once: true },
        });

        // vector illustration draws itself while scrolling
        const paths = s(".draw") as unknown as SVGGeometryElement[];
        const solid = paths.filter((p) => !p.getAttribute("stroke-dasharray"));
        solid.forEach((p) => {
          const len = p.getTotalLength();
          gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
        });
        const dashed = paths.filter((p) => p.getAttribute("stroke-dasharray"));
        gsap.set(dashed, { opacity: 0 });
        gsap.set(s(".fade"), { opacity: 0 });

        const vt = gsap.timeline({
          scrollTrigger: { trigger: s(".tl-visual")[0], start: "top 82%", toggleActions: "play none none none" },
        });
        vt.to(solid, { strokeDashoffset: 0, duration: 1.2, stagger: 0.08, ease: "power1.inOut" }, 0)
          .to(dashed, { opacity: 1, duration: 0.5, stagger: 0.08 }, 0.3)
          .to(s(".fade"), { opacity: 1, duration: 0.6 }, 1.0);
        if (!paths.length) {
          gsap.from(s(".tl-visual"), {
            y: 40,
            opacity: 0,
            duration: 0.9,
            ease: "power3.out",
            scrollTrigger: { trigger: step, start: "top 70%", once: true },
          });
        }
      });
      ScrollTrigger.refresh();
    });
    return () => mm.revert();
    }, el);
  }, []);

  return (
    <section ref={root} id="timeline" className="w-full bg-[#efe8e3] py-16 md:py-32">
      <div className={wrap}>
        <Reveal>
          <Label>Our journey</Label>
          <Heading className="mt-5 max-w-3xl">How WebflowX was built.</Heading>
          <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-[#1b1017]/70">
            We&apos;ve been working on WebflowX for the past two years. Here&apos;s the timeline of how it got here.
          </p>
        </Reveal>

        <div className="tl-body relative mt-16 md:mt-24">
          <div className="absolute bottom-0 left-[11px] top-0 w-px bg-[#381d2a]/15 md:left-[11px]">
            <div className="tl-fill absolute inset-0 origin-top bg-[#ff5018]" />
          </div>
          {steps.map((s, idx) => (
            <div key={s.when} className="tl-step relative grid grid-cols-[minmax(0,1fr)] gap-8 pb-20 pl-12 last:pb-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12 md:pb-32 lg:grid-cols-[260px_minmax(0,1fr)]">
              <span className="tl-node absolute left-0 top-2 h-6 w-6 rounded-full border-2 border-[#381d2a]/25 bg-[#efe8e3]" />
              <div>
                <p className="lp-label mb-2 text-[#381d2a]/65">0{idx + 1} / 0{steps.length}</p>
                <p className="tl-year lp-h sticky top-28 text-3xl text-[#381d2a]/65 md:text-4xl lg:text-5xl">{s.when}</p>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="tl-copy">
                  <h3 className="lp-h text-2xl text-[#1b1017] sm:text-3xl">{s.title}</h3>
                  <p className="mt-4 text-[15px] leading-relaxed text-[#1b1017]/70">{s.body}</p>
                  <ul className="mt-6 space-y-3">
                    {s.points.map((p, n) => (
                      <li key={n} className="flex items-start gap-3 text-[15px] text-[#1b1017]">
                        <span className="mt-2.5 h-px w-4 shrink-0 bg-[#ff5018]" />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-7 hidden grid-cols-2 sm:grid gap-px overflow-hidden rounded-lg border border-[#381d2a]/15 bg-[#381d2a]/15 text-sm">
                    <div className="bg-[#f7f2ee] p-4">
                      <dt className="lp-label text-[#c2370d]">Focus</dt>
                      <dd className="mt-2 leading-snug text-[#1b1017]">{s.focus}</dd>
                    </div>
                    <div className="bg-[#f7f2ee] p-4">
                      <dt className="lp-label text-[#c2370d]">Outcome</dt>
                      <dd className="mt-2 leading-snug text-[#1b1017]">{s.outcome}</dd>
                    </div>
                  </dl>
                </div>
                <div className="tl-visual hidden self-start rounded-xl bg-[#f7f2ee] p-5 sm:block">{s.visual}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default WebflowXTimeline;
