import type { ReactNode } from "react";
import { CalendarDays, Coins, Crown } from "lucide-react";

/**
 * Presentation only. The route supplies its existing account-derived values
 * and Top up link; this component has no account, payment or entitlement logic.
 */
export function SettingsOverview({
  initial,
  displayName,
  hasPro,
  realOg,
  memberSince,
  balance,
  topUp,
}: {
  initial: string | undefined;
  displayName: string;
  hasPro: boolean | undefined;
  realOg: boolean;
  memberSince?: string;
  balance: ReactNode;
  topUp: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-card">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-brand opacity-10" />
      <div className="relative flex items-center gap-4">
        <div
          className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-brand text-2xl font-black text-primary-foreground ${hasPro ? "ring-2 ring-amber-400" : ""}`}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <h1 className="min-w-0 break-words font-display text-xl font-bold [overflow-wrap:anywhere]">
              {displayName}
            </h1>
            {hasPro && <Crown className="h-4 w-4 shrink-0 fill-current text-coin" aria-label="PRO" />}
            {realOg && (
              <span className="shrink-0 rounded-full border border-amber-300/60 bg-amber-400/15 px-2 py-0.5 text-[0.65rem] font-black uppercase tracking-wider text-amber-300">
                REAL OG
              </span>
            )}
          </div>
          {memberSince && (
            <p className="mt-0.5 inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <CalendarDays className="h-3 w-3 shrink-0" />
              <span className="break-words">Member since {memberSince}</span>
            </p>
          )}
        </div>
      </div>
      <div className="relative mt-4 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-coin/30 bg-background/50 px-4 py-2.5">
        <span className="inline-flex min-w-0 flex-wrap items-center gap-2 font-bold">
          <Coins className="h-5 w-5 shrink-0 text-coin" />
          <span className="shrink-0 text-lg tabular-nums">{balance}</span>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            O.G CA$H
          </span>
        </span>
        <div className="min-w-0 max-w-full shrink-0 [&_a]:min-h-[44px] [&_a]:min-w-[44px] [&_a]:max-w-full [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-solid [&_a]:focus-visible:outline-offset-2 [&_a]:focus-visible:outline-foreground">
          {topUp}
        </div>
      </div>
    </section>
  );
}

/** Receives the route's already-filtered sections; does not decide access. */
export function SettingsSectionNav({
  sections,
}: {
  sections: readonly { id: string; short: string; icon: ReactNode; chip: string }[];
}) {
  return (
    <nav aria-label="Settings sections" className="-mx-1 flex min-w-0 flex-wrap gap-2 px-1 pb-1">
      {sections.map((x) => (
        <a
          key={x.id}
          href={`#${x.id}`}
          className={`inline-flex min-h-[44px] min-w-[44px] max-w-full items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold text-foreground transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground motion-reduce:transition-none ${x.chip}`}
        >
          <span aria-hidden className="shrink-0">{x.icon}</span>
          <span className="min-w-0 break-words">{x.short}</span>
        </a>
      ))}
    </nav>
  );
}
