/**
 * Auto-posted scalp signals. Every minute (pg_cron → /api/public/signal-scan)
 * the gold and bitcoin 5-minute scalps are built with the same engine as the
 * bot, and any scoring 70% confidence or more go to the AI desk; the ones it
 * backs are posted to the signals channel by the separate signals bot, with
 * the % on the card.
 *
 * Confidence is indicator agreement (see buildPlan in trade-signal.ts), never a
 * win rate, and it tops out at 90%: a 90% signal is one where every timeframe
 * agrees and nothing (chop, momentum against, light volume, a quiet session)
 * knocks points off.
 *
 * Every 10 minutes, and a few minutes after the times the market usually moves
 * (opens, US data, the gold fix, the London close, high-impact USD news), the
 * AI desk also scouts both markets (maybeDeskScout) and
 * posts the card when every AI agrees, whatever the confidence.
 *
 * A market isn't posted again while its last post is still valid, unless the
 * new signal goes the other way. Needs the SIGNALS_BOT_TOKEN and
 * SIGNALS_CHANNEL_ID secrets; without them the scan does nothing.
 */
import { priorityRotating, type SignalMarket } from "./signal-markets";
import { signalRequest, type SignalPair, type SignalTimeframe } from "@/lib/telegram-signals";
import type { CalendarEvent } from "./trade-signal-extras";
import { DEFAULT_ENGINE_CONFIG, type ConcurrencyConfig } from "./engine-config";

type Admin = any;

/** The lowest confidence that gets posted (90% is the engine's top score). */
export const BROADCAST_MIN_CONFIDENCE = 65;
/** From here every timeframe agrees: the alert says TOP. */
const TOP_CONFIDENCE = 90;
/** Gold and Bitcoin (the Boss brought gold back, 2026-11-07). */
export const BROADCAST_MARKETS: SignalPair[] = ["XAU", "BTC"];

/**
 * The other signal markets the scan reads when the "All other pairs" switch is on (silver, EURUSD,
 * GBPUSD, US oil: SIGNAL_MARKETS past gold and bitcoin). They were never scanned before, so the switch
 * posted nothing (the Boss, 2026-12-01: "havnt seen any other pairs"). Pure.
 */
export function extraScanAsks(
  markets: readonly string[],
  frame: SignalTimeframe,
  pairsOn: boolean,
  slot?: number,
): string[] {
  if (!pairsOn) return [];
  const extras = markets.filter((m) => m !== "XAUUSD" && m !== "BTCUSD");
  // Many pairs (the Boss's list, 2026-12-01): a few each pass, in turn, commodities first (the best rebate,
  // the Boss 2026-12-03; priorityRotating, signal-markets.ts).
  return (slot == null ? extras : priorityRotating(extras, slot)).map(
    (m) => `${m} signal ${frame}`,
  );
}
const POSTS = "signal_broadcasts";

type Built = {
  reply: string;
  plan?: {
    market: string;
    label: string;
    direction: "BUY" | "SELL";
    confidencePct: number;
    entry: number;
    expiresAt: string;
    /** Where it came from: what the AI desk said is stored with the trade (feeds.desk). */
    feeds?: Record<string, unknown>;
  };
  /** The engine's full read (levels even for a wait), for shadow trades. */
  summary?: import("./trade-signal-context.server").SignalSummary;
};

type ShadowReason = import("./signal-shadows.server").ShadowReason;

/** The same signal with what the AI desk said about it, kept with the trade. */
function withDesk(
  signal: Built,
  desk: "backed" | "no_ai" | "unanimous" | "relaxed",
  extra: Record<string, unknown> = {},
): Built {
  if (!signal.plan) return signal;
  return {
    ...signal,
    plan: { ...signal.plan, feeds: { ...(signal.plan.feeds ?? {}), desk, ...extra } },
  };
}

type PostDeps = {
  /** Posts to the channel; resolves with the message id, or null if it didn't go. */
  post: (text: string) => Promise<number | null>;
  /**
   * The AI desk's check on a chart-engine alert, just before it's posted:
   * the signal to post (the chief may have moved the take profit), or null
   * when the desk is against it (or it's too late in this run to ask).
   */
  confirm?: (signal: Built) => Promise<Built | null>;
  /** The test account's lot and balance on the card (paper-account.server.ts), when it's running. */
  paper?: (signal: Built) => Promise<Built>;
  /**
   * The last check before an alert goes out (signal-gate.ts): a reason to
   * hold it back when its record says it's a loser, else null. Covers both
   * the accuracy hold (a losing record/bench) and the posting throttle
   * (confidence floor, cooldown).
   */
  gate?: (signal: Built) => Promise<string | null>;
  /**
   * The accuracy half of the gate only (the losing-record/bench hold), without
   * the posting throttle. When `autopilot` is on, a setup the full gate holds
   * back only because of the throttle — not this — is still traded on the
   * account, silently (the Boss, 2026-12-12: "let my pc actively scan for set
   * ups and initiate it"). The group post stays gated by the full `gate`.
   */
  tradeGate?: (signal: Built) => Promise<string | null>;
  /** Autopilot: trade every accuracy-passing setup, even ones under the posting bar. */
  autopilot?: boolean;
  /** Keeps a silent shadow of a setup that isn't sent (signal-shadows.server.ts). */
  shadow?: (signal: Built, reason: ShadowReason) => Promise<void>;
  follow?: (signal: Built, messageId: number, card: string) => Promise<void>;
  /**
   * Places the Boss's MT5 trade for the alert (mt5-autotrade.server.ts). It
   * starts with the post, not after it (the Boss, 2026-11-28: "place trades
   * instantly and announce simultaneously in the signal group; a super fast
   * scalp takes priority"): a 1- or 5-minute scalp's order goes first and the
   * post follows the moment it's sent; anything slower goes at the same time
   * as the post. follow still calls it as a backstop (the setup can only be
   * traded once).
   */
  trade?: (signal: Built) => Promise<unknown>;
  /**
   * The trading strategy's filter (trade-strategy.ts strategyBlocks): why an
   * alert for this market, chart and setup isn't posted, or null. The live
   * scan always passes it (buildScanDeps).
   */
  strategyBlocks?: (market: string, frame: string, setup?: unknown) => string | null;
  now: () => number;
  /**
   * After this time the AI desk isn't asked in this run (it would overrun the
   * cron's time); an alert that needed it is noted as "desk_late".
   */
  deskUntil?: number;
  /** Notes what happened to each setup, for the scan log (signal-scan-log.ts). */
  note?: (n: import("./signal-scan-log").ScanNote) => void;
};

export type ScanDeps = PostDeps & {
  build: (ask: string) => Promise<Built>;
  /** The scalp timeframes scanned (default just 5-minute). */
  frames?: SignalTimeframe[];
  /** The markets scanned (default BROADCAST_MARKETS); set for a one-market send. */
  markets?: SignalPair[];
  /** The confidence an alert needs for a market (learned; default BROADCAST_MIN_CONFIDENCE). */
  alertBar?: (market: string) => Promise<number>;
};

/** The lines a signals-chat card keeps: the trade, the stop, the take profit, timeframe and confidence. */
const CARD_KEEPS = ["🟢", "🔴", "🛑", "🎯", "⏱"];

/**
 * The signals chat's card, as the Boss wants it: just the trade, the stop,
 * the take profit (with the money on the demo's lot) and the timeframe and
 * confidence. Everything else (the demo balance and lot, the profit-lock
 * plan, set-ups, warnings, news) is left off: the results post at the bottom
 * of the chat covers the balance, and updates still go into the card as the
 * trade runs. A reply that isn't a trade card is left as it is.
 */
export function compactCard(reply: string): string {
  const kept = reply
    .split("\n")
    .filter((l) => CARD_KEEPS.some((k) => l.startsWith(k)))
    // No money on the trade bot's card (the Boss's split): the Copy Trader
    // B0T's tally covers lots and dollars.
    .map((l) => l.replace(/ · [−+-]\$[\d,]+(?:\.\d+)?/g, ""));
  return kept.length ? kept.join("\n") : reply;
}

/** The scanner's chart for a card's timeframe label ("1M", "5M", "15M", "1H"); 5m otherwise. */
/** A super fast scalp (1- or 5-minute): its trade goes before its post. Pure. */
export function isFastScalp(frame: SignalTimeframe): boolean {
  return frame === "1m" || frame === "5m";
}

export function frameOf(label: string | undefined): SignalTimeframe {
  const f = (label ?? "").toLowerCase() as SignalTimeframe;
  return (["1m", "5m", "15m", "1h"] as SignalTimeframe[]).includes(f) ? f : "5m";
}

/** The card as posted in the signals chat (compactCard); the card carries the confidence %. */
export function channelCard(reply: string, _confidencePct = TOP_CONFIDENCE): string {
  return compactCard(reply);
}

/**
 * Practice (signal plan step 3, on the PC only): reads markets the main scan doesn't post on and records what
 * it would have done as shadow trades ("practice", or the wait's own reason). It has no way to post or trade:
 * it is given only the reader and the shadow recorder. Never throws.
 */
export async function practiceScan(deps: {
  build: (ask: string) => Promise<Built>;
  shadow: (signal: Built, reason: import("./signal-shadows.server").ShadowReason) => Promise<void>;
  markets: readonly string[];
  frames: readonly string[];
}): Promise<{ read: number; setups: number; failed: number }> {
  const { waitReasonKind } = await import("./signal-shadows.server");
  let read = 0;
  let setups = 0;
  let failed = 0;
  for (const market of deps.markets)
    for (const frame of deps.frames) {
      try {
        const signal = await deps.build(`${market} signal ${frame}`);
        read++;
        if (signal.plan) {
          setups++;
          await deps.shadow(signal, "practice");
        } else {
          const why = waitReasonKind(signal.summary?.waitReason);
          if (why) await deps.shadow(signal, why);
        }
      } catch {
        failed++;
      }
    }
  return { read, setups, failed };
}

