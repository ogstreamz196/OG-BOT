// OG Signals' Results page (the Boss's to-do, 2026-12-05): how the signals did since the last reset
// (win rate, pips after the spread, best and worst markets, a running line) and, beside them, the
// member's own copied trades from their OG SIGNAL BOT, in dollars as MetaTrader 5 counts them.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Bot, Loader2, Share2, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { toast } from "sonner";
import { RingGauge, Sparkline } from "@/components/signals-app/art";
import { LiveBadge, Panel, SectionTitle, SignalsHero, StatTile } from "@/components/signals-app/ui";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { cn } from "@/lib/utils";
import { getResults } from "@/lib/results-page.functions";
import { money, shareCardLines, signed } from "@/lib/results-page";

async function share(win: Parameters<typeof shareCardLines>[0]) {
  try {
    const { shareWinCard } = await import("@/lib/share-card");
    const done = await shareWinCard(shareCardLines(win));
    if (done === "saved") toast.success("Saved the picture: share it anywhere.");
  } catch {
    toast.error("Couldn't make the picture. Try again.");
  }
}

function ShareButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Share this win"
      className="inline-flex items-center gap-1 rounded-full border border-primary/50 px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-widest text-foreground hover:bg-primary/10"
    >
      <Share2 className="h-3 w-3" /> Share
    </button>
  );
}

const ukDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));

const tone = (n: number) => (n > 0 ? "emerald" : n < 0 ? "rose" : undefined);

