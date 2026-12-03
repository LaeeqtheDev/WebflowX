"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";

// The home page speaks two ways: "technical" (the default, and what search engines see) and "plain" (everyday
// words). Server-rendered HTML is always technical; a visitor's choice applies after load, is remembered in their
// browser, and can be shared as a link with ?view=plain.
export type Audience = "technical" | "plain";

const KEY = "wfx-landing-view";
export const AUDIENCE_EVENT = "wfx:audience";
const listeners = new Set<() => void>();
let current: Audience | null = null;

const read = (): Audience => {
  try {
    const q = new URLSearchParams(window.location.search).get("view");
    if (q === "plain" || q === "technical") return q;
    return window.localStorage.getItem(KEY) === "plain" ? "plain" : "technical";
  } catch {
    return "technical";
  }
};
const snapshot = () => (current ??= read());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const setAudience = (next: Audience) => {
  if (next === snapshot()) return;
  // the two wordings differ in length: keep the section being read where it is on screen
  const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest("section");
  const before = el && el.id !== "hero" ? el.getBoundingClientRect().top : null;
  current = next;
  try {
    window.localStorage.setItem(KEY, next);
    const url = new URL(window.location.href);
    if (next === "plain") url.searchParams.set("view", "plain");
    else url.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", url);
  } catch {
    // private mode: the choice still applies until the page is closed
  }
  listeners.forEach((fn) => fn());
  requestAnimationFrame(() => {
    // scroll animations measure the page, so they need to measure it again
    window.dispatchEvent(new Event(AUDIENCE_EVENT));
    if (el && before !== null) window.scrollBy({ top: el.getBoundingClientRect().top - before, behavior: "instant" });
  });
};

export const useAudience = () => useSyncExternalStore<Audience>(subscribe, snapshot, () => "technical");

/** One piece of copy in both wordings. */
export function Say({ t, p }: { t: React.ReactNode; p: React.ReactNode }) {
  return <>{useAudience() === "plain" ? p : t}</>;
}

const options: { key: Audience; label: string }[] = [
  { key: "technical", label: "Technical" },
  { key: "plain", label: "Plain English" },
];

export function AudienceSwitch({ className = "" }: { className?: string }) {
  const active = useAudience();
  return (
    <div role="group" aria-label="Choose how this page is worded" className={`inline-flex gap-1 rounded-full border border-white/15 bg-[#22101a]/80 p-1 backdrop-blur ${className}`}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={active === o.key}
          onClick={() => setAudience(o.key)}
          className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${active === o.key ? "bg-[#ff5018] text-white" : "text-white/70 hover:text-white"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The same switch, kept within reach once the one at the top has scrolled away. */
export function FloatingAudienceSwitch() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const hero = document.getElementById("hero");
      const footer = document.querySelector("footer");
      const pastHero = !!hero && hero.getBoundingClientRect().bottom < 80;
      const atFooter = !!footer && footer.getBoundingClientRect().top < window.innerHeight;
      setShow(pastHero && !atFooter);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  if (!show) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 sm:left-4 sm:translate-x-0">
      <AudienceSwitch className="whitespace-nowrap !bg-[#22101a] shadow-xl" />
    </div>
  );
}
