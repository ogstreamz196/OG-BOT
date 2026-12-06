import { StartChecklist } from "@/components/signals-app/StartChecklist";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  Copy,
  Lock,
  Pause,
  Radio,
  Send,
  Timer,
  Trophy,
} from "lucide-react";
import signalsIcon from "@/assets/og-signals-480.webp";
import { cn } from "@/lib/utils";
import { useIsNativeApp } from "@/hooks/use-signals-portal";
import {
  BOARD_MARKETS,
  getBoardPrices,
  getSignalCard,
  getSignalsOverview,
  type BoardFrame,
  type BoardPrices,
  type BoardRow,
} from "@/lib/signals-board.functions";
import type { SignalSummary } from "@/lib/trade-signal-context.server";
import { LevelLadder, RingGauge, Sparkline } from "@/components/signals-app/art";
import { LiveBadge, SignalsHero, StatTile } from "@/components/signals-app/ui";
import { getMyCopier } from "@/lib/copier-keys.functions";
import { MARKET_NAME, nextSignalText } from "@/lib/next-signal";

const MARKET_KEY = "og-signals-market";

/** How many in a row the record ends on. */
function streakCount(form: ("won" | "lost")[]): number {
  const last = form[form.length - 1];
  let n = 0;
  for (let i = form.length - 1; i >= 0 && form[i] === last; i--) n++;
  return n;
}

/**
 * The control room strip (the Boss, 2026-12-06: "look more like a control room"): live setups, the next
 * signal's countdown, the member's own bot, and the streak, each a tile that opens its page.
 */
function ControlStrip({
  live,
  loaded,
  next,
  streak,
}: {
  live: number;
  loaded: number;
  next: { lo: string; mid: string; hi: string } | null;
  streak: { result: "won" | "lost"; count: number } | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const fetchCopier = useServerFn(getMyCopier);
  const bot = useQuery({ queryKey: ["my-copier"], queryFn: () => fetchCopier(), refetchInterval: 15_000 });
  const c = bot.data?.copier ?? null;
  const nextText = nextSignalText(next, now);
  const botValue = !c
    ? "Not set up"
    : c.state !== "active"
      ? c.state === "expired"
        ? "Expired"
        : "Off"
      : c.running
        ? c.paused
          ? "Paused"
          : "Running"
        : "Stopped";
  const botTone =
    botValue === "Running" ? "emerald" : botValue === "Paused" || botValue === "Not set up" ? "amber" : "rose";
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <StatTile
        icon={<Radio className="h-3 w-3" />}
        label="Live setups"
        value={loaded ? live : "…"}
        hint={loaded ? `of ${loaded} market${loaded === 1 ? "" : "s"}` : "reading charts"}
        tone={live ? "emerald" : undefined}
      />
      <StatTile
        icon={<Timer className="h-3 w-3" />}
        label="Next signal"
        value={nextText ? nextText.replace(/^Next signal (likely in )?/, "") : "Watching"}
        hint={nextText ? "the bot's own estimate" : "no estimate yet"}
        tone="amber"
      />
      <Link to="/copier" className="contents">
        <StatTile
          icon={<Bot className="h-3 w-3" />}
          label="Your bot"
          value={bot.isLoading ? "…" : botValue}
          hint={c?.state === "active" ? `${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"} left` : "open the Bot page"}
          tone={bot.isLoading ? undefined : botTone}
        />
      </Link>
      <Link to="/results" className="contents">
        <StatTile
          icon={<Trophy className="h-3 w-3" />}
          label="Results"
          value={
            streak ? `${streak.count} ${streak.result === "won" ? "win" : "loss"}${streak.count === 1 ? "" : streak.result === "won" ? "s" : "es"}` : "Open"
          }
          hint={streak ? "in a row · full results" : "full results"}
          tone={streak ? (streak.result === "won" ? "emerald" : "rose") : undefined}
        />
      </Link>
    </div>
  );
}