export function ResultsPage() {
  const fetchResults = useServerFn(getResults);
  const q = useQuery({
    queryKey: ["signal-results-page"],
    queryFn: () => fetchResults(),
    refetchInterval: 60_000,
  });
  const s = q.data?.signals ?? null;
  const mine = q.data?.mine ?? null;
  const rateTone = s?.winRate == null ? "emerald" : s.winRate >= 50 ? "emerald" : "amber";

  return (
    <DashboardShell title="Results">
      <div className="mx-auto w-full max-w-3xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
        <SignalsHero
          seed={41}
          badge={<LiveBadge>Results</LiveBadge>}
          title="The"
          accent="record"
          line={
            s?.since
              ? `Every signal since ${ukDate(s.since)}, counted honestly, the spread taken off.`
              : "Every signal, counted honestly, the spread taken off."
          }
          icon={
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-primary/60 bg-primary/10 sm:h-16 sm:w-16">
              <Trophy className="h-7 w-7 text-coin" />
            </span>
          }
          side={
            s ? (
              <div className="self-center rounded-2xl border border-primary/30 bg-background/60 p-2 backdrop-blur">
                <RingGauge value={s.winRate} label="Win rate" sub={`${s.wins}W · ${s.losses}L`} tone={rateTone} />
              </div>
            ) : undefined
          }
        />

        {q.isLoading ? (
          <Panel>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Counting the results…
            </div>
          </Panel>
        ) : q.isError || !s ? (
          <Panel glow="amber">
            <p className="text-sm text-muted-foreground">
              The results can't be read right now. Try again in a minute.
            </p>
          </Panel>
        ) : (
          <>
            <Panel>
              <SectionTitle
                icon={<Trophy className="h-4 w-4 text-coin" />}
                right={
                  s.streak ? (
                    <span
                      className={cn(
                        "text-xs font-bold",
                        s.streak.result === "won" ? "text-emerald-400" : "text-rose-400",
                      )}
                    >
                      {s.streak.count} {s.streak.result === "won" ? "win" : "loss"}
                      {s.streak.count === 1 ? "" : s.streak.result === "won" ? "s" : "es"} in a row
                    </span>
                  ) : undefined
                }
              >
                The signals
              </SectionTitle>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatTile label="Signals" value={s.signals} hint={`${s.running} running`} />
                <StatTile
                  label="Won"
                  value={s.wins}
                  tone="emerald"
                  hint={`${s.cancelled} cancelled order${s.cancelled === 1 ? "" : "s"}`}
                />
                <StatTile label="Lost" value={s.losses} tone={s.losses ? "rose" : undefined} />
                <StatTile
                  label="Net pips"
                  value={signed(s.netPips)}
                  tone={tone(s.netPips)}
                  hint={s.spreadPips ? `after ${s.spreadPips} in spread` : "after the spread"}
                />
              </div>
              {s.curve.length > 1 && (
                <div className="mt-3 rounded-xl border border-border/70 bg-background/50 p-3">
                  <div className="text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
                    Running total, pips
                  </div>
                  <Sparkline
                    values={s.curve}
                    tone={s.netPips >= 0 ? "emerald" : "rose"}
                    className="mt-2 h-24 w-full"
                  />
                </div>
              )}
            </Panel>

            {s.recentWins.length > 0 && (
              <Panel glow="emerald">
                <SectionTitle icon={<Share2 className="h-4 w-4 text-coin" />}>Latest wins</SectionTitle>
                <ul className="divide-y divide-border/60">
                  {s.recentWins.map((w) => (
                    <li key={`${w.market}-${w.at}`} className="flex items-center gap-3 py-2 text-sm">
                      <span className="font-semibold">{w.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {ukDate(new Date(w.at).toISOString())}
                      </span>
                      <span className="ml-auto font-display font-black tabular-nums text-emerald-400">
                        {signed(w.pips)} {w.unit}
                      </span>
                      <ShareButton
                        onClick={() =>
                          share({
                            label: w.label,
                            figure: `${signed(w.pips)} ${w.unit}`,
                            at: w.at,
                            kind: "signal",
                          })
                        }
                      />
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            {s.markets.length > 0 && (
              <Panel>
                <SectionTitle>By market</SectionTitle>
                {(s.best || s.worst) && (
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    {s.best && (
                      <StatTile
                        icon={<TrendingUp className="h-3 w-3" />}
                        label="Best"
                        value={s.best.label}
                        hint={`${signed(s.best.pips)} ${s.best.unit}`}
                        tone={tone(s.best.pips)}
                      />
                    )}
                    {s.worst && (
                      <StatTile
                        icon={<TrendingDown className="h-3 w-3" />}
                        label="Worst"
                        value={s.worst.label}
                        hint={`${signed(s.worst.pips)} ${s.worst.unit}`}
                        tone={tone(s.worst.pips)}
                      />
                    )}
                  </div>
                )}
                <ul className="divide-y divide-border/60">
                  {s.markets.map((m) => (
                    <li key={m.market} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="font-semibold">{m.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {m.wins}W · {m.losses}L
                      </span>
                      <span
                        className={cn(
                          "ml-auto font-display font-black tabular-nums",
                          m.pips > 0 ? "text-emerald-400" : m.pips < 0 ? "text-rose-400" : "",
                        )}
                      >
                        {signed(m.pips)} {m.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <Panel glow={mine ? (mine.net >= 0 ? "emerald" : "rose") : undefined}>
              <SectionTitle icon={<Bot className="h-4 w-4 text-coin" />}>
                {q.data?.source === "account" ? "Your account's trades" : "Your copied trades"}
              </SectionTitle>
              {mine ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <StatTile label="Trades" value={mine.trades} />
                    <StatTile
                      label="Win rate"
                      value={mine.winRate == null ? "—" : `${Math.round(mine.winRate)}%`}
                      hint={`${mine.wins}W · ${mine.losses}L`}
                    />
                    <StatTile
                      label="Profit"
                      value={money(mine.net)}
                      tone={tone(mine.net)}
                      hint="after the spread"
                    />
                    <StatTile
                      label="Best market"
                      value={mine.best?.symbol ?? "—"}
                      hint={mine.best ? money(mine.best.net) : undefined}
                      tone={mine.best ? tone(mine.best.net) : undefined}
                    />
                  </div>
                  {mine.curve.length > 1 && (
                    <div className="mt-3 rounded-xl border border-border/70 bg-background/50 p-3">
                      <div className="text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
                        Running profit
                      </div>
                      <Sparkline
                        values={mine.curve}
                        tone={mine.net >= 0 ? "emerald" : "rose"}
                        className="mt-2 h-24 w-full"
                      />
                    </div>
                  )}
                  {mine.markets.length > 1 && (
                    <ul className="mt-3 divide-y divide-border/60">
                      {mine.markets.map((m) => (
                        <li key={m.symbol} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <span className="font-semibold">{m.symbol}</span>
                          <span className="text-xs text-muted-foreground">
                            {m.trades} trade{m.trades === 1 ? "" : "s"}
                          </span>
                          <span
                            className={cn(
                              "ml-auto font-display font-black tabular-nums",
                              m.net > 0 ? "text-emerald-400" : m.net < 0 ? "text-rose-400" : "",
                            )}
                          >
                            {money(m.net)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {mine.recent.length > 0 && (
                    <div className="mt-3">
                      <div className="mb-1 text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
                        Latest closes
                      </div>
                      <ul className="divide-y divide-border/60">
                        {mine.recent.map((t) => (
                          <li key={t.id} className="flex items-center gap-3 py-1.5 text-xs">
                            <span
                              className={cn(
                                "w-10 font-black",
                                t.direction === "BUY" ? "text-emerald-400" : "text-rose-400",
                              )}
                            >
                              {t.direction}
                            </span>
                            <span className="font-semibold">{t.symbol}</span>
                            <span className="text-muted-foreground">{ukDate(t.at)}</span>
                            <span
                              className={cn(
                                "ml-auto font-bold tabular-nums",
                                t.net > 0 ? "text-emerald-400" : t.net < 0 ? "text-rose-400" : "",
                              )}
                            >
                              {money(t.net)}
                            </span>
                            {t.net > 0 && (
                              <ShareButton
                                onClick={() =>
                                  share({
                                    label: t.symbol,
                                    figure: money(t.net),
                                    at: t.at,
                                    kind: "copied",
                                  })
                                }
                              />
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="mt-3 text-[0.7rem] text-muted-foreground">
                    Straight from MetaTrader 5, so the spread, swap and any commission are already in
                    these figures. Your lot size sets the dollars; the signals' pips are the same for
                    everyone.
                  </p>
                </>
              ) : (
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    Your own trades show here once your OG SIGNAL BOT has copied and closed some. Get
                    the latest version of the bot so it can send them.
                  </p>
                  <Link
                    to="/copier"
                    className="inline-flex items-center gap-2 rounded-xl border border-primary/50 bg-primary/10 px-3 py-2 text-xs font-bold uppercase tracking-widest text-foreground"
                  >
                    <Bot className="h-4 w-4" /> Open the bot page
                  </Link>
                </div>
              )}
            </Panel>

            <p className="px-1 text-[0.7rem] text-muted-foreground">
              Past results don't promise future ones. Trading is risky and you can lose money.
              Nothing here is financial advice.
            </p>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