export async function scanAndBroadcast(
  admin: Admin,
  deps: ScanDeps,
): Promise<{ checked: number; posted: string[] }> {
  const posted: string[] = [];
  let checked = 0;
  const scanMarkets = deps.markets ?? BROADCAST_MARKETS;
  // The other pairs join the full scan only (not a one-market send), and only while their switch is on.
  let pairsOn = false;
  if (!deps.markets) {
    try {
      const { engineConfig } = await import("./engine-config.server");
      pairsOn = Boolean((await engineConfig()).group.pairs);
    } catch {
      pairsOn = false;
    }
  }
  const { SIGNAL_MARKETS, RETIRED_MARKETS } = await import("./signal-markets");
  // Signal plan step 5: practice markets proven in this session (their record on the PC, on unseen trades
  // too) join the pairs' scan while the "pairs" switch is on.
  let proven: string[] = [];
  if (pairsOn) {
    const { provenNow } = await import("./market-record");
    const { loadRecords } = await import("./market-record.server");
    proven = provenNow(
      await loadRecords().catch(() => null),
      new Set<string>([...SIGNAL_MARKETS, ...RETIRED_MARKETS]),
    );
  }
  const scans = (deps.frames ?? ["5m"])
    .flatMap((frame) => [
      ...scanMarkets.map((pair) => ({
        pair: pair as string,
        frame,
        ask: signalRequest(pair, frame),
      })),
      ...proven.map((m) => ({ pair: m, frame, ask: `${m} signal ${frame}` })),
      // A few pairs a pass, in turn, so the pass stays inside its time; practice (the PC) reads the rest.
      ...extraScanAsks(SIGNAL_MARKETS, frame, pairsOn, Math.floor(Date.now() / 60_000)).map(
        (ask) => ({
          pair: ask.split(" ")[0],
          frame,
          ask,
        }),
      ),
    ])
    .filter(
      // No 1-minute bitcoin trades (the Boss, 2026-12-02: "do 5min trades for btc"): its 5-minute chart only.
      (s) => !(s.frame === "1m" && /^BTC/.test(s.pair)),
    );
  for (const { pair, frame, ask } of scans) {
    let signal: Built;
    try {
      signal = await deps.build(ask);
    } catch (e) {
      console.warn(`[signals] scan of ${pair} ${frame} failed`, e);
      deps.note?.({ market: pair, frame, outcome: "build_failed" });
      continue;
    }
    checked++;
    const plan = signal.plan;
    // What isn't sent is still followed, silently, for the Boss's report.
    if (!plan) {
      const { waitReasonKind } = await import("./signal-shadows.server");
      const why = waitReasonKind(signal.summary?.waitReason);
      if (why && deps.shadow) await deps.shadow(signal, why);
      deps.note?.({
        market: pair,
        frame,
        outcome: "waiting",
        detail: (signal.summary?.waitReason ?? why ?? "no setup").slice(0, 120),
      });
      continue;
    }
    const bar = deps.alertBar
      ? await deps.alertBar(plan.market).catch(() => BROADCAST_MIN_CONFIDENCE)
      : BROADCAST_MIN_CONFIDENCE;
    // The score learns from the shadow trades' results per score band (signal-score.ts, the Boss, 2026-12-10).
    // The plan keeps its raw score, so what's stored never feeds the learning back on itself.
    const { learnedScore } = await import("./signal-score");
    const { scoreBands } = await import("./signal-score.server");
    const score = learnedScore(plan.confidencePct, await scoreBands(admin).catch(() => ({})));
    if (score < bar) {
      if (deps.shadow) await deps.shadow(signal, "below_alert");
      deps.note?.({
        market: plan.market,
        frame,
        outcome: "below_bar",
        confidence: score,
        detail: `needs ${bar}%`,
      });
      continue;
    }
    if (await postOnce(admin, deps, signal, (s) => channelCard(s.reply, plan.confidencePct), true))
      posted.push(
        `${plan.market} ${plan.direction}${frame === "5m" ? "" : ` ${frame.toUpperCase()}`}`,
      );
  }
  return { checked, posted };
}

type PostRow = {
  direction: string;
  message_id?: number | null;
  created_at?: string;
  entry?: number | null;
};

/** After a stop loss, the same side isn't posted again for this long. */
export const AFTER_STOP_MS = 3 * 60_000;
/**
 * Most alerts one market can have running at once (the Boss, 2026-11-03:
 * "increase the frequency, up to 10 trades at the same time, any direction").
 * Same confidence bar — more trades come from room and shorter cooldowns, not
 * a lower bar.
 */
export const MAX_RUNNING_PER_MARKET = 10;
/** A second same-side alert waits at least this long after the last running one. */
export const SAME_SIDE_GAP_MS = 90_000;
/** Entries closer than this share of the risk are the same setup, not a new trade. */
export const SAME_SETUP_R = 0.3;
/** This many trades can run on the base bar before the bar starts rising. */
export const CONCURRENCY_FREE = 3;
/** Each extra concurrent trade adds this much to the confidence needed. */
export const CONCURRENCY_STEP = 2;
/** The concurrency-scaled bar never climbs past this. */
export const CONCURRENCY_BAR_MAX = 84;

/**
 * As more trades run at once, the next one needs more confidence (the Boss,
 * 2026-11-04, accuracy): the first CONCURRENCY_FREE run on the base bar, each
 * extra adds CONCURRENCY_STEP, capped at CONCURRENCY_BAR_MAX. Offsets the
 * higher concurrency cap so the last slots aren't filled with weak setups. Pure.
 */
export function concurrencyBar(
  running: number,
  cfg: { free: number; step: number; barMax: number } = {
    free: CONCURRENCY_FREE,
    step: CONCURRENCY_STEP,
    barMax: CONCURRENCY_BAR_MAX,
  },
): number {
  // No extra floor for the first few (desk/random keep their own lower bars).
  if (running <= cfg.free) return 0;
  const extra = running - cfg.free;
  return Math.min(cfg.barMax, BROADCAST_MIN_CONFIDENCE + extra * cfg.step);
}

type TradeState = "running" | "stopped_recently" | "over";

/**
 * Where the trade behind a still-valid alert stands: running (or unknown: no
 * tracked trade, no table), stopped out less than AFTER_STOP_MS ago, or over
 * (take profit, called off, or stopped out longer ago).
 */
async function tradeState(
  admin: Admin,
  market: string,
  post: PostRow,
  now: number,
  afterStopMs: number = AFTER_STOP_MS,
): Promise<TradeState> {
  if (!post.message_id) return "running";
  try {
    let q = admin
      .from("trade_signals")
      .select("status, closed_at")
      .eq("market", market)
      .eq("sender_worker", "trade")
      .eq("message_id", post.message_id);
    // Message ids are per chat: only a trade recorded with this post.
    if (post.created_at)
      q = q.gte("created_at", new Date(Date.parse(post.created_at) - 5 * 60_000).toISOString());
    const { data, error } = await q.order("created_at", { ascending: false }).limit(1);
    const row = ((data ?? []) as { status: string; closed_at: string | null }[])[0];
    if (error || !row) return "running";
    const { isActive } = await import("./trade-signal-outcome");
    if (isActive(row.status as never)) return "running";
    if (row.status === "stopped") {
      const closed = Date.parse(row.closed_at ?? "");
      return Number.isFinite(closed) && now - closed >= afterStopMs ? "over" : "stopped_recently";
    }
    return "over";
  } catch {
    return "running";
  }
}

/**
 * Whether a new alert may run alongside the market's other still-valid ones.
 * Several trades can run at once: up to MAX_RUNNING_PER_MARKET per market,
 * either side. A same-side one waits SAME_SIDE_GAP_MS after the last running
 * one on that side, must enter at least SAME_SETUP_R of the risk away from
 * each of them (else it's the same setup found again), and that side sits out
 * AFTER_STOP_MS after a stop loss.
 */
async function roomForAnother(
  admin: Admin,
  plan: NonNullable<Built["plan"]>,
  stop: number | undefined,
  posts: PostRow[],
  now: number,
  cfg: ConcurrencyConfig = DEFAULT_ENGINE_CONFIG.concurrency,
): Promise<boolean> {
  const afterStopMs = cfg.afterStopMins * 60_000;
  const states = await Promise.all(
    posts.map((p) => tradeState(admin, plan.market, p, now, afterStopMs)),
  );
  const running = posts.filter((_, i) => states[i] === "running");
  if (running.length >= cfg.perMarket) return false;
  const same = (p: PostRow) => p.direction === plan.direction;
  // The more already running on its side, the surer this one has to be. A
  // hedge (the other side) only counts trades on its own side, so it goes out
  // at the base bar (the Boss, 2026-11-11: "try increase hedging").
  if (plan.confidencePct < concurrencyBar(running.filter(same).length, cfg)) return false;
  if (posts.some((p, i) => same(p) && states[i] === "stopped_recently")) return false;
  const risk = stop != null ? Math.abs(plan.entry - stop) : NaN;
  const sameSideGapMs = cfg.sameSideGapMins * 60_000;
  for (const p of running.filter(same)) {
    const at = Date.parse(p.created_at ?? "");
    if (Number.isFinite(at) && now - at < sameSideGapMs) return false;
    if (
      risk > 0 &&
      p.entry != null &&
      Math.abs(Number(p.entry) - plan.entry) < cfg.sameSetupR * risk
    )
      return false;
  }
  return true;
}

/**
 * Posts an alert when there's room for it alongside the market's other
 * running ones (roomForAnother), then follows it and logs it in
 * signal_broadcasts. True if it went.
 */
/**
 * A signal ready to announce: as it is when it's a market entry; a waiting entry moved to a market entry
 * at Vantage's live price (the side it fills on) once price is close (signal-entry.ts), else null.
 */
async function enterAtMarket(signal: Built): Promise<Built | null> {
  const plan = signal.plan as
    | (NonNullable<Built["plan"]> & {
        entryType?: "market" | "limit" | "stop";
        stop: number;
        targets?: number[];
        decimals?: number;
      })
    | undefined;
  if (!plan) return null;
  if (!plan.entryType || plan.entryType === "market") return signal;
  const { nearEntry, shiftLevels, marketCard } = await import("./signal-entry");
  const { brokerQuote } = await import("./broker-quotes.server");
  const q = await brokerQuote(plan.market).catch(() => null);
  const price = q ? (plan.direction === "BUY" ? q.ask : q.bid) : Number(signal.summary?.price);
  if (!nearEntry(plan, price)) return null;
  const dp = plan.decimals ?? signal.summary?.decimals ?? 2;
  const px = Number(price.toFixed(dp));
  const moved = shiftLevels(plan, px);
  return {
    ...signal,
    reply: marketCard(signal.reply, plan.entry, px, dp),
    plan: {
      ...moved,
      feeds: { ...plan.feeds, enteredAtMarket: { from: plan.entry, type: plan.entryType } },
    },
    ...(signal.summary ? { summary: shiftLevels(signal.summary, px) } : {}),
  };
}

/** The Boss's recently closed trades, newest first: one read a minute at most, shared by every pick. */
let closedCache: {
  at: number;
  rows: { market: string; direction: string; profit: number | null; closedAt: number }[];
} | null = null;
async function recentClosed(admin: Admin, now: number) {
  if (closedCache && now - closedCache.at < 60_000) return closedCache.rows;
  const { data } = await admin
    .from("mt5_trades")
    .select("market, direction, profit, closed_at")
    .eq("status", "closed")
    .gte("closed_at", new Date(now - 3 * 3_600_000).toISOString())
    .order("closed_at", { ascending: false })
    .limit(80);
  const rows = (
    (data ?? []) as {
      market: string;
      direction: string;
      profit: number | null;
      closed_at: string;
    }[]
  ).map((r) => ({
    market: r.market,
    direction: r.direction,
    profit: r.profit == null ? null : Number(r.profit),
    closedAt: Date.parse(r.closed_at),
  }));
  closedCache = { at: now, rows };
  return rows;
}

/**
 * Win rate without fewer trades (entry-quality.ts, the Boss, 2026-12-03): a signal against both the
 * 1-hour and the 15-minute trend, or on a side that just lost LOSS_STREAK in a row, isn't dropped; it waits
 * as a limit order half a stop further on (sells higher, buys lower). Never throws.
 */