const GROUPS = ["All", "Metals", "Crypto", "Forex", "Indices"] as const;
/** Group filters only earn their place with more than a couple of markets. */
const SHOW_GROUPS = BOARD_MARKETS.length > 2;
type Group = (typeof GROUPS)[number];
const GROUP_OF = Object.fromEntries(BOARD_MARKETS.map((m) => [m.code, m.group])) as Record<
  string,
  Exclude<Group, "All">
>;

/** Prices tick every few seconds; signals rebuild as the engine's cache refreshes. */
const PRICE_MS = 5_000;
const BOARD_MS: Record<BoardFrame, number> = { "1H": 60_000, "15M": 30_000 };

export function SignalsBoard() {
  const native = useIsNativeApp();
  const [frame, setFrame] = useState<BoardFrame>("1H");
  const [group, setGroup] = useState<Group>("All");
  const [only, setOnly] = useState<"all" | "trades">("all");
  // One market or all of them, remembered on this browser.
  const [market, setMarketState] = useState<string>("all");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MARKET_KEY);
      if (saved && BOARD_MARKETS.some((m) => m.code === saved)) setMarketState(saved);
    } catch {
      /* private window: just don't remember */
    }
  }, []);
  const setMarket = (v: string) => {
    setMarketState(v);
    try {
      localStorage.setItem(MARKET_KEY, v);
    } catch {
      /* private window */
    }
  };
  const fetchOverview = useServerFn(getSignalsOverview);
  const fetchCard = useServerFn(getSignalCard);
  const fetchPrices = useServerFn(getBoardPrices);

  const overview = useQuery({
    queryKey: ["signals-overview"],
    queryFn: () => fetchOverview(),
    refetchInterval: 60_000,
    staleTime: 30_000,
    enabled: native === false,
  });
  const open = overview.data?.open === true;
  // Only the markets on screen are fetched, each on its own, so cards fill in
  // as they're ready instead of waiting for the slowest market.
  const shownMarkets = BOARD_MARKETS.filter(
    (m) => (group === "All" || m.group === group) && (market === "all" || m.code === market),
  );
  const cards = useQueries({
    queries: shownMarkets.map((m) => ({
      queryKey: ["signals-card", frame, m.code],
      queryFn: () => fetchCard({ data: { frame, code: m.code } }),
      refetchInterval: BOARD_MS[frame],
      staleTime: 15_000,
      enabled: open,
    })),
  });
  const prices = useQuery({
    queryKey: ["signals-board-prices"],
    queryFn: () => fetchPrices(),
    refetchInterval: PRICE_MS,
    enabled: open,
  });

  // Website only: the phone apps never show trading signals (store rules).
  if (native) return <Navigate to="/" />;
  if (overview.data && !overview.data.open) return <Closed />;

  const loaded = cards.filter((c) => c.data).length;
  const trades = cards.filter((c) => c.data?.ok && c.data.signal.verdict === "trade").length;
  const r = overview.data?.open ? overview.data.record : null;
  const decided = r ? r.wins + r.losses : 0;
  const rate = r && decided ? Math.round((r.wins / decided) * 100) : null;
  const since = r?.since
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        day: "numeric",
        month: "short",
      }).format(new Date(r.since))
    : null;
  // Live setups first, then the markets waiting.
  const rows = shownMarkets
    .map((m, i) => ({ m, row: cards[i]?.data }))
    .filter(({ row }) => only === "all" || (row?.ok && row.signal.verdict === "trade"))
    .sort((a, b) => rank(b.row) - rank(a.row));

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
      <SignalsHero
        seed={7}
        badge={<LiveBadge>Live · Control room</LiveBadge>}
        title="OG"
        accent="Signals"
        line={
          open && loaded
            ? `${trades} live setup${trades === 1 ? "" : "s"} across ${loaded} markets · prices every 5s`
            : "Reading the live charts…"
        }
        icon={
          <img
            src={signalsIcon}
            alt=""
            width={80}
            height={80}
            decoding="async"
            fetchPriority="high"
            className="h-16 w-16 shrink-0 rounded-2xl border-2 border-emerald-500/70 object-cover shadow-lg sm:h-20 sm:w-20"
          />
        }
        side={
          r ? (
            <Link
              to="/results"
              title="See the full results"
              className="flex items-center gap-3 self-center rounded-2xl border border-emerald-500/30 bg-background/60 p-3 backdrop-blur transition-colors hover:border-emerald-400/70"
            >
              <RingGauge value={rate} label="win rate" sub={since ? `since ${since}` : undefined} />
              <div className="grid gap-1.5 text-sm">
                <span className="font-black text-emerald-400">
                  <Trophy className="mr-1 inline h-4 w-4 text-amber-300" />
                  {r.wins} won
                </span>
                <span className="font-black text-rose-400">{r.losses} lost</span>
                {r.running ? (
                  <span className="text-xs text-muted-foreground">{r.running} running</span>
                ) : null}
                <span className="text-xs font-bold text-coin">Full results →</span>
              </div>
            </Link>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={frame}
            options={["1H", "15M"]}
            onChange={(v) => setFrame(v as BoardFrame)}
            label="Timeframe"
          />
          <Segmented
            value={only === "all" ? "All" : "Live only"}
            options={["All", "Live only"]}
            onChange={(v) => setOnly(v === "All" ? "all" : "trades")}
            label="Show"
          />
          <Segmented
            value={market === "all" ? "All markets" : (MARKET_NAME[market] ?? market)}
            options={["All markets", ...BOARD_MARKETS.map((m) => MARKET_NAME[m.code] ?? m.code)]}
            onChange={(v) =>
              setMarket(
                v === "All markets"
                  ? "all"
                  : (BOARD_MARKETS.find((m) => (MARKET_NAME[m.code] ?? m.code) === v)?.code ?? "all"),
              )
            }
            label="Market"
          />

          {SHOW_GROUPS && (
            <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {GROUPS.filter((g) => g === "All" || BOARD_MARKETS.some((m) => m.group === g)).map(
                (g) => (
                  <button
                    key={g}
                    onClick={() => setGroup(g)}
                    aria-pressed={group === g}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition-colors",
                      group === g
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background/60 text-foreground/80 hover:border-primary/60",
                    )}
                  >
                    {g}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
        {r && r.markets.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none]">
            {r.markets.map((m) => (
              <span
                key={m.label}
                className={cn(
                  "shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums",
                  m.pips >= 0
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-300",
                )}
              >
                {m.label} {m.pips >= 0 ? "+" : "−"}
                {Math.abs(m.pips).toFixed(1)} {m.unit}
              </span>
            ))}
          </div>
        )}
      </SignalsHero>

      {overview.data?.open && (
        <ControlStrip
          live={trades}
          loaded={loaded}
          next={overview.data.next}
          streak={
            r && r.form.length
              ? { result: r.form[r.form.length - 1], count: streakCount(r.form) }
              : null
          }
        />
      )}

      <StartChecklist />

      {overview.data?.open && overview.data.staffOnly && (
        <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-300">
          OG Signals is switched off for members. You can see it because you're staff; turn it on in
          Boss → OG B0T → Signals.
        </p>
      )}

      {overview.isError ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          Couldn't load the signals just now. They'll retry on their own.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ m, row }) =>
            row ? (
              <SignalCard key={m.code} row={row} prices={prices.data} />
            ) : (
              <CardSkeleton key={m.code} code={m.code} />
            ),
          )}
          {rows.length === 0 && (
            <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
              No live setups right now. The engine is watching every market.
            </p>
          )}
        </div>
      )}

      <div className="flex justify-center">
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 rounded-full border border-emerald-500/50 px-4 py-2 text-sm font-bold text-foreground hover:bg-emerald-500/10"
        >
          <Send className="h-4 w-4" /> Get signals followed up on Telegram
        </Link>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Built from live charts by the same engine as OG B0T's Telegram signals. The win rate is from
        every tracked signal's real result; a card's confidence is how strongly the indicators
        agree, not a win rate. Trading is risky: risk 1–2% per trade. Not financial advice.
      </p>
    </div>
  );
}

