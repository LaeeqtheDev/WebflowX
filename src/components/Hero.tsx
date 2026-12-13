"use client";

import { AUDIENCE_EVENT, AudienceSwitch, Say } from "./landing/audience";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MOTION_OK, prefersReducedMotion, whenGsap, type ScrollTrigger } from "./landing/gsap";
import { AgentChatPane, AgentReviewPane, AppFrame, MeetingPane, ScaledFrame } from "./landing/mock";

// the hero tells one story: a call ends, the agent turns it into tasks, the team gets the recap
const views = [
  { key: "1", label: <Say t={"1. The call ends"} p={"1. The meeting ends"} /> },
  { key: "2", label: <Say t={"2. The agent assigns tasks"} p={"2. Everyone gets their to-dos"} /> },
  { key: "3", label: <Say t={"3. The team gets the recap"} p={"3. The team gets a summary"} /> },
] as const;

const Hero = () => {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const stRef = useRef<ScrollTrigger | null>(null);
  const showRef = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    return whenGsap(({ gsap, ScrollTrigger }) => {
    const q = gsap.utils.selector(el);
    const reduced = prefersReducedMotion();
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);
    document.fonts?.ready.then(refresh);
    window.addEventListener(AUDIENCE_EVENT, refresh);

    // crossfade between product views
    let current = 0;
    const layers = q(".hv");
    gsap.set(layers, { opacity: 0 });
    gsap.set(layers[0], { opacity: 1 });
    const show = (i: number) => {
      if (i === current) return;
      gsap.to(layers[current], { opacity: 0, duration: 0.5, overwrite: true });
      gsap.to(layers[i], { opacity: 1, duration: 0.5, overwrite: true });
      current = i;
      setActive(i);
    };
    showRef.current = show;

    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      // intro
      gsap.set(q(".h-line > span"), { yPercent: 115 });
      gsap.set(q(".h-fade"), { opacity: 0, y: 16 });
      // yPercent, not y: the scroll tour owns `y` on this element, and two tweens on one property fight (reload mid-scroll left the product stuck low under an empty hero)
      gsap.set(q(".h-stage"), { opacity: 0, yPercent: 8 });
      const desk = window.matchMedia("(min-width: 1024px) and (min-height: 640px)").matches;
      gsap.set(q(".h-frame"), { rotateX: desk ? 26 : 0, scale: desk ? 0.92 : 1, transformOrigin: "50% 0%" });
      const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
      intro
        .to(q(".h-fade.h-pill"), { opacity: 1, y: 0, duration: 0.7 })
        .to(q(".h-line > span"), { yPercent: 0, duration: 1, stagger: 0.1 }, 0.1)
        .to(q(".h-fade:not(.h-pill)"), { opacity: 1, y: 0, duration: 0.7, stagger: 0.1 }, 0.7)
        .to(q(".h-stage"), { opacity: 1, yPercent: 0, duration: 1.2 }, 0.5);
    });

    // desktop: pinned, scroll-driven product tour
    mm.add("(min-width: 1024px) and (min-height: 640px)", () => {
      const head = q(".h-head")[0] as HTMLElement;
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: el,
          start: "top top",
          end: "+=1300",
          pin: true,
          pinSpacing: true,
          scrub: 0.6,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = self.progress;
            const idx = p < 0.38 ? 0 : p < 0.7 ? 1 : 2;
            show(idx);
          },
        },
      });
      stRef.current = tl.scrollTrigger ?? null;
      tl.to(q(".h-frame"), { rotateX: 0, scale: 1, duration: 0.3 }, 0)
        .to(q(".h-stage"), { y: () => -(head.offsetHeight * 0.92), duration: 0.3 }, 0)
        .to(head, { opacity: 0, y: -40, duration: 0.14 }, 0.0)
        .to({}, { duration: 0.7 });
      return () => {
        stRef.current = null;
      };
    });

    // smaller screens: simple auto-cycle
    let timer: number | undefined;
    mm.add("(max-width: 1023px), (max-height: 639px)", () => {
      if (reduced) return;
      let i = 0;
      timer = window.setInterval(() => {
        i = (i + 1) % views.length;
        show(i);
      }, 4800);
      return () => window.clearInterval(timer);
    });

    return () => {
      window.removeEventListener("load", refresh);
      window.removeEventListener(AUDIENCE_EVENT, refresh);
      mm.revert();
    };
    });
  }, []);

  const goTo = (i: number) => {
    const st = stRef.current;
    if (st) {
      const marks = [0.15, 0.55, 0.9];
      window.scrollTo({ top: st.start + marks[i] * (st.end - st.start), behavior: "smooth" });
    } else {
      showRef.current(i);
    }
  };

  return (
    <section
      ref={root}
      id="hero"
      className="relative w-full overflow-hidden bg-[#22101a] pb-16 text-white lg:h-[100svh] lg:pb-0"
      style={{ minHeight: "100svh" }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 50% -5%, rgba(255,80,24,0.22) 0%, rgba(255,80,24,0) 60%), radial-gradient(ellipse 80% 60% at 50% 110%, #4a2638 0%, rgba(34,16,26,0) 70%)",
        }}
      />
      {/* dotted grid that fades out toward the edges, and slow purple and orange light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          maskImage: "radial-gradient(ellipse 60% 55% at 50% 30%, #000 30%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse 60% 55% at 50% 30%, #000 30%, transparent 75%)",
        }}
      />
      <div aria-hidden="true" className="lp-orb pointer-events-none absolute -left-40 top-24 h-[28rem] w-[28rem] rounded-full bg-[#7c3aed]/25 blur-[110px]" />
      <div aria-hidden="true" className="lp-orb lp-orb-b pointer-events-none absolute -right-32 top-10 h-[24rem] w-[24rem] rounded-full bg-[#ff5018]/25 blur-[110px]" />

      <div className="relative mx-auto flex max-w-[1240px] flex-col items-center px-5 pt-28 sm:px-8 lg:pt-24">
        <div className="h-head flex flex-col items-center text-center">
          <div className="flex flex-col items-center gap-3 sm:flex-row">
          <div className="h-fade"><AudienceSwitch /></div>
          <a
            href="#agents"
            onClick={(e) => {
              e.preventDefault();
              document.querySelector("#agents")?.scrollIntoView({ behavior: "smooth" });
            }}
            className="h-fade h-pill group inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 py-1.5 pl-2 pr-4 text-[13px] text-white/80 backdrop-blur transition-colors hover:bg-white/10"
          >
            <span className="rounded-full bg-[#ff5018] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">New</span>
            <Say t={"AI agents that do the follow-up for you"} p={"AI helpers that remember who does what"} />
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>
          </div>

          <h1 className="lp-h mt-7 max-w-4xl text-[2.8rem] sm:text-6xl lg:text-[5rem]">
            <span className="h-line block overflow-hidden pb-1">
              <span className="block">Your team talks.</span>
            </span>
            <span className="h-line block overflow-hidden pb-2">
              <span className="block">
                <Say t={<>Agents do the <span className="text-[#ff5018]">follow-up.</span></>} p={<>AI writes the <span className="text-[#ff5018]">to-dos.</span></>} />
              </span>
            </span>
          </h1>

          <p className="h-fade mt-5 max-w-xl text-lg leading-relaxed text-white/65">
            <Say t={"Chat, docs, tasks and meetings in one workspace. AI agents turn every call and request into assigned work, so nothing has to be chased twice."} p={"Your team’s messages, files, to-do lists and video calls in one place. AI helpers note who agreed to do what, so nobody has to chase anyone."} />
          </p>

          <div className="h-fade mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/auth?mode=signup"
              className="inline-flex items-center gap-2 rounded-lg bg-[#ff5018] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_30px_-8px_rgba(255,80,24,0.7)] transition-colors hover:bg-[#ff6a3a]"
            >
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#agents"
              onClick={(e) => {
                e.preventDefault();
                document.querySelector("#agents")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="rounded-lg border border-white/20 px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Say t={"See the agents"} p={"See how it helps"} />
            </a>
          </div>
          <p className="h-fade mt-4 text-[13px] text-white/55">
            <Say t={"Built and used daily by North Foundry's own engineering team. They say turning calls into tracked tasks dropped from 45–60 minutes a week to 10–15."} p={"Used every day by the software team that builds it. They say turning calls into to-dos dropped from 45–60 minutes a week to 10–15."} />
          </p>
          <p className="h-fade mt-3 text-sm text-white/60"><Say t={"One flat price for the whole team, not per seat. Free for up to 10 people, full history, no card needed."} p={"One monthly price for the whole team, not for each person. Free for up to 10 people, keeps every old message, no bank card needed."} /></p>
        </div>

        <div className="h-stage relative mt-10 w-full max-w-[1120px] lg:mt-12" style={{ perspective: 1800 }}>
          {/* view tabs */}
          <div className="mb-4 flex justify-center">
            <div className="inline-flex flex-wrap justify-center gap-1 rounded-lg border border-white/10 bg-white/5 p-1 backdrop-blur">
              {views.map((v, i) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => goTo(i)}
                  className={`rounded-md px-3 py-1.5 text-[12px] font-medium sm:px-4 sm:text-[13px] transition-colors ${
                    active === i ? "bg-[#ff5018] text-white" : "text-white/65 hover:text-white"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="h-frame relative rounded-2xl"
            style={{
              boxShadow:
                "0 0 0 1px rgba(255,255,255,0.12), 0 50px 140px -30px rgba(255,80,24,0.28), 0 30px 80px -20px rgba(0,0,0,0.6)",
            }}
          >
            <ScaledFrame w={1120} h={640} className="rounded-2xl">
              <div className="relative h-full w-full">
                <div className="hv absolute inset-0">
                  <AppFrame active="Meetings" channel="product-launch">
                    <MeetingPane />
                  </AppFrame>
                </div>
                <div className="hv absolute inset-0">
                  <AppFrame active="Meetings" channel="product-launch">
                    <AgentReviewPane />
                  </AppFrame>
                </div>
                <div className="hv absolute inset-0">
                  <AppFrame active="Home" channel="product-launch">
                    <AgentChatPane />
                  </AppFrame>
                </div>
              </div>
            </ScaledFrame>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