async function waitForBetterPrice(admin: Admin, signal: Built, now: number): Promise<Built> {
  const plan = signal.plan as
    | (NonNullable<Built["plan"]> & {
        entryType?: "market" | "limit" | "stop";
        stop: number;
        targets?: number[];
      })
    | undefined;
  if (!plan || !(Number(plan.stop) > 0)) return signal;
  try {
    const q = await import("./entry-quality");
    // After LOSS_STREAK losses in a row on this market and side, that side places nothing until
    // STREAK_PAUSE_MS after the last one (the Boss's 2026-12-03 screenshots: waiting deeper wasn't enough).
    if (q.onLosingStreak(await recentClosed(admin, now), plan.market, plan.direction, now))
      return { ...signal, plan: undefined } as Built;
    // Bitcoin never trades against its 1-hour trend (the Boss, 2026-12-03: OK'd after 105 sells, no buys),
    // except a hedge of an open trade (the Boss, 2026-12-04: "btc yes hedge").
    if (q.blockedByTrend(plan.market, plan.direction, signal.summary?.trends, !!plan.feeds?.hedge))
      return { ...signal, plan: undefined } as Built;
    if (!q.againstTrend(plan.direction, signal.summary?.trends)) return signal;
    const deeper = q.deeperLimit(plan);
    return {
      ...signal,
      plan: {
        ...deeper,
        feeds: { ...(plan.feeds ?? {}), betterPrice: "against_trend" },
      },
      ...(signal.summary ? { summary: q.deeperLimit(signal.summary) } : {}),
    };
  } catch {
    return signal;
  }
}

async function postOnce(
  admin: Admin,
  deps: PostDeps,
  found: Built,
  card: (s: Built) => string,
  askDesk = false,
  /**
   * HFT's own signals (flood fill, reversals): with HFT on they trade silently and aren't posted in the group
   * (the Boss, 2026-12-02: "when in flood hft mode, don't announce them signals in the group. Only show the
   * signals from all other strats").
   */
  silentInHft = false,
) {
  let signal = await waitForBetterPrice(admin, found, deps.now());
  if (!signal.plan) return false;
  // A waiting (pullback or breakout) entry isn't announced: it goes out as a market entry once price is
  // close, else it waits silently for the next minute's scan (the Boss, 2026-12-01).
  const entered = await enterAtMarket(signal);
  if (!entered) {
    // A clear signal still away from its entry goes in MetaTrader's limit order book, silently (2 per pair,
    // strongest first: placeAutoTrade), HFT on or off (the Boss, 2026-12-02: "don't just announce, place the
    // actual trades as limit orders"). The copy bot announces it when it fills.
    let placed: unknown;
    if (deps.trade) {
      // Only what could be posted: the market switched on, not a blocked setup, not held back by the gate.
      const cfg = await import("./engine-config.server")
        .then((m) => m.engineConfig())
        .catch(() => DEFAULT_ENGINE_CONFIG);
      const { groupAllows } = await import("./engine-config");
      const p = signal.plan;
      // Autopilot places a limit order for any accuracy-passing setup (the bench only), not just the
      // ones good enough to post; otherwise the full gate (incl. the posting throttle) applies as before.
      const brake = deps.autopilot && deps.tradeGate ? deps.tradeGate : deps.gate;
      const ok =
        groupAllows(cfg.group, p.market) &&
        !deps.strategyBlocks?.(
          p.market,
          frameOf(signal.summary?.timeframe),
          (p.feeds as { setup?: unknown } | undefined)?.setup,
        ) &&
        !(brake ? await brake(signal).catch(() => null) : null);
      placed = ok
        ? await deps.trade(signal).catch((e) => `failed: ${(e as Error).message}`)
        : "held back";
      // Both sides of the market in HFT (the Boss, 2026-12-05): the mirror order on the other side of the price.
      const price = Number(signal.summary?.price);
      const hftNow = ok
        ? await import("./copy-mirror.server").then((m) => m.hftOn()).catch(() => false)
        : false;
      if (hftNow && Number.isFinite(price)) {
        const { mirrorLimit } = await import("./flood-rules");
        const other = mirrorLimit(p as never, price) as typeof p | null;
        if (other) await deps.trade({ ...signal, plan: other }).catch(() => undefined);
      }
    }
    deps.note?.({
      market: signal.plan.market,
      frame: frameOf(signal.summary?.timeframe),
      outcome: "waiting_entry",
      confidence: signal.plan.confidencePct,
      // What the account did with it (a limit order placed, or why not), so the scan log shows it.
      ...(typeof placed === "string" ? { detail: placed.slice(0, 120) } : {}),
    });
    return false;
  }
  signal = entered;
  const plan = signal.plan!;
  const note = (outcome: import("./signal-scan-log").ScanOutcome, detail?: string) =>
    deps.note?.({
      market: plan.market,
      frame: frameOf(signal.summary?.timeframe),
      outcome,
      confidence: plan.confidencePct,
      ...(detail ? { detail: detail.slice(0, 120) } : {}),
    });
  // The engine config: the posting limits and the signals group's switchboard
  // (set from the Copy Trader B0T's card or the website).
  const engineCfg = await import("./engine-config.server")
    .then((m) => m.engineConfig())
    .catch(() => DEFAULT_ENGINE_CONFIG);
  const { groupAllows } = await import("./engine-config");
  if (!groupAllows(engineCfg.group, plan.market)) {
    note("switched_off");
    return false;
  }
  // The strategy (trade-strategy.ts): bitcoin never posts its losing setup; still followed silently.
  const blocked =
    deps.strategyBlocks?.(
      plan.market,
      frameOf(signal.summary?.timeframe),
      (plan.feeds as { setup?: unknown } | undefined)?.setup,
    ) ?? null;
  if (blocked) {
    await deps.shadow?.(signal, "spread").catch(() => undefined);
    note("strategy_off", blocked);
    return false;
  }
  // Learned from the Boss's trades (trade-learning.ts, 2026-12-04): a stop closer than the bot's minimum (5
  // spreads on gold, 4 elsewhere) gets widened at the broker and mostly lost (gold 28% won). Kept as a
  // practice trade instead, so the learning still sees how it would have done.
  {
    const [{ currentSpreads }, risk, { stopTooTight }] = await Promise.all([
      import("./mt5-autotrade.server"),
      import("./risk-sizing"),
      import("./trade-learning"),
    ]);
    const spread = (await currentSpreads(admin).catch(() => ({}) as Record<string, number>))[
      plan.market
    ];
    const min = risk.minStopSpreads(plan.market);
    const stop = Number((plan as { stop?: unknown }).stop);
    if (Number.isFinite(stop) && stopTooTight(Math.abs(plan.entry - stop), spread, min)) {
      await deps.shadow?.(signal, "spread").catch(() => undefined);
      note("strategy_off", `stop under ${min} spreads`);
      return false;
    }
  }
  const nowIso = new Date(deps.now()).toISOString();
  // Alerts from before the Boss's last purge of the chat don't count any more.
  const { chatPurgedAt } = await import("./signal-chat.server");
  const purgedAt = await chatPurgedAt().catch(() => null);
  const { data: live, error } = await admin
    .from(POSTS)
    .select("direction, message_id, created_at, entry")
    .eq("market", plan.market)
    .gt("expires_at", nowIso)
    .gte("created_at", new Date(purgedAt ?? 0).toISOString())
    .order("created_at", { ascending: false })
    .limit(100);
  // Without the table there's no way to tell repeats apart: post nothing.
  if (error) {
    console.warn("[signals] broadcast check failed", error.message);
    note("check_failed");
    return false;
  }
  // Several trades can run at once, but not the same setup twice. The limits
  // (per-market cap, concurrency bar, gaps, cooldown) come from the Boss's
  // engine config, falling back to the defaults = the original constants.
  // High-frequency mode (the copier card's switch): no cap on trades at once
  // and shorter waits; the gate and "not the same setup twice" stay.
  const hft = await import("./copy-mirror.server").then((m) => m.hftOn()).catch(() => false);
  const { hftConcurrency } = await import("./engine-config");
  if (
    !(await roomForAnother(
      admin,
      plan,
      signal.summary?.stop,
      (live ?? []) as PostRow[],
      deps.now(),
      hft ? hftConcurrency(engineCfg.concurrency) : engineCfg.concurrency,
    ))
  ) {
    note("no_room");
    return false;
  }

  // Only what's most likely to win goes out (signal-gate.ts); the rest is
  // followed silently, so learning still sees it. Before the desk, so a
  // held-back alert never costs an AI call.
  const held = deps.gate ? await deps.gate(signal).catch(() => null) : null;
  if (held) {
    // Autopilot: a setup held back only by the posting throttle (its record/bench is fine) is still
    // traded on the account, silently — the group just doesn't get a card for it (the Boss, 2026-12-12).
    // The account's own brakes (floor, the $30 cap, concurrency above) still apply inside placeAutoTrade.
    if (deps.autopilot && deps.trade) {
      const accuracyHold = deps.tradeGate ? await deps.tradeGate(signal).catch(() => held) : held;
      if (!accuracyHold) {
        const r = await deps.trade(signal).catch((e) => `failed: ${(e as Error).message}`);
        note("autopilot", typeof r === "string" ? r.slice(0, 120) : "traded");
        return false;
      }
    }
    await deps.shadow?.(signal, "losing_record").catch(() => undefined);
    note("held", held);
    return false;
  }
  // Every AI works with the chart engine: an engine alert goes out when the
  // desk backs it (asked only now, so repeats never cost an AI call). The
  // Boss can switch the double-check off, and high-frequency mode skips it
  // (it takes 10-20 seconds); the floor and the gate above always apply.
  if (askDesk && deps.confirm && engineCfg.group.deskCheck && !hft) {
    if (deps.deskUntil && deps.now() > deps.deskUntil) {
      note("desk_late");
      return false;
    }
    const backed = await deps.confirm(signal);
    if (!backed?.plan || backed.plan.direction !== plan.direction) {
      note("desk_no");
      return false;
    }
    signal = backed;
  }
  if (deps.paper) signal = await deps.paper(signal).catch(() => signal);
  if (silentInHft && hft) {
    // Traded on the Boss's account (and members' copies), never announced in the group.
    if (deps.trade) await deps.trade(signal).catch(() => undefined);
    note("hft_silent");
    return true;
  }
  // Only active trades are shown (the Boss, 2026-12-02: "don't mention entries before you enter, only show
  // active trades, not limit orders"): the order goes in first, and the card is posted, already in the done
  // tense, only once it filled. A limit order, or a setup the account turned down, stays out of the group.
  const result = deps.trade
    ? await deps.trade(signal).catch(() => "failed: the order call threw")
    : undefined;
  const shown = groupShows(result);
  if (shown === "no") {
    note("not_active", typeof result === "string" ? result : undefined);
    return false;
  }
  const { journalCard } = await import("./trade-signal-tracker.server");
  const text = shown === "entered" ? journalCard(card(signal), [], null, true) : card(signal);
  const messageId = await deps.post(text);
  if (messageId === null) {
    note("not_sent");
    return false;
  }
  note("posted");
  // App notifications without Telegram (push.ts): every member who wants new signals. Never waits on it.
  void import("./push")
    .then(async ({ signalPush }) => {
      const p = signal.plan;
      const sum = signal.summary;
      if (!p || !sum) return;
      const { pushSend } = await import("./push.server");
      await pushSend(
        signalPush({
          id: `${p.market}-${messageId}`,
          label: p.label ?? p.market,
          direction: p.direction,
          entry: sum.entry,
          stop: sum.stop,
          tp1: sum.targets?.[0] ?? sum.entry,
        }),
      );
    })
    .catch(() => undefined);
  await deps.follow?.(signal, messageId, text);
  await admin.from(POSTS).insert({
    market: plan.market,
    timeframe: signal.summary?.timeframe ?? "5M",
    direction: plan.direction,
    confidence_pct: plan.confidencePct,
    entry: plan.entry,
    expires_at: plan.expiresAt,
    message_id: messageId,
    // The scan's own clock, so the same-side gap is measured on one clock.
    created_at: new Date(deps.now()).toISOString(),
  });
  return true;
}

