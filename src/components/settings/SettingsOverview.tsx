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
    <section className="relative overflow-hidden rounded-3xl border border-primary/30 bg-card p-4 shadow-card sm:p-5">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-brand opacity-10" />
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-4">
        <div
          className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-brand text-2xl font-black text-primary-foreground sm:h-16 sm:w-16 ${
            hasPro ? "ring-2 ring-amber-400" : ""
          }`}
        >
          {initial}
        </div>
        <div className="min-w-0">
          <h1 className="min-w-0 break-words font-display text-[clamp(1.2rem,4vw,1.6rem)] font-bold leading-tight [overflow-wrap:anywhere]">
            {displayName}
          </h1>
          {(hasPro || realOg) && (
            <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2">
              {hasPro && (
                <Crown className="h-4 w-4 shrink-0 fill-current text-coin" aria-label="PRO" />
              )}
              {realOg && (
                <span className="max-w-full rounded-full border border-coin/60 bg-coin/15 px-2 py-0.5 text-[0.65rem] font-black uppercase tracking-wider text-coin">
                  REAL OG
                </span>
              )}
            </div>
          )}
          {memberSince && (
            <p className="mt-1.5 flex min-w-0 items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="break-words">Member since {memberSince}</span>
            </p>
          )}
        </div>
      </div>
      <div className="relative mt-4 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-coin/30 bg-background/50 px-3 py-3 sm:px-4">
        <div className="flex min-w-0 flex-[1_1_10rem] items-center gap-2.5 font-bold">
          <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-coin/30 bg-coin/10">
            <Coins className="h-5 w-5 text-coin" />
          </span>
          <div className="min-w-0">
            <p className="break-words text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              O.G CA$H
            </p>
            <p className="mt-0.5 min-w-0 break-words font-mono text-lg font-bold leading-tight tabular-nums [overflow-wrap:anywhere] sm:text-xl">
              {balance}
            </p>
          </div>
        </div>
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
          className={`inline-flex min-h-[44px] min-w-[44px] max-w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-center text-xs font-bold leading-tight text-foreground transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground motion-reduce:transition-none ${x.chip}`}
        >
          <span aria-hidden className="shrink-0">{x.icon}</span>
          <span className="min-w-0 break-words">{x.short}</span>
        </a>
      ))}
    </nav>
  );
}
