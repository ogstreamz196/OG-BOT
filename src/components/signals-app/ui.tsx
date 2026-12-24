// OG Signals' building blocks (the Boss, 2026-12-04 redesign): one look across the Signals, Copy and Bot
// pages, in ogbot.co.uk's own theme (the Boss, 2026-12-05: every sub app and module matches ogbot.co.uk):
// its glass cards and primary edge, silver accents, big numbers, controls sized for a thumb. Emerald, rose
// and amber only mean good, bad and careful.
import type { ReactNode } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChartArt } from "./art";

/** A page's hero: the chart art behind a badge, the title, a line under it, and room for stats. */
export function SignalsHero({
  badge,
  title,
  accent,
  line,
  icon,
  side,
  children,
  tone = "emerald",
  seed,
}: {
  badge?: ReactNode;
  title: string;
  accent?: string;
  line?: ReactNode;
  icon?: ReactNode;
  side?: ReactNode;
  children?: ReactNode;
  tone?: "emerald" | "rose";
  seed?: number;
}) {
  return (
    <header className="relative overflow-hidden rounded-3xl border border-primary/40 bg-card shadow-card [container-type:inline-size]">
      <ChartArt
        seed={seed}
        tone={tone}
        className="absolute inset-0 h-full w-full text-primary opacity-50"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/70 to-background/10"
      />
      <div className="relative flex flex-wrap items-center gap-4 p-4 sm:p-6">
        <div className="flex min-w-0 flex-[1_1_18rem] items-start gap-3 sm:items-center sm:gap-4">
          {icon}
          <div className="min-w-0">
            {badge}
            <h1 className="mt-1 min-w-0 break-words font-display text-[clamp(1.65rem,6cqi,3rem)] font-black uppercase italic leading-[1.08] tracking-tight text-balance drop-shadow">
              {title} {accent && <span className="text-coin">{accent}</span>}
            </h1>
            {line && (
              <p className="mt-1.5 break-words text-xs font-semibold leading-relaxed text-foreground/85 sm:text-sm">{line}</p>
            )}
          </div>
        </div>
        {side && <div className="mx-auto flex min-w-0 max-w-full shrink-0 justify-center">{side}</div>}
      </div>
      {children && <div className="relative px-4 pb-4 sm:px-6 sm:pb-5">{children}</div>}
    </header>
  );
}

/** The "● LIVE" pill. */
export function LiveBadge({ children = "Live" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-0.5 text-[0.65rem] font-black uppercase tracking-widest text-primary-foreground shadow">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-foreground" /> {children}
    </span>
  );
}