/**
 * Whether the group sees a card, from the account's answer (placeAutoTrade): "entered" once the trade is
 * open; "as_signal" when the account isn't trading at all (switched off, MetaApi not set up, or a
 * market-bias call that's never traded), so the group still gets its calls; "no" for a limit order or a
 * setup the account turned down. Pure.
 */
export function groupShows(result: unknown): "entered" | "as_signal" | "no" {
  if (result === "opened") return "entered";
  if (result === undefined || result === null) return "as_signal";
  if (typeof result !== "string") return "no";
  return /^skipped: (switched off|MetaApi not set up|bias call)/.test(result) ? "as_signal" : "no";
}

/**
 * Flood mode (flood-rules.ts, the Boss, 2026-12-01): after the scan and the HFT steps have had their
 * turn, the slots left of FLOOD_MAX_OPEN are filled from every allowed market's 1-minute chart, strongest
 * first, with flood's tighter stop and take profit. Runs every minute, so a closed trade's slot is
 * refilled at the next scan. Each pick still goes through postOnce (not the same setup twice, the gate,
 * a waiting entry only once price is close) and the account's own checks. Never throws.
 */
export async function maybeFloodFill(admin: Admin, deps: ScanDeps): Promise<string> {
  try {
    const mt5 = await import("./mt5-autotrade.server");
    if (!(await mt5.floodOn(admin))) return "off";
    const { FLOOD_MAX_OPEN } = await import("./copy-feed");
    const rules = await import("./flood-rules");
    const slots = rules.floodSlots(await mt5.openCount(admin, ["open"]), FLOOD_MAX_OPEN);
    if (!slots) return "full";
    const cfg = await import("./engine-config.server")
      .then((m) => m.engineConfig())
      .catch(() => DEFAULT_ENGINE_CONFIG);
    const { groupAllows } = await import("./engine-config");
    const { SIGNAL_MARKETS } = await import("./signal-markets");
    const markets = SIGNAL_MARKETS.filter((m) => groupAllows(cfg.group, m));
    // More chances (the Boss, 2026-12-09: "dont reduce the frequency, scan all pairs so theres more chance of
    // active trades"): every signal market plus the Vantage markets the PC has proven in this session.
    const proven = await (async () => {
      const { provenNow } = await import("./market-record");
      const { loadRecords } = await import("./market-record.server");
      return provenNow(await loadRecords(), new Set<string>(markets), Date.now(), 8);
    })().catch(() => [] as string[]);
    const scanList = [...markets, ...(proven as SignalMarket[])];
    const built = await Promise.all(
      // Bitcoin from the 5-minute chart, never the 1-minute (the Boss, 2026-12-02).
      scanList.map((m) =>
        deps
          // "flood": room to the next level is measured against flood's smaller stop (the Boss, 2026-12-07).
          .build(`${m} signal ${m.startsWith("BTC") ? "5m" : rules.FLOOD_FRAME} flood`)
          .catch(() => null),
      ),
    );
    type FloodPlan = Omit<NonNullable<Built["plan"]>, "market"> & {
      market: SignalMarket;
      stop: number;
      targets: number[];
      decimals?: number;
      quality?: string;
    };
    // The range on each core market's 1-minute chart (the Boss, 2026-12-07): sizes the ranging flood trades'
    // take profit and stop, and lays flood's grid of limits at the range's top and bottom (rangeGrid).
    const { brokerCandles } = await import("./broker-candles.server");
    const spreads = await mt5.currentSpreads(admin).catch(() => ({}) as Record<string, number>);
    const boxes = new Map<SignalMarket, import("./flood-rules").RangeBox & { last: number }>();
    for (const m of markets.filter((x) => rules.GRID_MARKETS.includes(x))) {
      const cs = (await brokerCandles(mt5.brokerSymbol(m), "1m", rules.RANGE_CANDLES + 2)).filter(
        (c) => c.t + 60_000 <= Date.now(),
      );
      const box = rules.rangeBox(cs);
      if (box) boxes.set(m, { ...box, last: cs[cs.length - 1].c });
    }
    // Flood quality (the Boss, 2026-12-09, flood-rules.ts): gold in London hours only, no wide spreads, the
    // 15-minute trend's way when it's clean, and no market-session that keeps losing for flood.
    const { cached } = await import("./server-cache");
    const { sessionOf } = await import("./market-record");
    // The same columns as placeAutoTrade's read: they share this cache key (the strategy bench needs strategy).
    const floodRows = await cached("flood-record", 5 * 60_000, async () => {
      const read = (cols: string) =>
        admin
          .from("mt5_trades")
          .select(cols)
          .eq("flood", true)
          .eq("status", "closed")
          .gte("closed_at", new Date(Date.now() - rules.FLOOD_REC_DAYS * 86_400_000).toISOString())
          .limit(2000);
      let { data, error } = await read(rules.FLOOD_RECORD_COLS);
      if (error) ({ data, error } = await read(rules.FLOOD_RECORD_COLS_NO_FIB));
      if (error) ({ data } = await read(rules.FLOOD_RECORD_COLS_OLD));
      return (data ?? []) as unknown as import("./flood-rules").FloodResult[];
    }).catch(() => [] as import("./flood-rules").FloodResult[]);
    const htf = (m: string) =>
      cached(`flood-htf:${m}`, 5 * 60_000, async () => {
        const r = await deps.build(`${m} signal 15m`).catch(() => null);
        const sm = r?.summary;
        return sm ? { direction: sm.direction, quality: sm.quality as string } : null;
      }).catch(() => null);
    const marketOk = (m: string, dir: string) =>
      !rules.bossBenched(m) &&
      rules.floodHoursOk(m) &&
      rules.floodSpreadOk(m, spreads[m]) &&
      // A losing market or session sits on the bench with a test trade every few hours (keep learning, 2026-12-10).
      (!(
        rules.floodSessionOff(floodRows, m, sessionOf) ||
        rules.sideBenched(floodRows, m, dir) ||
        rules.hourBenched(floodRows, m)
      ) ||
        rules.probationDue(
          Math.max(
            0,
            ...floodRows
              .filter((r) => r.market === m && r.opened_at)
              .map((r) => Date.parse(r.opened_at as string)),
          ) || null,
        ));
    let placed = 0;
    for (const s of rules.floodPicks(built as (Built & { plan?: FloodPlan })[])) {
      if (placed >= slots) break;
      const p = s.plan as FloodPlan;
      if (!marketOk(p.market, p.direction) || !rules.trendAllows(p.direction, await htf(p.market)))
        continue;
      const dp = p.decimals ?? s.summary?.decimals ?? 2;
      // Bitcoin: tighter entry and take profit (the Boss, 2026-12-07), from the price the signal was built at.
      const tight = rules.floodLevels(p, dp, s.summary?.price);
      const flood: Built = {
        ...s,
        reply: rules.floodCard(s.reply, tight, dp),
        // range: the chart isn't a clean trend, so the trade uses the tight $2-per-0.01-lot levels (mt5-autotrade).
        plan: {
          ...tight,
          feeds: {
            ...p.feeds,
            flood: true,
            ...(p.quality && p.quality !== "Clean" ? { range: true } : {}),
            ...(boxes.get(p.market) ? { rangeHeight: boxes.get(p.market)!.height } : {}),
          },
        },
      };
      // Flood fill is HFT's own: silent in the group while HFT is on.
      if (await postOnce(admin, deps, flood, (x) => channelCard(x.reply), false, true)) placed++;
    }
    // The grid: limits at the top (sells) and bottom (buys) of each ranging market, straight to the account.
    let grid = 0;
    for (const [m, box] of boxes) {
      if (!marketOk(m, "BUY") && !marketOk(m, "SELL")) continue;
      const trend = await htf(m);
      const spread = Number(spreads[m]);
      const s = built[markets.indexOf(m)];
      const dp = s?.summary?.decimals ?? 2;
      const price = Number(s?.summary?.price ?? box.last);
      if (!(spread > 0) || !Number.isFinite(price)) continue;
      for (const o of rules
        .rangeGrid(box, price, spread, dp)
        .filter((g) => rules.trendAllows(g.direction, trend) && marketOk(m, g.direction))) {
        const r = await mt5
          .placeAutoTrade(admin, {
            market: m,
            label: s?.summary?.label ?? m,
            feeds: { flood: true, grid: true, gridGap: 0.08 * box.height } as never,
            style: "scalp",
            timeframe: "1m",
            direction: o.direction,
            entry: o.entry,
            entryType: "limit",
            stop: o.stop,
            targets: [o.tp, o.tp, o.tp],
            confidencePct: rules.GRID_CONFIDENCE,
            quality: "Choppy",
            decimals: dp,
            pip: null,
            expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
          })
          .catch(() => "failed");
        if (r === "pending order placed" || r === "opened") grid++;
      }
    }
    if (grid) placed += grid;
    return placed ? `filled ${placed}${grid ? ` (grid ${grid})` : ""}` : "nothing ready";
  } catch (e) {
    console.warn("[signals] flood fill failed", e instanceof Error ? e.message : "error");
    return "failed";
  }
}

/** After the desk turns an alert down, that side of that market isn't re-asked for this long. */
export const DESK_VETO_MS = 10 * 60_000;
const vetoKey = (market: string) => `signals.deskVeto.${market}`;

/**
 * The AI desk's check on the chart engine's 70%+ alerts (PostDeps.confirm).
 * The whole desk reads the market (deskRead, the same as a member's request)
 * and the alert goes out when it backs the engine's side (deskBacks), with
 * the chief's take profit. Turned down, that side waits DESK_VETO_MS before
 * the desk is asked again. When no AI can answer at all, the engine's own
 * alert stands, so signals don't vanish on an AI outage. Past `askUntil`
 * nothing is asked (the run would overrun its time) and the alert waits for
 * the next run, without a veto.
 */
