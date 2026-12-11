"use client"

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

// Shared look for the team apps: a soft gradient hero with a few live numbers, then plain panels.
export const AppHero = ({ icon, title, line, stats, children }: { icon: ReactNode; title: string; line: string; stats?: { label: string; value: string }[]; children?: ReactNode }) => (
  <section className="relative overflow-hidden rounded-3xl border border-plum/12 bg-gradient-to-br from-brand/12 via-surface to-surface p-5 sm:p-6">
    <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-brand/15 blur-3xl" />
    <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-brand">{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink/75">{line}</p>
        </div>
      </div>
      {stats && stats.length > 0 && (
        <dl className="flex shrink-0 gap-2">
          {stats.map((s) => (
            <div key={s.label} className="flex-1 rounded-2xl bg-surface/80 px-3.5 py-2 text-center sm:flex-none shadow-[0_1px_0_rgba(56,29,42,.05)]">
              <dd className="text-xl font-semibold tabular-nums text-ink">{s.value}</dd>
              <dt className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-ink/65">{s.label}</dt>
            </div>
          ))}
        </dl>
      )}
    </div>
    {children && <div className="relative mt-5">{children}</div>}
  </section>
)

export const Panel = ({ title, aside, children, className }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn("min-w-0 rounded-2xl border border-plum/12 bg-surface p-4 sm:p-5", className)}>
    {(title || aside) && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {title && <h3 className="text-sm font-semibold text-ink">{title}</h3>}
        {aside}
      </div>
    )}
    {children}
  </section>
)

export const Empty = ({ icon, title, line }: { icon: ReactNode; title: string; line: string }) => (
  <div className="flex flex-col items-center rounded-2xl border border-dashed border-plum/20 px-6 py-10 text-center">
    <span aria-hidden className="flex size-12 items-center justify-center rounded-2xl bg-cream-deep2 text-ink/70">{icon}</span>
    <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
    <p className="mt-1 max-w-xs text-sm text-ink/70">{line}</p>
  </div>
)

const AVATAR_TONES = ["bg-brand/15 text-brand", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", "bg-sky-500/15 text-sky-700 dark:text-sky-300", "bg-violet-500/15 text-violet-700 dark:text-violet-300", "bg-amber-500/15 text-amber-700 dark:text-amber-300"]
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase() || "?"
export const Avatar = ({ name, className }: { name: string; className?: string }) => {
  const tone = AVATAR_TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TONES.length]
  return <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold", tone, className)}>{initials(name)}</span>
}

export const NotAdded = () => (
  <Empty icon={<span className="text-xl">🔌</span>} title="This app isn't added yet" line="An admin can switch it on from the Apps page." />
)