/** A glass panel. */
export function Panel({
  className,
  children,
  glow,
}: {
  className?: string;
  children: ReactNode;
  glow?: "emerald" | "rose" | "amber";
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-card/80 p-4 shadow-card backdrop-blur sm:p-5",
        glow === "emerald"
          ? "border-emerald-500/50 shadow-[0_10px_40px_-20px_rgba(16,185,129,0.7)]"
          : glow === "rose"
            ? "border-rose-500/50"
            : glow === "amber"
              ? "border-amber-400/50"
              : "border-primary/30",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** A section heading with an icon and an optional note on the right. */
export function SectionTitle({
  icon,
  children,
  right,
}: {
  icon?: ReactNode;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-foreground/80">
        {icon}
        {children}
      </h2>
      {right}
    </div>
  );
}

/** One figure with its label: a balance, days left, trades won. */
export function StatTile({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "emerald" | "rose" | "amber";
  icon?: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-background/50 p-2.5 [container-type:inline-size] sm:p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.6rem] font-bold uppercase leading-tight tracking-wider text-muted-foreground">
        {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{label}</span>
      </div>
      <div
        className={cn(
          "mt-1 min-w-0 break-words font-mono text-[clamp(1rem,10cqi,1.5rem)] font-bold leading-[1.15] tabular-nums [overflow-wrap:anywhere]",
          tone === "emerald"
            ? "text-emerald-400"
            : tone === "rose"
              ? "text-rose-400"
              : tone === "amber"
                ? "text-amber-300"
                : "text-foreground",
        )}
      >
        {value}
      </div>
      {hint && (
        <div className="mt-1 min-w-0 break-words text-[0.7rem] leading-relaxed text-muted-foreground [overflow-wrap:anywhere] [&_button]:min-h-[44px] [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-foreground">
          {hint}
        </div>
      )}
    </div>
  );
}

/** A switch as a whole tappable card: the name, a line on what it does, and ON/OFF. */
export function ToggleTile({
  label,
  hint,
  on,
  busy,
  onChange,
  icon,
}: {
  label: string;
  hint?: string;
  on: boolean;
  busy?: boolean;
  onChange: (next: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={() => onChange(!on)}
      className={cn(
        "group flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-all disabled:opacity-60",
        on
          ? "border-primary/70 bg-primary/15 hover:bg-primary/20"
          : "border-border bg-background/40 hover:border-primary/40",
      )}
    >
      {icon && (
        <span
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
            on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">{label}</span>
          <span
            className={cn(
              "relative h-5 w-9 shrink-0 rounded-full transition-colors",
              on ? "bg-primary" : "bg-muted-foreground/30",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
                on ? "left-[1.125rem]" : "left-0.5",
              )}
            />
          </span>
        </span>
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/** − value + */
export function Stepper({
  label,
  value,
  onStep,
  busy,
  hint,
}: {
  label: string;
  value: ReactNode;
  onStep: (dir: -1 | 1) => void;
  busy?: boolean;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background/40 p-3">
      <div className="text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onStep(-1)}
          aria-label={`Less ${label}`}
          className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-50"
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="font-display text-2xl font-black tabular-nums">{value}</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => onStep(1)}
          aria-label={`More ${label}`}
          className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {hint && <p className="mt-1.5 text-[0.7rem] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A row of choices where one is picked (lot range, risk). */
export function ChoiceCards<T extends string | number>({
  value,
  options,
  onPick,
  busy,
}: {
  value: T | null | undefined;
  options: { value: T; title: string; sub?: string; locked?: boolean }[];
  onPick: (v: T) => void;
  busy?: boolean;
}) {
  return (
    <div
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            disabled={busy || o.locked}
            onClick={() => onPick(o.value)}
            className={cn(
              "rounded-xl border p-3 text-center transition-all disabled:opacity-50",
              on
                ? "border-primary bg-primary/15 shadow-[0_0_0_1px_var(--primary)]"
                : "border-border bg-background/40 hover:border-primary/40",
            )}
          >
            <div className={cn("font-display text-lg font-black", on && "text-foreground")}>
              {o.title}
            </div>
            {o.sub && <div className="mt-0.5 text-[0.65rem] text-muted-foreground">{o.sub}</div>}
          </button>
        );
      })}
    </div>
  );
}

/** A big round on/off for the one switch that matters most on a page (copy on/off). */
export function PowerOrb({
  on,
  busy,
  onChange,
  label,
}: {
  on: boolean;
  busy?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={() => onChange(!on)}
      className={cn(
        "relative grid h-24 w-24 shrink-0 place-items-center rounded-full border-4 font-display text-lg font-black uppercase transition-all disabled:opacity-60 sm:h-28 sm:w-28",
        on
          ? "border-emerald-300 bg-emerald-500 text-black shadow-[0_0_40px_rgba(16,185,129,0.7)]"
          : "border-border bg-muted text-muted-foreground",
      )}
    >
      {on && (
        <span
          aria-hidden
          className="absolute inset-0 animate-ping rounded-full bg-emerald-400/30"
        />
      )}
      <span className="relative">
        {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : on ? "On" : "Off"}
      </span>
    </button>
  );
}