export function deskConfirmer(
  admin: Admin,
  read: (ask: string) => Promise<DeskRead>,
  opts: {
    now: () => number;
    askUntil: number;
    /** Called with each alert the desk turns down (kept as a shadow trade). */
    onVeto?: (signal: Built) => Promise<void>;
    /**
     * True when the desk's "no" has been learned off for this market (its
     * turned-down alerts kept winning): the alert goes out without asking.
     */
    skipDesk?: (market: string) => Promise<boolean>;
  },
): (signal: Built) => Promise<Built | null> {
  return async (signal) => {
    const plan = signal.plan;
    if (!plan) return null;
    const now = opts.now();
    // The desk's "no" learned off here: no need to ask (saves the AI too).
    if (await opts.skipDesk?.(plan.market).catch(() => false))
      return withDesk(signal, "relaxed", { relaxed: "desk_no" });
    if (now > opts.askUntil) return null;
    try {
      const { data } = await admin
        .from("site_content")
        .select("value")
        .eq("key", vetoKey(plan.market))
        .maybeSingle();
      const veto = JSON.parse((data as { value?: string } | null)?.value ?? "null") as {
        direction?: string;
        until?: number;
      } | null;
      if (veto?.direction === plan.direction && Number(veto.until) > now) return null;
    } catch {
      /* no veto kept */
    }
    const pair: SignalPair = plan.market.startsWith("XAU") ? "XAU" : "BTC";
    // The same chart the alert came from (1-, 5-, 15-minute or hourly).
    const frame = frameOf(signal.summary?.timeframe);
    const out = await read(signalRequest(pair, frame)).catch(() => null);
    if (!out?.desk) return withDesk(signal, "no_ai");
    const { deskBacks } = await import("./signal-desk.server");
    if (deskBacks(out.desk, plan.direction) && out.signal.plan?.direction === plan.direction)
      return withDesk(out.signal, "backed");
    await opts.onVeto?.(signal).catch(() => undefined);
    const at = new Date(now).toISOString();
    await admin.from("site_content").upsert(
      {
        key: vetoKey(plan.market),
        value: JSON.stringify({ direction: plan.direction, until: now + DESK_VETO_MS }),
        updated_at: at,
      },
      { onConflict: "key" },
    );
    return null;
  };
}

/** How often the AI desk scouts gold and bitcoin for the signals chat. */
export const DESK_SCOUT_EVERY_MS = 10 * 60_000;
const DESK_SCOUT_LAST = "signals.deskScout.lastAt";
const DESK_SCOUT_SLOT = "signals.deskScout.lastSlot";

/**
 * The times gold and bitcoin usually move, each checked a few minutes after
 * (once the first candles are in), weekdays in that market's own time zone,
 * so daylight saving is handled. High-impact USD news is added on top.
 */
export const KEY_TIMES = [
  { id: "tokyo", label: "Tokyo open", tz: "Asia/Tokyo", h: 9, m: 0 },
  { id: "london", label: "London open", tz: "Europe/London", h: 8, m: 0 },
  { id: "usdata", label: "US data time", tz: "America/New_York", h: 8, m: 30 },
  { id: "nyopen", label: "New York open", tz: "America/New_York", h: 9, m: 30 },
  { id: "goldfix", label: "London gold fix", tz: "Europe/London", h: 15, m: 0 },
  { id: "londonclose", label: "London close", tz: "Europe/London", h: 16, m: 30 },
] as const;
/** A key time is checked from 3 to 10 minutes after it. */
const KEY_FROM_MS = 3 * 60_000;
const KEY_UNTIL_MS = 10 * 60_000;

/** How far ahead of UTC a time zone is at `ms`. */
function zoneOffset(ms: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return (
    Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - (ms - (ms % 1000))
  );
}

/** Today's h:m in a time zone (today there), and whether it's a weekday there. */
export function zonedToday(now: number, tz: string, h: number, m: number) {
  const off = zoneOffset(now, tz);
  const local = new Date(now + off);
  const guess =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), h, m) - off;
  const at = guess - (zoneOffset(guess, tz) - off);
  const day = local.getUTCDay();
  return { at, weekday: day >= 1 && day <= 5, ymd: local.toISOString().slice(0, 10) };
}

/** The key time (or high-impact USD news) due a check right now, if any. */
export function keySlotDue(
  now: number,
  news: CalendarEvent[],
  lastSlot: string | null,
): { id: string; label: string } | null {
  const slots: { id: string; label: string; at: number }[] = [];
  for (const k of KEY_TIMES) {
    const z = zonedToday(now, k.tz, k.h, k.m);
    if (z.weekday) slots.push({ id: `${k.id}:${z.ymd}`, label: k.label, at: z.at });
  }
  for (const e of news)
    if (e.impact === "High" && e.currency === "USD")
      slots.push({ id: `news:${e.at}`, label: `After ${e.title}`, at: e.at });
  const due = slots.find(
    (s) => now >= s.at + KEY_FROM_MS && now < s.at + KEY_UNTIL_MS && s.id !== lastSlot,
  );
  return due ? { id: due.id, label: due.label } : null;
}

/** Whether the 10-minute desk scout is due (pure, so it can be tested). */
export function deskScoutDue(lastAt: string | null, now: number): boolean {
  const last = lastAt ? Date.parse(lastAt) : NaN;
  // A little early is fine: the minute cron never lands on the same second.
  return !Number.isFinite(last) || now - last >= DESK_SCOUT_EVERY_MS - 30_000;
}

/** The scout's heading (members never hear about the desk). */
export function deskCard(reply: string): string {
  return compactCard(reply);
}

type DeskRead = {
  signal: Built;
  desk: import("./signal-desk.server").DeskDecision | null;
};

export type DeskScoutDeps = PostDeps & {
  /** This week's economic calendar, for the news-time checks. */
  news?: () => Promise<CalendarEvent[]>;
  /** The member-request signal (deskRead), with the desk's own call. */
  read: (ask: string) => Promise<DeskRead>;
};

/**
 * Every 10 minutes, gold and bitcoin go through the same AI desk as a member's
 * request. A market is posted only when every AI on the desk agrees and the
 * engine has a real signal that way, whatever its confidence; separate from
 * the 70%+ scanner. Market-bias calls are never posted. Says what happened.
 */
export async function maybeDeskScout(admin: Admin, deps: DeskScoutDeps): Promise<string> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", DESK_SCOUT_LAST)
      .maybeSingle();
    const now = deps.now();
    const regular = deskScoutDue((data as { value?: string } | null)?.value ?? null, now);
    // The extra layer: a check a few minutes after the times the market moves.
    const { data: slotRow } = await admin
      .from("site_content")
      .select("value")
      .eq("key", DESK_SCOUT_SLOT)
      .maybeSingle();
    const news = deps.news ? await deps.news().catch(() => []) : [];
    const slot = keySlotDue(now, news, (slotRow as { value?: string } | null)?.value ?? null);
    if (!regular && !slot) return "not due";
    // Claim it first, so two runs at once can't both scout. A key-time check
    // counts as the regular one too, so they don't land minutes apart.
    const at = new Date(now).toISOString();
    await admin
      .from("site_content")
      .upsert({ key: DESK_SCOUT_LAST, value: at, updated_at: at }, { onConflict: "key" });
    if (slot)
      await admin
        .from("site_content")
        .upsert({ key: DESK_SCOUT_SLOT, value: slot.id, updated_at: at }, { onConflict: "key" });
    const { deskAgrees } = await import("./signal-desk.server");
    const results = await Promise.all(
      BROADCAST_MARKETS.map(async (pair) => {
        let read: DeskRead;
        try {
          read = await deps.read(signalRequest(pair, "5m"));
        } catch (e) {
          console.warn(`[signals] desk scout of ${pair} failed`, e);
          return `${pair}: failed`;
        }
        const plan = read.signal.plan;
        if (!read.desk) return `${pair}: ${read.signal.plan ? "desk didn't decide" : "no setup"}`;
        if (!deskAgrees(read.desk)) return `${pair}: desk split`;
        if (!plan || plan.direction !== read.desk.direction) return `${pair}: no signal that way`;
        const posted = await postOnce(admin, deps, withDesk(read.signal, "unanimous"), (s) =>
          deskCard(s.reply),
        );
        return posted ? `${pair}: posted ${plan.direction}` : `${pair}: already posted`;
      }),
    );
    return `${slot ? `${slot.label}: ` : ""}${results.join(", ")}`;
  } catch (e) {
    console.warn("[signals] desk scout failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/** Posts to the signals channel with the signals bot. Null when not set up or it failed. */
export async function postToSignalsChannel(text: string): Promise<number | null> {
  const token = process.env.SIGNALS_BOT_TOKEN;
  const chatId = normaliseChannelId(process.env.SIGNALS_CHANNEL_ID);
  if (!token || !chatId) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    } | null;
    if (!json?.ok) {
      // Never log the URL: it carries the token.
      console.error(`[signals] channel post failed: ${json?.description ?? res.status}`);
      return null;
    }
    return json.result?.message_id ?? null;
  } catch (e) {
    console.error("[signals] channel post failed", (e as Error).message);
    return null;
  }
}

export const signalsChannelReady = () =>
  !!process.env.SIGNALS_BOT_TOKEN && !!process.env.SIGNALS_CHANNEL_ID;

/** Accepts "4356305046", "-1004356305046" or "@name"; bare digits become a channel id. */
export function normaliseChannelId(raw: string | undefined): string | undefined {
  const v = raw?.trim();
  if (!v) return undefined;
  if (/^\d+$/.test(v)) return `-100${v}`;
  return v;
}

/* ── Random signals: a strategy picked at random, the request style ───── */

export type RandomDeps = PostDeps & {
  /** The member-request signal (buildTradeSignal), for the chart engine and each setup. */
  build: (ask: string) => Promise<Built>;
  /** The AI desk's read of the chart (deskRead, budgeted), for the "desk" strategy. */
  read: (ask: string) => Promise<DeskRead>;
  rand?: () => number;
};

/**
 * When a random signal is due (every 30 to 90 minutes, at random), picks a
 * strategy (pickStrategy: leaning towards what's been winning, still trying
 * the rest), a market and a chart, and posts that strategy's signal if it has
 * one right now at RANDOM_MIN_CONFIDENCE or more; otherwise it tries again
 * next minute with a fresh pick. Posted like any alert (postOnce: no
 * repeats, the demo account, followed and counted), its card tagged with the
 * strategy, feeds.strategy kept so the picker learns. Says what happened.
 */