/** Live setups first (surest first), then markets waiting, then ones still loading. */
function rank(row: BoardRow | null | undefined): number {
  if (!row) return -1;
  if (!row.ok) return 0;
  return row.signal.verdict === "trade" ? 1000 + row.signal.confidencePct : 1;
}

function CardSkeleton({ code }: { code: string }) {
  return (
    <article aria-busy="true" className="rounded-2xl border border-border bg-card/80 p-4">
      <h2 className="font-display text-lg font-black uppercase">{code}</h2>
      <div className="mt-3 h-9 w-40 animate-pulse rounded-md bg-muted" />
      <div className="mt-3 space-y-2">
        <div className="h-3 w-full animate-pulse rounded bg-muted" />
        <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
      </div>
    </article>
  );
}

function Closed() {
  return (
    <div className="mx-auto grid max-w-md place-items-center px-4 py-24 text-center">
      <img src={signalsIcon} alt="" className="mb-4 h-28 w-28 rounded-3xl opacity-80" />
      <Lock className="mb-2 h-5 w-5 text-muted-foreground" />
      <h1 className="text-xl font-black">OG Signals is switched off right now</h1>
      <p className="mt-2 text-sm text-muted-foreground">Check back soon.</p>
    </div>
  );
}

function Segmented({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex rounded-full border border-border bg-background/60 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o}
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "rounded-full px-3.5 py-1 text-xs font-black transition-colors",
            value === o ? "bg-foreground text-background" : "text-foreground/70",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** The price to show: spot when the market has one, else the feed plus the chart shift. */
function livePriceFor(s: SignalSummary, prices: BoardPrices | undefined): number {
  const p = prices?.[s.market as keyof BoardPrices];
  if (p?.spot != null && s.offset) return p.spot;
  if (p?.feed != null) return p.feed + s.offset;
  return s.price;
}

function SignalCard({ row, prices }: { row: BoardRow; prices: BoardPrices | undefined }) {
  const label = BOARD_MARKETS.find((m) => m.code === row.code)?.code ?? row.code;
  if (!row.ok) {
    return (
      <article className="rounded-2xl border border-border bg-card p-4">
        <h2 className="font-black">{label}</h2>
        <p className="mt-2 text-sm text-muted-foreground">No live chart right now. Retrying…</p>
      </article>
    );
  }
  return <LiveCard s={row.signal} price={livePriceFor(row.signal, prices)} />;
}

/** One market's signal with its live price (exported for previews). */
export function LiveCard({ s, price }: { s: SignalSummary; price: number }) {
  const fmt = (n: number) =>
    n.toLocaleString("en-GB", {
      minimumFractionDigits: s.decimals,
      maximumFractionDigits: s.decimals,
      useGrouping: false,
    });
  const move = (from: number, to: number) => {
    const d = Math.abs(to - from);
    return s.pip ? `${(d / s.pip).toFixed(0)} pips` : `${fmt(d)}`;
  };
  // Flash the price green or red when it ticks.
  const prev = useRef(price);
  const [tick, setTick] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    if (price === prev.current) return;
    setTick(price > prev.current ? "up" : "down");
    prev.current = price;
    const t = setTimeout(() => setTick(null), 900);
    return () => clearTimeout(t);
  }, [price]);

  const buy = s.direction === "BUY";
  const wait = s.verdict === "wait";
  const validTill = useMemo(
    () =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(s.validUntil)),
    [s.validUntil],
  );
  const entryHow =
    s.entryType === "limit"
      ? "limit · wait for pullback"
      : s.entryType === "stop"
        ? "on a break"
        : "at market";

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-card/90 p-4 shadow-card transition-transform hover:-translate-y-0.5",
        wait
          ? "border-border"
          : buy
            ? "border-emerald-500/60 shadow-[0_12px_40px_-22px_rgba(16,185,129,0.8)]"
            : "border-rose-500/60 shadow-[0_12px_40px_-22px_rgba(244,63,94,0.8)]",
      )}
    >
      {/* a soft wash of the trade's colour from the top corner */}
      {!wait && (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl",
            buy ? "bg-emerald-500/25" : "bg-rose-500/25",
          )}
        />
      )}
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-black uppercase leading-tight">
            {s.label}
          </h2>
          <p className="text-[0.7rem] font-semibold text-muted-foreground">
            {s.timeframe} · {s.quality}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!wait && <RingGauge value={s.confidencePct} size={44} stroke={5} />}
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black",
              wait
                ? "bg-muted text-foreground/80"
                : buy
                  ? "bg-emerald-500 text-black"
                  : "bg-rose-500 text-white",
            )}
          >
            {wait ? (
              <Pause className="h-3 w-3" />
            ) : buy ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" />
            )}
            {wait ? "WAIT" : s.direction}
          </span>
        </div>
      </div>

      <div className="relative mt-3 flex items-baseline gap-2">
        <span
          className={cn(
            "font-mono text-3xl font-black tabular-nums transition-colors duration-700",
            tick === "up"
              ? "text-emerald-400"
              : tick === "down"
                ? "text-rose-400"
                : "text-foreground",
          )}
        >
          {fmt(price)}
        </span>
        {s.changePct != null && (
          <span
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[0.7rem] font-bold",
              s.changePct >= 0
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-rose-500/15 text-rose-400",
            )}
          >
            {s.changePct >= 0 ? "+" : ""}
            {s.changePct.toFixed(2)}%
          </span>
        )}
      </div>

      {wait ? (
        <div className="relative mt-3 space-y-1 rounded-xl border border-border/70 bg-background/40 p-3 text-sm">
          <p className="font-bold">No trade right now</p>
          <p className="text-xs text-muted-foreground">{s.waitReason}</p>
          <p className="text-xs text-muted-foreground">
            Leaning <b className={buy ? "text-emerald-400" : "text-rose-400"}>{s.direction}</b>.
          </p>
        </div>
      ) : (
        <>
          <LevelLadder
            direction={s.direction}
            entry={s.entry}
            stop={s.stop}
            targets={s.targets}
            price={price}
            fmt={fmt}
          />
          <div className="relative mt-3 grid grid-cols-2 gap-2 text-xs">
            <Level label="Entry" value={fmt(s.entry)} note={entryHow} />
            <Level label="Stop loss" value={fmt(s.stop)} note={move(s.entry, s.stop)} tone="rose" />
            {s.targets.map((t, i) => (
              <Level key={i} label={`TP${i + 1}`} value={fmt(t)} note={s.rrs[i]} tone="emerald" />
            ))}
          </div>
        </>
      )}

      <div className="relative mt-3 space-y-1 border-t border-border/60 pt-3 text-xs">
        {s.trends.length > 0 && (
          <p className="font-semibold text-foreground/85">📊 {s.trends.join("  ")}</p>
        )}
        {s.cautions.slice(0, 2).map((c) => (
          <p key={c} className="text-amber-300">
            ⚠️ {c}
          </p>
        ))}
        {!wait && <p className="text-muted-foreground">❌ Cancel if {s.cancelIf}</p>}
        {s.tested && <p className="text-muted-foreground">🧪 {s.tested}</p>}
        <p className="text-muted-foreground">⏳ Valid till {validTill} UK</p>
      </div>
    </article>
  );
}

function Level({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "emerald" | "rose";
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/40 px-2.5 py-1.5">
      <div className="flex items-center justify-between gap-1 text-[0.6rem] font-bold uppercase tracking-wider text-muted-foreground">
        <span className="shrink-0">{label}</span>
        {note && <span className="min-w-0 truncate normal-case tracking-normal">{note}</span>}
      </div>
      <div
        className={cn(
          "font-mono text-sm font-black tabular-nums",
          tone === "rose" ? "text-rose-400" : tone === "emerald" ? "text-emerald-400" : "",
        )}
      >
        {value}
      </div>
    </div>
  );
}