export async function maybeRandomSignal(admin: Admin, deps: RandomDeps): Promise<string> {
  try {
    const rnd = await import("./signal-random.server");
    const rand = deps.rand ?? Math.random;
    const now = deps.now();
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", rnd.RANDOM_NEXT_KEY)
      .maybeSingle();
    const due = Date.parse((data as { value?: string } | null)?.value ?? "");
    if (Number.isFinite(due) && now < due) return "not due";
    // The strategy and the chart, each leaning towards what's been making money.
    const stats = await rnd.signalStats(admin, now);
    const strategy = rnd.pickStrategy(stats.strategies, rand);
    const pair = BROADCAST_MARKETS[Math.floor(rand() * BROADCAST_MARKETS.length)];
    const frame: SignalTimeframe = rnd.pickFrame(stats.frames, rand);
    const ask = rnd.strategyAsk(signalRequest(pair, frame), strategy);
    let signal: Built;
    if (strategy === "desk") {
      const read = await deps.read(ask);
      const { deskBacks } = await import("./signal-desk.server");
      const plan = read.signal.plan;
      if (!read.desk || !plan || !deskBacks(read.desk, plan.direction))
        return `${strategy} ${pair} ${frame}: nothing now`;
      signal = withDesk(read.signal, "backed");
    } else {
      signal = await deps.build(ask);
      // The chart engine on its own: not a setup standing in for it.
      if (strategy === "engine" && signal.plan?.feeds?.setup)
        return `engine ${pair} ${frame}: nothing now`;
    }
    const plan = signal.plan;
    if (!plan || plan.confidencePct < rnd.RANDOM_MIN_CONFIDENCE)
      return `${strategy} ${pair} ${frame}: nothing now`;
    // A quick one against the 1-hour trend isn't posted (free: a chart read, no AI).
    if (frame !== "1h") {
      const h = await deps.build(signalRequest(pair, "1h")).catch(() => null);
      // The hour's lean even when it's a wait (summary), else its trade.
      const hour = h?.summary ?? h?.plan;
      if (rnd.againstTheHour(frame, plan.direction, hour))
        return `${strategy} ${pair} ${frame}: against the 1h trend`;
    }
    signal = { ...signal, plan: { ...plan, feeds: { ...(plan.feeds ?? {}), strategy } } };
    const posted = await postOnce(admin, deps, signal, (s) =>
      rnd.tagStrategy(compactCard(s.reply), strategy),
    );
    if (!posted) return `${strategy} ${pair} ${frame}: not posted`;
    // Posted: the next one somewhere in RANDOM_EVERY_MIN (2 to 6 minutes; 1
    // to 3 in high-frequency mode).
    const hft = await import("./copy-mirror.server").then((m) => m.hftOn()).catch(() => false);
    const [lo, hi] = hft ? rnd.RANDOM_EVERY_MIN_HFT : rnd.RANDOM_EVERY_MIN;
    const next = new Date(now + (lo + rand() * (hi - lo)) * 60_000).toISOString();
    await admin
      .from("site_content")
      .upsert(
        { key: rnd.RANDOM_NEXT_KEY, value: next, updated_at: new Date(now).toISOString() },
        { onConflict: "key" },
      );
    return `posted ${strategy} ${pair} ${frame}`;
  } catch (e) {
    console.warn("[signals] random signal failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── Hedges (the Boss's "hedges" strategy switch, off by default) ─────────── */

/** A hedge's own confidence floor: counter-trend reversals score lower by design. */
export const HEDGE_MIN_CONFIDENCE = 55;
/** How often each market is checked for a hedge (a chart read each time). */
export const HEDGE_EVERY_MS = 60_000;
const hedgeTryKey = (market: string) => `signals.hedge.lastTry.${market}`;

/**
 * Which side a hedge would take for a market, from its running trades: the
 * other side of the trend trades, when they all lean one way and no hedge is
 * running there already (one hedge per market at a time). Null otherwise. Pure.
 */
export function hedgeSideFor(
  running: { direction: "BUY" | "SELL"; hedge?: boolean }[],
  /** Hedges allowed at once (more in high-frequency mode), never more than the trend trades. */
  maxHedges = 1,
  /**
   * High-frequency mode: up to two hedges per trend trade (still within
   * maxHedges), and when trades run both ways it hedges the side with more
   * trades (a tie: none).
   */
  hft = false,
): "BUY" | "SELL" | null {
  const trend = running.filter((r) => !r.hedge);
  const hedges = running.length - trend.length;
  const perTrade = hft ? 2 : 1;
  if (hedges >= Math.min(maxHedges, Math.max(1, trend.length * perTrade))) return null;
  const buys = trend.filter((r) => r.direction === "BUY").length;
  const sells = trend.length - buys;
  if (!trend.length) return null;
  if (buys && sells) {
    if (!hft || buys === sells) return null;
    return buys > sells ? "SELL" : "BUY";
  }
  return buys ? "SELL" : "BUY";
}

/**
 * The Boss's open MetaTrader trades on one market as hedgeSideFor's rows (the Boss, 2026-12-03: "if there is
 * open trade in any pair, look for hedge trades in opposite direction"): the side with more trades is the
 * trend, the other side's trades count as its hedges; level, they're all hedged (all marked hedges). Pure.
 */
export function mt5HedgeRows(
  open: { market: string; direction: "BUY" | "SELL" }[],
  market: string,
): { direction: "BUY" | "SELL"; hedge: boolean }[] {
  const mine = open.filter((t) => t.market === market);
  const buys = mine.filter((t) => t.direction === "BUY").length;
  const sells = mine.length - buys;
  const trend = buys > sells ? "BUY" : sells > buys ? "SELL" : null;
  return mine.map((t) => ({ direction: t.direction, hedge: t.direction !== trend }));
}

/** The hedge's line on its card. Pure. */
export function tagHedge(card: string): string {
  return `${card}\n🛡 Hedge: against the running trade, one 1R target, stop to my entry at 0.5R`;
}

/**
 * The hedge step, once a scan run (the Boss, 2026-11-12: "more hedging, buys
 * and sells against each other"). Only with the "hedges" strategy switch on.
 * For each market whose running trend trades all lean one way, at most once
 * a minute, it asks the chart for a counter-trend reversal on the other side
 * (buildTradeSignal "hedge:<side>", hedgePlan) and posts it through postOnce,
 * so it faces the same cap, repeat checks and gate (at HEDGE_MIN_CONFIDENCE)
 * and is followed, copied and counted like any alert. Never throws.
 */
export async function maybeHedgeSignal(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    const { engineConfig } = await import("./engine-config.server");
    const cfg = await engineConfig().catch(() => null);
    const hft = await import("./copy-mirror.server").then((m) => m.hftOn()).catch(() => false);
    const { hedgesPerMarket, hedgingOn, stepEveryMs } = await import("./engine-config");
    if (!hedgingOn(cfg?.strategies?.hedges, hft)) return "off";
    const now = deps.now();
    const { chatPurgedAt } = await import("./signal-chat.server");
    const purgedAt = await chatPurgedAt().catch(() => null);
    const purgedMs = purgedAt == null ? 0 : new Date(purgedAt).getTime() || 0;
    const since = Math.max(purgedMs, now - 12 * 3600_000);
    const { data } = await admin
      .from("trade_signals")
      .select("market, direction, feeds")
      .eq("sender_worker", "trade")
      .in("status", ["open", "tp1", "tp2"])
      .gte("created_at", new Date(since).toISOString())
      .limit(100);
    const rows = (
      (data ?? []) as {
        market: string;
        direction: "BUY" | "SELL";
        feeds: { hedge?: boolean; bias?: boolean; reversal?: boolean } | null;
      }[]
    )
      // Quick reversals aren't hedged (they're short 1R trades already).
      .filter((r) => !r.feeds?.bias && !r.feeds?.reversal);
    // The Boss's open MetaTrader trades, every pair (silent HFT trades included, which have no signal
    // here): a market with an open trade looks for a hedge the other way (the Boss, 2026-12-03).
    const { data: mt5Rows } = await admin
      .from("mt5_trades")
      .select("market, direction")
      .eq("status", "open")
      .limit(100);
    const mt5Open = (mt5Rows ?? []) as { market: string; direction: "BUY" | "SELL" }[];
    const { SIGNAL_MARKETS } = await import("./signal-markets");
    const markets = [
      ...new Set([
        ...BROADCAST_MARKETS.map((p) => (p === "XAU" ? "XAUUSD" : "BTCUSD")),
        ...mt5Open.map((t) => t.market),
      ]),
    ].filter((m) => (SIGNAL_MARKETS as readonly string[]).includes(m));
    const out: string[] = [];
    for (const market of markets) {
      const onAccount = mt5Open.some((t) => t.market === market);
      const side = hedgeSideFor(
        onAccount
          ? mt5HedgeRows(mt5Open, market)
          : rows
              .filter((r) => r.market === market)
              .map((r) => ({ direction: r.direction, hedge: !!r.feeds?.hedge })),
        hedgesPerMarket(hft),
        hft,
      );
      if (!side) continue;
      // At most one chart read a minute per market.
      const { data: last } = await admin
        .from("site_content")
        .select("value")
        .eq("key", hedgeTryKey(market))
        .maybeSingle();
      const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(lastAt) && now - lastAt < stepEveryMs(hft)) continue;
      await admin.from("site_content").upsert(
        {
          key: hedgeTryKey(market),
          value: new Date(now).toISOString(),
          updated_at: new Date(now).toISOString(),
        },
        { onConflict: "key" },
      );
      const signal = await deps.build(`${market} signal 5m hedge:${side}`);
      const plan = signal.plan;
      if (!plan?.feeds?.hedge || plan.direction !== side) {
        out.push(`${market} ${side}: no hedge setup`);
        continue;
      }
      if (plan.confidencePct < HEDGE_MIN_CONFIDENCE) {
        out.push(`${market} ${side}: only ${plan.confidencePct}%`);
        continue;
      }
      const posted = await postOnce(admin, deps, signal, (s) => tagHedge(compactCard(s.reply)));
      out.push(`${market} ${side}: ${posted ? "posted" : "not posted"}`);
    }
    return out.length ? out.join("; ") : "no running trend trade to hedge";
  } catch (e) {
    console.warn("[signals] hedge step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── Range hedging (the Boss's "rangeHedge" strategy switch, off by default) ── */

const rangeTryKey = (market: string) => `signals.rangeHedge.lastTry.${market}`;

/**
 * The edges a range hedge may still take for a market: each side that has no
 * range hedge running there already (at most one buy and one sell at a time,
 * fighting each other). Pure.
 */
export function rangeSidesFree(
  running: { direction: "BUY" | "SELL"; rangeHedge?: boolean }[],
  /** Range hedges allowed per side (two in high-frequency mode). */
  perSide = 1,
): ("BUY" | "SELL")[] {
  const count = (s: "BUY" | "SELL") =>
    running.filter((r) => r.rangeHedge && r.direction === s).length;
  return (["BUY", "SELL"] as const).filter((s) => count(s) < perSide);
}

/** The range hedge's line on its card. Pure. */
export function tagRangeHedge(card: string): string {
  return `${card}\n🔁 Range hedge: fading the edge of a ranging market, one target at the middle, stop to my entry halfway there`;
}

/**
 * The range-hedge step, once a scan run (the Boss, 2026-11-12: "when a market
 * is just ranging, buys and sells that fight each other instead of chasing
 * take-profit"). Only with the "rangeHedge" switch on. For each market, at
 * most once a minute, it asks the chart for the range fade on each edge that
 * has no range hedge running (buildTradeSignal "range:<side>", rangeHedgePlan)
 * and posts what shows through postOnce (cap, repeats, the gate at the hedge
 * floor, the demo account, follow, copy), so a buy at the bottom and a sell at
 * the top can run together. Never throws.
 */
export async function maybeRangeHedge(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    const { engineConfig } = await import("./engine-config.server");
    const cfg = await engineConfig().catch(() => null);
    const hft = await import("./copy-mirror.server").then((m) => m.hftOn()).catch(() => false);
    const { rangeHedgesPerSide, hedgingOn, stepEveryMs } = await import("./engine-config");
    if (!hedgingOn(cfg?.strategies?.rangeHedge, hft)) return "off";
    const now = deps.now();
    const { chatPurgedAt } = await import("./signal-chat.server");
    const purgedAt = await chatPurgedAt().catch(() => null);
    const purgedMs = purgedAt == null ? 0 : new Date(purgedAt).getTime() || 0;
    const since = Math.max(purgedMs, now - 12 * 3600_000);
    const { data } = await admin
      .from("trade_signals")
      .select("market, direction, feeds")
      .eq("sender_worker", "trade")
      .in("status", ["pending", "open", "tp1", "tp2"])
      .gte("created_at", new Date(since).toISOString())
      .limit(100);
    const rows = (data ?? []) as {
      market: string;
      direction: "BUY" | "SELL";
      feeds: { rangeHedge?: boolean } | null;
    }[];
    const out: string[] = [];
    for (const pair of BROADCAST_MARKETS) {
      const market = pair === "XAU" ? "XAUUSD" : "BTCUSD";
      const free = rangeSidesFree(
        rows
          .filter((r) => r.market === market)
          .map((r) => ({ direction: r.direction, rangeHedge: !!r.feeds?.rangeHedge })),
        rangeHedgesPerSide(hft),
      );
      if (!free.length) continue;
      const { data: last } = await admin
        .from("site_content")
        .select("value")
        .eq("key", rangeTryKey(market))
        .maybeSingle();
      const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(lastAt) && now - lastAt < stepEveryMs(hft)) continue;
      const at = new Date(now).toISOString();
      await admin
        .from("site_content")
        .upsert({ key: rangeTryKey(market), value: at, updated_at: at }, { onConflict: "key" });
      for (const side of free) {
        const signal = await deps.build(`${signalRequest(pair, "5m")} range:${side}`);
        const plan = signal.plan;
        if (!plan?.feeds?.rangeHedge || plan.direction !== side) continue;
        if (plan.confidencePct < HEDGE_MIN_CONFIDENCE) {
          out.push(`${market} ${side}: only ${plan.confidencePct}%`);
          continue;
        }
        const posted = await postOnce(admin, deps, signal, (s) =>
          tagRangeHedge(compactCard(s.reply)),
        );
        out.push(`${market} ${side}: ${posted ? "posted" : "not posted"}`);
      }
      if (!out.some((o) => o.startsWith(market))) out.push(`${market}: not ranging at an edge`);
    }
    return out.length ? out.join("; ") : "range hedges running on both edges";
  } catch (e) {
    console.warn("[signals] range hedge step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── Patterns alongside (the Boss's "patternsAlongside" switch, off by default) ── */

const alongsideTryKey = (market: string) => `signals.alongside.lastTry.${market}`;

/** The alongside card's line, naming the pattern. Pure. */
export function tagAlongside(card: string, setup?: unknown): string {
  const name = typeof setup === "string" && setup ? setup : "a proven pattern";
  return `${card}\n➕ Alongside the engine: ${name}, proven on this chart`;
}

/**
 * The patterns-alongside step, once a scan run (the Boss's switch: "run the
 * proven patterns next to the main engine, not only when it says wait"). With
 * "patternsAlongside" on, each market's 5-minute chart is read at most once a
 * minute for a setup the learning loop has proven there (buildTradeSignal
 * "alongside": only a proven setup, never the engine's own trade) and what
 * shows is posted through postOnce with the normal gate, so it runs beside
 * whatever the engine has open. Never throws.
 */
export async function maybeAlongside(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    const { engineConfig } = await import("./engine-config.server");
    const cfg = await engineConfig().catch(() => null);
    if (!cfg?.strategies?.patternsAlongside) return "off";
    const hft = await import("./copy-mirror.server").then((m) => m.hftOn()).catch(() => false);
    const { stepEveryMs } = await import("./engine-config");
    const now = deps.now();
    const out: string[] = [];
    for (const pair of BROADCAST_MARKETS) {
      const market = pair === "XAU" ? "XAUUSD" : "BTCUSD";
      const { data: last } = await admin
        .from("site_content")
        .select("value")
        .eq("key", alongsideTryKey(market))
        .maybeSingle();
      const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(lastAt) && now - lastAt < stepEveryMs(hft)) continue;
      const at = new Date(now).toISOString();
      await admin
        .from("site_content")
        .upsert({ key: alongsideTryKey(market), value: at, updated_at: at }, { onConflict: "key" });
      const signal = await deps.build(`${signalRequest(pair, "5m")} alongside`);
      const plan = signal.plan;
      if (!plan?.feeds?.alongside) {
        out.push(`${market}: no proven pattern`);
        continue;
      }
      const posted = await postOnce(admin, deps, signal, (s) =>
        tagAlongside(compactCard(s.reply), s.plan?.feeds?.setup),
      );
      out.push(`${market} ${plan.direction}: ${posted ? "posted" : "not posted"}`);
    }
    return out.length ? out.join("; ") : "not due";
  } catch (e) {
    console.warn("[signals] alongside step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── At least one signal an hour (any mode) ──────────────────────────────── */

const hourlyTryKey = "signals.hourly.lastTry";
/** Set by the quiet-chat nudge: the next scan posts a signal straight after it. */
export const HOURLY_FORCE_KEY = "signals.hourly.force";
/** The longest the group goes without a signal (the Boss, 2026-12-02: "minimum 1 signal per hour on any mode"). */
export const HOURLY_MAX_GAP_MS = 60 * 60_000;
/** How often the hourly pick is tried once it's due (charts are read each try). */
export const HOURLY_TRY_EVERY_MS = 5 * 60_000;

/** Whether the group is due its hourly signal: nothing posted for an hour (since the last purge). Pure. */
export function hourlyDue(
  lastPostAt: number | null,
  purgedAt: number | null,
  now: number,
): boolean {
  const since = Math.max(lastPostAt ?? 0, purgedAt ?? 0);
  return now - since >= HOURLY_MAX_GAP_MS;
}

/** The strongest real trade among the reads (never a bias call), or null. Pure. */
export function strongestPlan<
  T extends { plan?: { confidencePct: number; feeds?: { bias?: boolean } } },
>(reads: (T | null)[]): T | null {
  let best: T | null = null;
  for (const r of reads) {
    if (!r?.plan || r.plan.feeds?.bias) continue;
    if (!best || r.plan.confidencePct > best.plan!.confidencePct) best = r;
  }
  return best;
}

/**
 * The hourly signal (the Boss, 2026-12-02: HFT on runs every strategy; off, only high-confidence trades; "it
 * should still at least do minimum 1 signal per hour on any mode"). When nothing has gone to the group for an
 * hour, gold's and bitcoin's 5- and 15-minute charts are read and the strongest trade is posted, even under the
 * usual confidence bar, through postOnce without the AI desk or the losing-record gate (the switchboard, the
 * strategy rules and "not the same setup twice" still apply). Tried at most every HOURLY_TRY_EVERY_MS. Never
 * throws.
 */
export async function maybeHourlySignal(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    const now = deps.now();
    const { chatPurgedAt } = await import("./signal-chat.server");
    const purgedAt = await chatPurgedAt().catch(() => null);
    const { data: last } = await admin
      .from(POSTS)
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastAt = Date.parse((last as { created_at?: string } | null)?.created_at ?? "");
    const purgedMs = purgedAt == null ? null : new Date(purgedAt).getTime() || null;
    // The quiet-chat nudge just went out: a signal straight after it (og-idle-nudge.server.ts), once.
    const { data: force } = await admin
      .from("site_content")
      .select("value")
      .eq("key", HOURLY_FORCE_KEY)
      .maybeSingle();
    const forcedAt = Date.parse((force as { value?: string } | null)?.value ?? "");
    const forced =
      Number.isFinite(forcedAt) &&
      now - forcedAt < 30 * 60_000 &&
      !(Number.isFinite(lastAt) && lastAt > forcedAt);
    if (forced) await admin.from("site_content").delete().eq("key", HOURLY_FORCE_KEY);
    if (!forced) {
      if (!hourlyDue(Number.isFinite(lastAt) ? lastAt : null, purgedMs, now)) return "not due";
      const { data: tried } = await admin
        .from("site_content")
        .select("value")
        .eq("key", hourlyTryKey)
        .maybeSingle();
      const triedAt = Date.parse((tried as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(triedAt) && now - triedAt < HOURLY_TRY_EVERY_MS) return "tried recently";
    }
    const at = new Date(now).toISOString();
    await admin
      .from("site_content")
      .upsert({ key: hourlyTryKey, value: at, updated_at: at }, { onConflict: "key" });
    const asks = BROADCAST_MARKETS.flatMap((pair) =>
      (["5m", "15m"] as SignalTimeframe[]).map((frame) => signalRequest(pair, frame)),
    );
    const reads = await Promise.all(asks.map((a) => deps.build(a).catch(() => null)));
    const best = strongestPlan(reads as (Built | null)[]);
    if (!best?.plan) return "no trade on the charts";
    // No AI desk and no losing-record gate: the point is that one goes out.
    const posted = await postOnce(admin, { ...deps, gate: undefined }, best, (s) =>
      tagHourly(channelCard(s.reply)),
    );
    return `${best.plan.market} ${best.plan.direction} ${best.plan.confidencePct}%: ${posted ? "posted" : "not posted"}`;
  } catch (e) {
    console.warn("[signals] hourly step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/** The hourly signal's card line. Pure. */
export function tagHourly(card: string): string {
  return `${card}\n⏰ Hourly pick: the strongest setup on the charts right now`;
}

/* ── Trend follow with a tight stop (on by default) ─────────────────────────── */

const trendTryKey = (market: string) => `signals.trendTight.lastTry.${market}`;

/**
 * Trend follow (the Boss, 2026-12-02: "signals which follow trending with tight sl", on by default, Boss
 * switch "trendTight"). For gold and bitcoin, at most every TREND_TIGHT_EVERY_MS and one at a time per
 * market, it asks the 5-minute chart for the engine's trade and keeps it only when it goes with the bigger
 * trend (higherTrend); the stop moves to half its risk and one target sits at 1.5x (tightenToTrend). Posted
 * through postOnce, so the gate, the repeat checks and the switchboard apply. Never throws.
 */
export async function maybeTrendTight(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    const { engineConfig } = await import("./engine-config.server");
    const cfg = await engineConfig().catch(() => null);
    if (cfg && cfg.strategies?.trendTight === false) return "off";
    const tt = await import("./trend-tight");
    const now = deps.now();
    const { data } = await admin
      .from("trade_signals")
      .select("market, feeds")
      .eq("sender_worker", "trade")
      .in("status", ["pending", "open", "tp1", "tp2"])
      .gte("created_at", new Date(now - 12 * 3600_000).toISOString())
      .limit(200);
    const rows = (data ?? []) as { market: string; feeds: { trendTight?: boolean } | null }[];
    const out: string[] = [];
    for (const pair of BROADCAST_MARKETS) {
      const market = pair === "XAU" ? "XAUUSD" : "BTCUSD";
      if (
        !tt.trendTightRoom(
          rows
            .filter((r) => r.market === market)
            .map((r) => ({ trendTight: !!r.feeds?.trendTight })),
        )
      )
        continue;
      const { data: last } = await admin
        .from("site_content")
        .select("value")
        .eq("key", trendTryKey(market))
        .maybeSingle();
      const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(lastAt) && now - lastAt < tt.TREND_TIGHT_EVERY_MS) continue;
      const at = new Date(now).toISOString();
      await admin
        .from("site_content")
        .upsert({ key: trendTryKey(market), value: at, updated_at: at }, { onConflict: "key" });
      const signal = await deps.build(signalRequest(pair, "5m"));
      if (!signal.plan) {
        out.push(`${market}: no trade`);
        continue;
      }
      const { parseInstrument } = await import("./trade-signal");
      const inst = parseInstrument(market);
      const ctx = await import("./trade-signal-context.server");
      const trend = inst ? await ctx.higherTrend(inst, "5M").catch(() => null) : null;
      const plan = tt.tightenToTrend(signal.plan as never, trend) as typeof signal.plan | null;
      if (!plan) {
        out.push(`${market} ${signal.plan.direction}: not with the ${trend ?? "unknown"} trend`);
        continue;
      }
      const tightened: Built = {
        ...signal,
        plan,
        ...(signal.summary
          ? {
              summary: {
                ...signal.summary,
                stop: (plan as unknown as { stop: number }).stop,
                targets: (plan as unknown as { targets: number[] }).targets,
              },
            }
          : {}),
      };
      const posted = await postOnce(admin, deps, tightened, (b) =>
        tt.trendTightCard(b.plan as never, (b.summary?.timeframe as string) ?? "5m"),
      );
      out.push(`${market} ${plan.direction}: ${posted ? "posted" : "not posted"}`);
    }
    return out.length ? out.join("; ") : "not due";
  } catch (e) {
    console.warn("[signals] trend-follow step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── Reversals (high-frequency mode only) ─────────────────────────────────── */

const reversalTryKey = (market: string) => `signals.reversal.lastTry.${market}`;
/** Quick reversal trades a market may run at once in high-frequency mode. */
export const REVERSALS_PER_MARKET = 2;

/** The reversal card's line. Pure. */
export function tagReversal(card: string, setup?: unknown): string {
  const name = typeof setup === "string" && setup ? setup : "a reversal";
  return `${card}\n🔄 Reversal: ${name}, one 1R target, stop to my entry at 0.5R`;
}

/**
 * Whether a market has room for another reversal (fewer than REVERSALS_PER_MARKET running). Bitcoin
 * has no cap (the Boss, 2026-11-29: "let it pile on positions, no problem with btc"). Pure.
 */
export function reversalRoom(running: { reversal?: boolean }[], market = ""): boolean {
  // Gold too (the Boss, 2026-12-02: "remove limit of 2 for BTC and gold").
  if (market.startsWith("BTC") || market.startsWith("XAU")) return true;
  return running.filter((r) => r.reversal).length < REVERSALS_PER_MARKET;
}

/**
 * The reversal step (the Boss, 2026-11-16: "include reversals … when the HFT
 * toggle is on"). Only in high-frequency mode. For each market with room for
 * another reversal, at most every stepEveryMs (10s), it asks the 5-minute
 * chart for the surest reversal setup showing now on either side
 * (buildTradeSignal "reversal:any": sweep & reclaim, wick rejection, exhaustion,
 * built like a hedge with one 1R target and break-even at 0.5R) and posts it
 * through postOnce: the same room and repeat checks and the gate, at the
 * hedge floor since reversals score lower by design. Never throws.
 */
export async function maybeReversalSignal(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    const mirror = await import("./copy-mirror.server");
    const hft = await mirror.hftOn().catch(() => false);
    // Quick-profit mode (safety stop off): reversals on the 1-minute candle,
    // so a new trade opens as soon as the last one has banked its profit.
    const quick = await mirror.quickProfitOn().catch(() => false);
    if (!hft && !quick) return "off";
    const baseFrame = quick ? "1m" : "5m";
    const { stepEveryMs } = await import("./engine-config");
    const now = deps.now();
    const { chatPurgedAt } = await import("./signal-chat.server");
    const purgedAt = await chatPurgedAt().catch(() => null);
    const purgedMs = purgedAt == null ? 0 : new Date(purgedAt).getTime() || 0;
    const since = Math.max(purgedMs, now - 12 * 3600_000);
    const { data } = await admin
      .from("trade_signals")
      .select("market, feeds")
      .eq("sender_worker", "trade")
      .in("status", ["pending", "open", "tp1", "tp2"])
      .gte("created_at", new Date(since).toISOString())
      .limit(200);
    const rows = (data ?? []) as { market: string; feeds: { reversal?: boolean } | null }[];
    const out: string[] = [];
    for (const pair of BROADCAST_MARKETS) {
      const market = pair === "XAU" ? "XAUUSD" : "BTCUSD";
      // Bitcoin reverses on the 5-minute chart, never the 1-minute (the Boss, 2026-12-02: "do 5min trades for
      // btc ... so it's opened for a bit longer"); its 1-minute reversals kept losing to the spread.
      const frame = market.startsWith("BTC") ? "5m" : baseFrame;
      // Reversals are 1- and 5-minute trades: bitcoin's spread eats them.
      const off = deps.strategyBlocks?.(market, frame);
      if (off) {
        out.push(`${market}: ${off}`);
        continue;
      }
      if (
        !reversalRoom(
          rows.filter((r) => r.market === market).map((r) => ({ reversal: !!r.feeds?.reversal })),
          market,
        )
      )
        continue;
      const { data: last } = await admin
        .from("site_content")
        .select("value")
        .eq("key", reversalTryKey(market))
        .maybeSingle();
      const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(lastAt) && now - lastAt < stepEveryMs(true)) continue;
      const at = new Date(now).toISOString();
      await admin
        .from("site_content")
        .upsert({ key: reversalTryKey(market), value: at, updated_at: at }, { onConflict: "key" });
      const signal = await deps.build(`${signalRequest(pair, frame)} reversal:any`);
      const plan = signal.plan;
      if (!plan?.feeds?.reversal) {
        out.push(`${market}: no reversal`);
        continue;
      }
      if (plan.confidencePct < HEDGE_MIN_CONFIDENCE) {
        out.push(`${market} ${plan.direction}: only ${plan.confidencePct}%`);
        continue;
      }
      // Reversals are HFT's own: silent in the group while HFT is on.
      const posted = await postOnce(
        admin,
        deps,
        signal,
        (s) => tagReversal(compactCard(s.reply), s.plan?.feeds?.setup),
        false,
        true,
      );
      out.push(`${market} ${plan.direction}: ${posted ? "posted" : "not posted"}`);
    }
    return out.length ? out.join("; ") : "not due";
  } catch (e) {
    console.warn("[signals] reversal step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── Long holds (high-frequency mode only) ────────────────────────────────── */

const holdTryKey = (market: string) => `signals.hold.lastTry.${market}`;
/** Long-hold trades a market may run at once (2 since 2026-12-01: "add some longer hold trades to the mix"). */
export const HOLDS_PER_MARKET = 2;
/** The charts a hold is looked for on, the longest first (a longer hold), then the 15-minute. */
export const HOLD_FRAMES = ["1h", "15m"] as const;
/** How often each market's 15-minute chart is asked for a long hold. */
export const HOLD_EVERY_MS = 5 * 60_000;

/** The long hold's card line. Pure. */
export function tagHold(card: string): string {
  return `${card}\n🕰 Long hold: with the bigger trend, open take profit and a trailing stop, up to 12 hours`;
}

/** Whether a market has room for another long hold. Pure. */
export function holdRoom(running: { hold?: boolean }[]): boolean {
  return running.filter((r) => r.hold).length < HOLDS_PER_MARKET;
}

/**
 * The long-hold step (the Boss, 2026-11-16: "longer holding trades … when the
 * HFT toggle is on"). Only in high-frequency mode. For each market with no
 * long hold running, at most every HOLD_EVERY_MS, it asks the 15-minute chart
 * for the engine's trade ("hold:long"): only one going with the bigger timeframe's
 * trend, posted with an open take profit and a trailing stop, running up to
 * 12 hours (HOLD_HOURS). Through postOnce, so the normal gate and repeat
 * checks apply. Never throws.
 */
export async function maybeHoldSignal(
  admin: Admin,
  deps: PostDeps & { build: (ask: string) => Promise<Built> },
): Promise<string> {
  try {
    // Every mode now, not only HFT (the Boss, 2026-12-01: "add some longer hold trades to the mix").
    const now = deps.now();
    const { chatPurgedAt } = await import("./signal-chat.server");
    const purgedAt = await chatPurgedAt().catch(() => null);
    const purgedMs = purgedAt == null ? 0 : new Date(purgedAt).getTime() || 0;
    const since = Math.max(purgedMs, now - 24 * 3600_000);
    const { data } = await admin
      .from("trade_signals")
      .select("market, feeds")
      .eq("sender_worker", "trade")
      .in("status", ["pending", "open", "tp1", "tp2"])
      .gte("created_at", new Date(since).toISOString())
      .limit(200);
    const rows = (data ?? []) as { market: string; feeds: { hold?: boolean } | null }[];
    const out: string[] = [];
    for (const pair of BROADCAST_MARKETS) {
      const market = pair === "XAU" ? "XAUUSD" : "BTCUSD";
      if (
        !holdRoom(rows.filter((r) => r.market === market).map((r) => ({ hold: !!r.feeds?.hold })))
      )
        continue;
      const { data: last } = await admin
        .from("site_content")
        .select("value")
        .eq("key", holdTryKey(market))
        .maybeSingle();
      const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
      if (Number.isFinite(lastAt) && now - lastAt < HOLD_EVERY_MS) continue;
      const at = new Date(now).toISOString();
      await admin
        .from("site_content")
        .upsert({ key: holdTryKey(market), value: at, updated_at: at }, { onConflict: "key" });
      // The hourly chart first (the longer hold), else the 15-minute one.
      let signal: Built | null = null;
      for (const frame of HOLD_FRAMES) {
        const s = await deps.build(`${signalRequest(pair, frame)} hold:long`);
        if (s.plan?.feeds?.hold) {
          signal = s;
          break;
        }
      }
      const plan = signal?.plan;
      if (!signal || !plan?.feeds?.hold) {
        out.push(`${market}: no hold`);
        continue;
      }
      const posted = await postOnce(admin, deps, signal, (s) => tagHold(compactCard(s.reply)));
      out.push(`${market} ${plan.direction}: ${posted ? "posted" : "not posted"}`);
    }
    return out.length ? out.join("; ") : "not due";
  } catch (e) {
    console.warn("[signals] hold step failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}
