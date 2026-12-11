// Follows every Telegram trade signal after it's sent: records it, checks
// the price every minute (cron → /api/public/trade-signal-watch), tells the
// member when the entry fills, a target or the stop is hit, the higher
// timeframe trend turns against it or time runs out, keeps a live price line
// on the signal card, and builds the honest track record shown on new
// signals. Outcome rules live in trade-signal-outcome.ts.
import { BROKER_SYMBOLS, type Instrument } from "./trade-signal";
import type { SignalFeeds, SignalPlan } from "./trade-signal-context.server";
import {
  backtestKey,
  parseSavedBacktest,
  sumBands,
  type BacktestSummary,
  type SavedBacktest,
} from "./trade-signal-backtest";
import { shiftCandles, spotOffset } from "./trade-signal-extras";
import { usdPerLotMove } from "./trade-bias";
import {
  followingTp,
  ACTIVE_STATUSES,
  advanceTimed,
  brokerLevels,
  limitsFrom,
  isActive,
  profitLock,
  GAIN_LOCK,
  targetsReached,
  tpTrailArm,
  trackRecordText,
  tpMove,
  type OutcomeEvent,
  type SignalStatus,
  type TpMove,
  REBIAS_MS,
  biasFlipped,
  rebiasDue,
} from "./trade-signal-outcome";
import { cached } from "./server-cache";

/** Setups whose take profit or stop was already pushed (the same setup goes to several chats). */
const pushedOutcomes = new Map<string, number>();

/** App notifications (push.ts): a signal reached a target or its stop. Never waits, never throws. */
function pushOutcome(
  row: { market: string; label?: string | null; direction: "BUY" | "SELL"; entry: number | string },
  status: string,
) {
  const key = `${row.market}|${row.direction}|${Number(row.entry)}|${status}`;
  const now = Date.now();
  for (const [k, at] of pushedOutcomes) if (now - at > 6 * 3600_000) pushedOutcomes.delete(k);
  if (pushedOutcomes.has(key)) return;
  pushedOutcomes.set(key, now);
  void import("./push")
    .then(async ({ outcomePush }) => {
      const m = outcomePush({
        id: `${row.market}-${row.direction}-${Number(row.entry)}`,
        label: row.label ?? row.market,
        direction: row.direction,
        status,
      });
      if (!m) return;
      const { pushSend } = await import("./push.server");
      await pushSend(m);
    })
    .catch(() => undefined);
}

const TABLE = "trade_signals" as never;
const RECORD_DAYS = 30;
/** How often the higher-timeframe trend is re-read for an open setup. */
const TREND_CHECK_MS = 10 * 60_000;
/** How often the live price line on a card is refreshed. */
const LIVE_EDIT_MS = 2 * 60_000;
/** Follow-up messages tidy themselves away after this. */
const FOLLOW_UP_TTL_MS = 6 * 3600_000;
const MINUTE = 60_000;

type Row = {
  id: string;
  user_id: string;
  sender_worker: string | null;
  chat_id: number | null;
  message_id: number | null;
  market: string;
  label: string;
  feeds: SignalFeeds;
  timeframe: string;
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  tp3: number;
  decimals: number;
  pip: number | null;
  card: string | null;
  status: SignalStatus;
  best_target: number;
  entered_at: string | null;
  last_price: number | null;
  last_candle_at: string | null;
  last_edit_at: string | null;
  last_trend_check_at: string | null;
  expires_at: string;
  created_at: string;
};

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/* ── Recording and track record ───────────────────────────────────────── */

/** Stores a signal just sent to a member so it can be followed. Never throws. */
export async function recordSignal(opts: {
  userId: string;
  senderWorker?: string | null;
  /** null for a signal given outside Telegram (the website or app chat). */
  chatId: number | null;
  messageId: number | null;
  card: string;
  plan: SignalPlan;
}): Promise<void> {
  const { plan } = opts;
  const now = new Date().toISOString();
  const market = plan.entryType === "market";
  try {
    const admin = await db();
    const { error } = await admin.from(TABLE).insert({
      user_id: opts.userId,
      sender_worker: opts.senderWorker ?? null,
      chat_id: opts.chatId,
      message_id: opts.messageId,
      market: plan.market,
      label: plan.label,
      feeds: plan.feeds,
      style: plan.style,
      timeframe: plan.timeframe,
      direction: plan.direction,
      entry: plan.entry,
      // Stop (confirmation) entries are pending orders too; feeds.entry says
      // they fill on a break rather than a pullback.
      entry_type: plan.entryType === "stop" ? "limit" : plan.entryType,
      stop: plan.stop,
      tp1: plan.targets[0],
      tp2: plan.targets[1],
      tp3: plan.targets[2],
      confidence_pct: plan.confidencePct,
      quality: plan.quality,
      decimals: plan.decimals,
      pip: plan.pip,
      // One edit line has to fit under Telegram's 4096-character limit.
      card: opts.card.length <= 3800 ? opts.card : null,
      status: market ? "open" : "pending",
      entered_at: market ? now : null,
      expires_at: plan.expiresAt,
    } as never);
    if (error) console.warn("[signals] record failed", error.message);
  } catch (e) {
    console.warn("[signals] record failed", e);
  }
}

/** The Boss's saved backtest for this market and timeframe, or null. Cached 10 min. */
export async function savedBacktest(
  market: string,
  timeframe: string,
): Promise<SavedBacktest | null> {
  return cached(`signal-backtest:${market}:${timeframe}`, 10 * 60_000, async () => {
    const admin = await db();
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", backtestKey(market, timeframe))
      .maybeSingle();
    return parseSavedBacktest((data as { value?: string } | null)?.value);
  }).catch(() => null);
}

/** The crypto markets and frames the PC engine backtests (trade-signal-backtest.ts backtestTick). */
const BACKTEST_SOURCES: { market: string; frame: string }[] = [
  { market: "BTCUSD", frame: "1H" },
  { market: "BTCUSD", frame: "15M" },
  { market: "ETHUSD", frame: "1H" },
  { market: "ETHUSD", frame: "15M" },
  { market: "SOLUSD", frame: "1H" },
  { market: "SOLUSD", frame: "15M" },
];

/**
 * The backtest confidence bands summed across every saved market and frame,
 * used to size lots when the account has too few live trades in a band to
 * calibrate on its own (the Boss, 2026-12-11). Account-wide, to match the
 * live calibration (confRows). Cached 15 min; empty bands when nothing's saved.
 */
export async function backtestBands(): Promise<BacktestSummary["bands"]> {
  return cached("signal-backtest-bands", 15 * 60_000, async () => {
    const admin = await db();
    const { data } = await admin
      .from("site_content")
      .select("value")
      .in(
        "key",
        BACKTEST_SOURCES.map((s) => backtestKey(s.market, s.frame)),
      );
    const saved = ((data ?? []) as { value?: string }[]).map((r) => parseSavedBacktest(r?.value));
    return sumBands(saved);
  }).catch(() => sumBands([]));
}

/**
 * Save a backtest result so live cards and the confidence line can read it.
 * The PC signal engine produces these on a timer; the website only reads them.
 * Never throws.
 */
export async function saveBacktest(
  market: string,
  frame: string,
  saved: SavedBacktest,
): Promise<void> {
  try {
    const admin = await db();
    await admin.from("site_content").upsert(
      {
        key: backtestKey(market, frame),
        value: JSON.stringify(saved),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );
  } catch {
    /* a failed save just means the card shows no backtest line until next time */
  }
}

/** How past signals on this market and timeframe did (30 days), or null. Cached 10 min. */
export async function trackRecord(market: string, timeframe: string): Promise<string | null> {
  return cached(`signal-record:${market}:${timeframe}`, 10 * 60_000, async () => {
    const admin = await db();
    const since = new Date(Date.now() - RECORD_DAYS * 86_400_000).toISOString();
    const { data, error } = await admin
      .from(TABLE)
      .select("status, best_target, entered_at, feeds")
      .eq("market" as never, market)
      .eq("timeframe" as never, timeframe)
      .gte("created_at" as never, since)
      .limit(5000);
    if (error) throw new Error(error.message);
    // Market-bias calls aren't signals, so they never count.
    const rows = (
      (data ?? []) as unknown as Pick<Row, "status" | "best_target" | "entered_at" | "feeds">[]
    ).filter((r) => !r.feeds?.bias);
    return trackRecordText(
      rows.map((r) => ({ status: r.status, best_target: r.best_target, entered: !!r.entered_at })),
      RECORD_DAYS,
    );
  }).catch(() => null);
}

/* ── Messages ─────────────────────────────────────────────────────────── */

const HIGHER: Record<string, string> = {
  "1M": "1H",
  "5M": "1H",
  "15M": "4H",
  "1H": "Daily",
  "4H": "Weekly",
};

function formatter(row: Row) {
  const fmt = (n: number) => n.toFixed(row.decimals);
  const move = (from: number, to: number) => {
    const signed = (row.direction === "BUY" ? to - from : from - to) / (row.pip ?? 1);
    const size = row.pip
      ? `${Math.abs(signed).toFixed(0)} pips`
      : `${fmt(Math.abs(signed))} points`;
    return `${signed >= 0 ? "+" : "−"}${size}`;
  };
  return { fmt, move };
}

/**
 * The signals chat talks in money: a move as cash on `lots` (the demo's lot,
 * else CARD_LOT), "+$2.53". Pips/points when the market's lot size is unknown.
 */
function cashMove(row: Row, lots: number) {
  const { move } = formatter(row);
  const per = usdPerLotMove(row.market, Number(row.entry));
  return (from: number, to: number) => {
    if (!per) return move(from, to);
    const v = (row.direction === "BUY" ? to - from : from - to) * per * lots;
    return money(v);
  };
}

const money = (v: number) =>
  `${v >= 0 ? "+" : "−"}$${Math.abs(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The signals chat's short update lines. Prices only (the Boss's split): the
 * OG Trade Bot makes the signals and the Copy Trader B0T does the money
 * (lots, results and the balance, in its tally). `lots` and `pnl` are kept
 * for callers but no longer shown.
 */
export function chatLine(
  row: Row,
  e: OutcomeEvent | { kind: "cancelled"; bias: string },
  _lots?: number,
  _pnl?: number,
): string {
  const { fmt } = formatter(row);
  const lock = lockOf(row);
  switch (e.kind) {
    case "filled":
      return `✅ In at ${fmt(row.entry)}`;
    case "tp1":
      if (singleTarget(row)) return `🎯 Take profit hit at ${fmt(row.tp1)}`;
      if (trailOf(row) != null)
        return `🎯 TP1 hit at ${fmt(row.tp1)} · 50% closed · trailing the rest at ${fmt(trailOf(row)!)}`;
      return `🎯 First take profit hit · stop to ${fmt(lock?.stop ?? row.entry)}`;
    case "tp2":
      return `🎯 Second take profit hit at ${fmt(row.tp2)}`;
    case "tp3":
      return `🏁 Final take profit hit at ${fmt(row.tp3)}`;
    case "stopped":
      return `🛑 Stopped out at ${fmt(row.stop)}`;
    case "breakeven":
      if (trailOf(row) != null) return `🏃 Trailing stop hit at ${fmt(e.price)}`;
      return lock ? `🔒 Out at the locked stop ${fmt(lock.stop)}` : `⚖️ Out at breakeven`;
    case "protected":
      return lock ? `🔒 70% there · stop moved to ${fmt(lock.stop)}` : `🔒 Stop moved to my entry`;
    case "trailed":
      return `🏃 Trailing my stop · now ${fmt(e.price)}`;
    case "unfilled":
      return `⏳ Entry not reached · cancelled`;
    case "expired":
      return row.last_price != null
        ? `⏱ Closed on time at ${fmt(row.last_price)}`
        : `⏱ Closed on time`;
    case "cancelled":
      return `⚠️ ${HIGHER[row.timeframe] ?? "Higher"} trend turned ${e.bias} · ${row.status === "pending" ? "cancelled" : "closed"}`;
  }
}

/** The signals chat's live price line: "📍 77372.40 · 14:09" (prices only). */
export function chatLiveLine(row: Row, price: number, now: number, _lots?: number): string {
  const { fmt } = formatter(row);
  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(now));
  return row.status === "pending"
    ? `📍 ${fmt(price)} · waiting for entry · ${when}`
    : `📍 ${fmt(price)} · ${when}`;
}

/**
 * The signals chat's card while a trade is live (the Boss, 2026-12-01: "make
 * the pending order display entry price, tp and sl. Nice n simple clutter
 * free"): side and pair, entry, take profit, stop loss (where the stop is now,
 * once it has trailed), and one line with the price now.
 */
export function simpleChatCard(
  row: Pick<
    Row,
    "direction" | "label" | "timeframe" | "entry" | "stop" | "tp1" | "decimals" | "feeds"
  > & { tp3?: number },
  status: SignalStatus,
  price: number | null,
  now: number,
): string {
  const fmt = (n: number) => Number(n).toFixed(row.decimals);
  const buy = row.direction === "BUY";
  const sl = trailOf(row) ?? Number(row.stop);
  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(now));
  return [
    `${buy ? "🟢 BUY" : "🔴 SELL"} ${row.label}${row.timeframe ? ` · ${row.timeframe.toUpperCase()}` : ""}`,
    `📍 Entry ${fmt(Number(row.entry))}`,
    // Once the take profit follows the trailing stop, the one it's heading for now.
    `🎯 TP ${fmt(Number(row.feeds?.trail?.follow && row.tp3 != null ? row.tp3 : row.tp1))}`,
    `🛑 SL ${fmt(sl)}`,
    ...(price != null && Number.isFinite(price)
      ? [
          "",
          `${status === "pending" ? "⏳ Pending" : "✅ In the trade"} · now ${fmt(price)} · ${when}`,
        ]
      : status === "pending"
        ? ["", "⏳ Pending"]
        : []),
  ].join("\n");
}

/** The signals chat's line when the take profit becomes a trailing stop. */
export function chatTrailArmLine(row: Row, stop: number): string {
  const { fmt } = formatter(row);
  return `🏃 Half way to TP1 · trailing my stop at ${fmt(stop)} · 50% closes at ${fmt(row.tp1)}`;
}

/** Other chats' line when the take profit becomes a trailing stop. */
export function trailArmLine(row: Row, stop: number): string {
  const { fmt, move } = formatter(row);
  return `🏃 It's half way to my take profit, so my stop's trailing behind at ${fmt(stop)} (${move(row.entry, stop)} locked in). I'll close half at ${fmt(row.tp1)} and let the rest run`;
}

/** The signals chat's short take profit move line. */
export function chatTpMoveLine(row: Row, move: TpMove, from: number): string {
  const { fmt } = formatter(row);
  return move.kind === "extend"
    ? `🚀 Take profit moved to ${fmt(move.tp)} (was ${fmt(from)}) · letting it run`
    : `✋ Take profit moved in to ${fmt(move.tp)} (was ${fmt(from)}) · stalled at ${fmt(move.best)}`;
}

/** A signal with one take profit (all three levels on it). */
export const singleTarget = (row: Pick<Row, "tp1" | "tp3">) => Number(row.tp1) === Number(row.tp3);

/** The trailing stop's level now, when the signal trails (TRAIL); undefined before it starts. */
export function trailOf(row: { feeds: { trail?: { risk: number; stop?: number } } | null }) {
  return row.feeds?.trail ? (row.feeds.trail.stop ?? null) : undefined;
}

/** The signal's profit lock levels, when it has the lock. */
export function lockOf(
  row: Pick<Row, "direction" | "entry" | "tp1"> & {
    feeds: { lock?: boolean; tp0?: number; hedge?: boolean; reversal?: boolean } | null;
  },
): { trigger: number; stop: number } | null {
  // A hedge moves its stop to break-even at 0.5R. Its take profit is exactly
  // 1R out, so the half-R trigger is halfway from the entry to it.
  if (row.feeds?.hedge || row.feeds?.reversal) {
    const entry = Number(row.entry);
    const side = row.direction === "BUY" ? 1 : -1;
    const r = Math.abs(Number(row.tp1) - entry);
    if (!(r > 0)) return null;
    return { trigger: entry + side * r * 0.5, stop: entry };
  }
  // Always from the take profit it was sent with, so moving it doesn't move the lock.
  const tp = Number(row.feeds?.tp0 ?? row.tp1);
  return row.feeds?.lock ? profitLock(row.direction, Number(row.entry), tp) : null;
}

/** What members are told when the take profit moves. */
export function tpMoveLine(row: Row, move: TpMove, from: number): string {
  const { fmt } = formatter(row);
  const way = move.tp > from === (row.direction === "BUY") ? "further" : "in";
  const dir = move.tp > from ? "up" : "down";
  return move.kind === "extend"
    ? `🚀 It's still flying, so I'm moving my take profit ${dir} to ${fmt(move.tp)} (was ${fmt(from)}) and letting it run`
    : `✋ It stalled at ${fmt(move.best)} and pulled back, so I'm bringing my take profit ${way} to ${fmt(move.tp)} (was ${fmt(from)}) to bank it on the next push`;
}

export function eventLine(row: Row, e: OutcomeEvent | { kind: "cancelled"; bias: string }): string {
  const { fmt, move } = formatter(row);
  const lock = lockOf(row);
  switch (e.kind) {
    case "filled":
      return `✅ I'm in at ${fmt(row.entry)}. My stop loss is at ${fmt(row.stop)}`;
    case "tp1":
      // One take profit (all three levels the same): one hit and it's done.
      if (singleTarget(row))
        return `🎯 Take profit hit (${move(row.entry, row.tp1)}). Job done, I've banked it`;
      if (trailOf(row) != null)
        return `🎯 TP1 hit (${move(row.entry, row.tp1)}). I've closed half, you greedy bastard. The other half is trailing with my stop at ${fmt(trailOf(row)!)}`;
      return lock
        ? `🎯 Quick Scalp hit (${move(row.entry, row.tp1)}). I've banked some, you greedy bastard. My stop's at ${fmt(lock.stop)}, so the rest is locked in profit`
        : `🎯 Quick Scalp hit (${move(row.entry, row.tp1)}). I've banked some, you greedy bastard. My stop's now at my entry, ${fmt(row.entry)}, so this one can't lose`;
    case "tp2":
      return `🎯 Little Brave hit (${move(row.entry, row.tp2)}). Another bag secured, you jammy bastard. I'm letting the rest run to ${fmt(row.tp3)}`;
    case "tp3":
      return `🏁 Greedy Runner hit (${move(row.entry, row.tp3)}). Job fucking done, I've banked the lot`;
    case "stopped":
      return `🛑 Stopped out (${move(row.entry, row.stop)}). I've taken the fucking loss and I'm not chasing it`;
    case "breakeven":
      if (trailOf(row) != null)
        return `🏃 Trailing stop hit at ${fmt(e.price)}, so I'm out with ${move(row.entry, e.price)}`;
      if (lock)
        return `🔒 It pulled back to my locked stop at ${fmt(lock.stop)}, so I'm out with ${move(row.entry, lock.stop)} banked. Better than a loss`;
      return row.best_target >= 1
        ? `⚖️ It came back to my entry after the Quick Scalp, so I'm out at breakeven. No harm done`
        : `⚖️ It came back to my entry, so I'm out at breakeven. No harm done`;
    case "trailed":
      return `🏃 It's running, so my stop's trailing behind it: now ${fmt(e.price)} (${move(row.entry, e.price)} locked in)`;
    case "protected":
      if (lock)
        return `🔒 It's 70% of the way to my take profit, so my stop's now at ${fmt(lock.stop)}, locking in ${move(row.entry, lock.stop)}. Can't lose from here`;
      return `🔒 It's moving my way, so my stop loss is now at my entry, ${fmt(row.entry)}. Can't lose from here`;
    case "unfilled":
      return `⏳ Price never came to my entry, so I've cancelled it`;
    // Only shown for a learned time stop (a plain expiry posts nothing).
    case "expired":
      return row.last_price != null
        ? `⏱ It's gone nowhere, so I'm closing it at ${fmt(row.last_price)} (${move(row.entry, row.last_price)}). Not wasting more time on it`
        : `⏱ It's gone nowhere, so I'm closing it. Not wasting more time on it`;
    case "cancelled":
      return `⚠️ The ${HIGHER[row.timeframe] ?? "higher"} trend turned ${e.bias}, so ${row.status === "pending" ? "I've cancelled it" : "I'm closing it up"}`;
  }
}

const STATUS_TEXT: Partial<Record<SignalStatus, string>> = {
  pending: "waiting for entry",
  open: "in the trade",
  tp1: "Quick Scalp hit",
  tp2: "Little Brave hit",
};

function liveLine(row: Row, price: number, now: number): string {
  const { fmt, move } = formatter(row);
  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(now));
  const vsEntry = row.status === "pending" ? "" : ` (${move(row.entry, price)})`;
  return `📍 ${fmt(price)}${vsEntry} · ${STATUS_TEXT[row.status] ?? ""} · ${when}`;
}

async function senderCall<T = unknown>(
  row: Row,
  method: string,
  body: Record<string, unknown>,
): Promise<T | null> {
  if (row.sender_worker) {
    const w = await import("./telegram-worker.server");
    if (row.sender_worker === "trade") {
      if (row.chat_id) {
        const group = await w.managedGroup(await db(), row.chat_id);
        if (group && (!group.og_bot_present || !group.active_workers.includes("trade")))
          return null;
      }
      const res = await w.workerApi<T>(method, body);
      return res?.ok ? (res.result ?? null) : null;
    }
    const f = await import("./telegram-fleet.server");
    const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
    if (!key) return null;
    if (row.chat_id && row.chat_id < 0 && !(await f.fleetAllowed(row.sender_worker, row.chat_id)))
      return null;
    const res = await f.fleetApi<T>(row.sender_worker, method, body, key);
    return res.ok ? (res.result ?? null) : null;
  }
  const { telegramCall } = await import("./telegram-api.server");
  return telegramCall<T>(method, body);
}

const ukClock = (now: number) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(now));

/**
 * The card as it stands now: "I'm gonna buy … at" until the trade is in,
 * then "I've bought … at" (stop "is", "Taking profit at"); under it only the
 * latest update (each one replaces the last) and the live line while the
 * trade runs. Market-bias cards ("I'd buy") are left as they are.
 */
export function journalCard(
  card: string,
  log: string[],
  live: string | null,
  entered = false,
): string {
  const now = entered
    ? card
        .replace(
          /^(🟢|🔴) I'm gonna (buy|sell) (.+?) (?:now at|at|if it breaks (?:above|below)) ([\d.,]+)(?: on a pullback)?$/m,
          (_m, dot: string, side: string, market: string, px: string) =>
            `${dot} I've ${side === "buy" ? "bought" : "sold"} ${market} at ${px}`,
        )
        .replace(/^🛑 My stop loss will be /m, "🛑 My stop loss is ")
        .replace(/^🎯 I'll take profit at /m, "🎯 Taking profit at ")
    : card;
  const latest = log.at(-1);
  return [now, ...(latest ? ["", latest] : []), ...(live ? ["", live] : [])]
    .join("\n")
    .slice(0, 4096);
}

/** A card or update line without its money (the copy bot does the money). */
export function withoutMoney(line: string): string {
  return line
    .replace(/ · [−+-]\$[\d,]+(?:\.\d+)?/g, "")
    .replace(/ \([−+-]\$[\d,]+(?:\.\d+)? locked\)/g, "")
    .replace(/ \([−+-]\$[\d,]+(?:\.\d+)?\)/g, "");
}

/**
 * What the signals chat shows of a card and its updates: prices only. Only
 * the message changes; the stored card and log keep everything.
 */
export function chatJournal(card: string, log: string[]): { card: string; log: string[] } {
  return {
    card: card.split("\n").map(withoutMoney).join("\n"),
    log: log.filter((l) => !/^(\d\d:\d\d )?💰/.test(l)).map(withoutMoney),
  };
}

/** Posts an update under the signal's card; the message id, or null. */
async function sendFollowUp(row: Row, text: string): Promise<number | null> {
  if (!row.chat_id) return null;
  const { telegramCall } = await import("./telegram-api.server");
  const sent = await senderCall<{ message_id?: number }>(row, "sendMessage", {
    chat_id: row.chat_id,
    text: `📊 ${row.label} ${row.direction}\n${text}`,
    disable_web_page_preview: true,
    ...(row.message_id
      ? { reply_parameters: { message_id: row.message_id, allow_sending_without_reply: true } }
      : {}),
  });
  if (sent?.message_id) {
    const admin = await db();
    await admin.from("telegram_ephemeral_messages" as never).upsert(
      {
        chat_id: row.chat_id,
        message_id: sent.message_id,
        delete_at: new Date(Date.now() + FOLLOW_UP_TTL_MS).toISOString(),
      } as never,
      { onConflict: "chat_id,message_id" },
    );
    // In the signals chat: remembered by pair, and the results post moves under it.
    const sc = await import("./signal-chat.server");
    if (await sc.isSignalsChat(row.chat_id)) {
      await sc.trackSignalMessage(admin, row.chat_id, sent.message_id, row.market, "update");
      await sc.refreshScore(admin, row.chat_id);
    }
    // Marked as part of this signal, so the member's next signal wipes it too.
    await admin
      .from("telegram_screen_messages" as never)
      .upsert({ chat_id: row.chat_id, message_id: sent.message_id, kind: "signal" } as never, {
        onConflict: "chat_id,message_id",
      });
  }
  return sent?.message_id ?? null;
}

/**
 * A signal's entry wasn't reached: its "not reached" notice is remembered
 * (feeds.notice) and every older not-reached signal in the chat goes, card
 * and notice, so only the latest one is ever showing. Never throws.
 */
async function keepOneUnfilled(row: Row, notice: number | null) {
  if (!row.chat_id) return;
  try {
    const admin = await db();
    if (notice)
      await admin
        .from(TABLE)
        .update({ feeds: { ...row.feeds, notice } } as never)
        .eq("id" as never, row.id);
    const { data } = await admin
      .from(TABLE)
      .select("*")
      .eq("chat_id" as never, row.chat_id)
      .eq("status" as never, "unfilled")
      .neq("id" as never, row.id)
      .gte("created_at" as never, new Date(Date.now() - 48 * 3600_000).toISOString())
      .limit(50);
    for (const old of (data ?? []) as unknown as Row[]) {
      const ids = [old.message_id, Number(old.feeds?.notice) || null].filter(
        (id): id is number => !!id,
      );
      if (ids.length)
        await senderCall(old, "deleteMessages", { chat_id: row.chat_id, message_ids: ids });
      // Gone from the chat: it stops messaging it (still in the track record).
      await admin
        .from(TABLE)
        .update({ chat_id: null } as never)
        .eq("id" as never, old.id);
    }
  } catch (e) {
    console.warn("[signals] tidying older not-reached signals failed", e);
  }
}

const TARGET_NAMES = { tp1: "Quick Scalp", tp2: "Little Brave", tp3: "Greedy Runner" } as const;
const usd = (n: number) =>
  `$${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The win message: plain figures, no working shown. Null when there's nothing to say. */
export function winToastText(
  row: Pick<Row, "market" | "label" | "direction" | "entry" | "tp1" | "tp2" | "tp3" | "feeds">,
  hit: "tp1" | "tp2" | "tp3",
  lotWin: typeof import("./trade-bias").lotWin,
): { text: string; mention: { offset: number; length: number; id: number } } | null {
  const who = row.feeds?.requester;
  if (!who?.id) return null;
  const to = Number(row[hit]);
  const win = lotWin(row.market, row.direction, Number(row.entry), to);
  if (!win) return null;
  const name = (who.name || "you").slice(0, 40);
  const lead = "💰 ";
  const what = row.feeds?.bias ? "market bias call" : `${row.label} signal`;
  const text =
    `${lead}${name}, that ${what} just hit ${singleTarget(row) ? "its take profit" : `the ${TARGET_NAMES[hit]}`}! ` +
    `At 0.5 lot that's ${usd(win.profit)} in the bag. Lucky bastard.`;
  return { text, mention: { offset: lead.length, length: name.length, id: who.id } };
}

async function sendWinToast(row: Row, hit: "tp1" | "tp2" | "tp3") {
  if (!row.chat_id) return;
  const { lotWin } = await import("./trade-bias");
  const toast = winToastText(row, hit, lotWin);
  if (!toast) return;
  const sent = await senderCall<{ message_id?: number }>(row, "sendMessage", {
    chat_id: row.chat_id,
    text: toast.text,
    entities: [
      {
        type: "text_mention",
        offset: toast.mention.offset,
        length: toast.mention.length,
        user: { id: toast.mention.id },
      },
    ],
    ...(row.message_id
      ? { reply_parameters: { message_id: row.message_id, allow_sending_without_reply: true } }
      : {}),
  });
  if (sent?.message_id) {
    const admin = await db();
    await admin.from("telegram_ephemeral_messages" as never).upsert(
      {
        chat_id: row.chat_id,
        message_id: sent.message_id,
        delete_at: new Date(Date.now() + FOLLOW_UP_TTL_MS).toISOString(),
      } as never,
      { onConflict: "chat_id,message_id" },
    );
  }
}

/* ── The watcher ──────────────────────────────────────────────────────── */

function instrumentFor(row: Row): Instrument {
  return {
    label: row.label,
    code: row.market,
    asset: row.feeds.binance && !row.feeds.binance.startsWith("PAXG") ? "crypto" : "forex",
    ...(row.feeds.futures ? { futures: row.feeds.futures } : {}),
    binance: row.feeds.binance,
    kraken: row.feeds.kraken,
    yahoo: row.feeds.yahoo,
    pip: row.pip ?? undefined,
    ...(row.feeds.spot ? { spot: row.feeds.spot } : {}),
    // Vantage's own candles for the broker-priced markets (silver, EUR/USD, GBP/USD, WTI oil).
    ...(BROKER_SYMBOLS[row.market] ? { broker: BROKER_SYMBOLS[row.market] } : {}),
  };
}

/**
 * The gap to apply to a proxy chart (gold from PAX Gold) right now: the live
 * spot quote's gap when it's sane and within MAX_SPOT_DRIFT of the gap the
 * signal was made with, else that original gap. Pure, so it can be tested.
 */
export function liveOffset(stored: number, spotNow: number, proxyNow: number): number {
  const fresh = spotOffset(spotNow, proxyNow);
  if (!fresh || !(proxyNow > 0)) return stored;
  return Math.abs(fresh - stored) <= proxyNow * MAX_SPOT_DRIFT ? fresh : stored;
}

/** A spot gap moving more than this share of the price in one go is bad data. */
const MAX_SPOT_DRIFT = 0.003;

const opposite = (direction: Row["direction"], bias: string) =>
  (direction === "BUY" && bias === "bearish") || (direction === "SELL" && bias === "bullish");

/**
 * One pass over every active signal: new closed 1-minute candles, then
 * fills, targets, stops, trend flips and time-ups, member messages and the
 * live line. Returns counts for the cron log.
 */
/** What may be announced from the minute still forming (good news only). */
const EARLY_EVENTS = new Set(["filled", "tp1", "tp2", "tp3", "protected"]);

export async function watchSignals(now = Date.now()): Promise<{ active: number; events: number }> {
  const admin = await db();
  const { data, error } = await admin
    .from(TABLE)
    .select("*")
    .in("status" as never, ACTIVE_STATUSES)
    .order("created_at" as never, { ascending: true })
    .limit(300);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Row[];
  const ctx = await import("./trade-signal-context.server");

  const byMarket = new Map<string, Row[]>();
  for (const r of rows) byMarket.set(r.market, [...(byMarket.get(r.market) ?? []), r]);
  const sc0 = await import("./signal-chat.server");
  const purgedAt = await sc0.chatPurgedAt();
  // The Boss's "close all in profit" (close-trades.server.ts), acted on this pass.
  const closeIds = await import("./close-trades.server")
    .then((m) => m.closeAskIds(admin, now))
    .catch(() => new Set<string>());
  // Quick-profit mode (safety stop off): every filled trade banks as soon as
  // it's in profit after the spread.
  const mirror = await import("./copy-mirror.server");
  const rebate = await mirror.quickProfitOn().catch(() => false);
  // Gold joins rebate mode only above the balance floor (more margin).
  const rebateBal = rebate ? await mirror.rebateBalance(admin).catch(() => null) : null;
  // The Boss's "close ALL": every listed trade closes now, win or lose.
  const closeAll = await import("./close-trades.server")
    .then((m) => m.closeAllIds(admin, now))
    .catch(() => new Set<string>());

  let eventCount = 0;
  for (const group of byMarket.values()) {
    const inst = instrumentFor(group[0]);
    const { data: raw } = await ctx.candles(inst, "1m").catch(() => ({ data: [] }));
    // Only finished minutes, so a bar is never judged half-formed.
    const closedRaw = raw.filter((c) => c.t + MINUTE <= now);
    const trendCache = new Map<string, Promise<string | null>>();
    // Bitcoin's 5-minute re-check reads the 5-minute chart once per pass (only when a re-check is due).
    let fiveMin:
      Promise<{ t: number; o: number; h: number; l: number; c: number; v?: number }[]> | undefined;
    // Proxy charts (gold): the live spot quote, to re-check the gap each pass.
    // (Gold and bitcoin follow Vantage's own price when MetaApi's set up.)
    const brokered = ctx.BROKER_MARKETS.has(inst.code);
    const spotNow = inst.spot || brokered ? await ctx.spotPrice(inst).catch(() => NaN) : NaN;
    // Hits judged as Vantage judges them: half its spread either side of the mid.
    let half = 0;
    if (brokered) {
      const bq = await import("./broker-quotes.server");
      const model = await bq.spreadNow();
      half =
        (bq.latestSpread(model, inst.code, now) ?? bq.typicalSpread(model, inst.code, now) ?? 0) /
        2;
    }

    await Promise.all(
      group.map(async (row) => {
        // A trade from before the Boss purged the signals chat is still
        // followed (its result counts for learning) but its card is gone, so
        // it says nothing there.
        if (
          purgedAt != null &&
          Date.parse(row.created_at) < purgedAt &&
          (await sc0.isSignalsChat(row.chat_id))
        )
          row.chat_id = null;
        // Spot-adjusted signals (gold) follow the real spot price: the gap to
        // the proxy is re-measured each pass (liveOffset), the original kept
        // when the quote's missing or jumps.
        const stored = Number(row.feeds.offset) || 0;
        // (A spot-confirmed signal can start with no gap at all: the gold
        // perpetual sitting right on spot. It's re-measured all the same.)
        const offset =
          (stored || row.feeds.spot) && raw.length
            ? liveOffset(stored, spotNow, raw[raw.length - 1].c)
            : stored;
        const closed = shiftCandles(closedRaw, offset);
        const lastPrice = raw.length ? raw[raw.length - 1].c + offset : NaN;
        const created = Date.parse(row.created_at);
        // Start at the first full minute after the signal went out.
        const from = Math.floor(created / MINUTE) * MINUTE + MINUTE;
        const seen = row.last_candle_at ? Date.parse(row.last_candle_at) : -Infinity;
        const fresh = closed.filter((c) => c.t >= from && c.t > seen);
        const tracked = {
          direction: row.direction,
          entryType: (row.feeds.entry === "stop" ? "stop" : "limit") as "stop" | "limit",
          entry: Number(row.entry),
          stop: Number(row.stop),
          targets: [Number(row.tp1), Number(row.tp2), Number(row.tp3)] as [number, number, number],
          status: row.status,
          expiresAt: Date.parse(row.expires_at),
          ...(row.entered_at ? { enteredAt: Date.parse(row.entered_at) } : {}),
          // An open take profit with a trailing stop (TRAIL).
          ...(row.feeds?.trail?.risk
            ? {
                trail: {
                  risk: Number(row.feeds.trail.risk),
                  ...(row.feeds.trail.stop != null ? { stop: Number(row.feeds.trail.stop) } : {}),
                  ...(row.feeds.trail.gainKeep != null
                    ? { gainKeep: Number(row.feeds.trail.gainKeep) }
                    : {}),
                },
              }
            : {}),
          // The profit lock: 70% of the way to TP1, the stop to 30% of the way.
          ...(lockOf(row)
            ? {
                beTrigger: lockOf(row)!.trigger,
                beStop: lockOf(row)!.stop,
                isProtected: !!row.feeds.protected,
              }
            : // Older signals: the learned breakeven, stop to entry once this far in profit.
              Number(row.feeds.beAt) > 0
              ? {
                  beTrigger:
                    Number(row.entry) +
                    (row.direction === "BUY" ? 1 : -1) *
                      Math.abs(Number(row.entry) - Number(row.stop)) *
                      Number(row.feeds.beAt),
                  isProtected: !!row.feeds.protected,
                }
              : {}),
        };
        // The learned time limits: fill in time, and close a trade that's gone nowhere.
        const limits = limitsFrom(row.feeds, created);
        const atBroker = brokerLevels(tracked, half);
        let result = advanceTimed(atBroker, fresh, now, limits);
        // The minute still forming: fills and profit hits are announced the
        // moment price trades there, not when the minute closes. Only that
        // good news is taken early; anything touching a stop waits for the
        // closed candle, so a wick can't call a trade off early.
        let peekedAt: number | null = null;
        const forming = shiftCandles(
          raw.filter((c) => c.t + MINUTE > now && c.t >= from && c.t > seen),
          offset,
        ).at(-1);
        if (forming && isActive(result.status)) {
          const filledNow = result.events.find((e) => e.kind === "filled")?.at;
          const peek = advanceTimed(
            {
              ...atBroker,
              status: result.status,
              ...(filledNow != null ? { enteredAt: filledNow } : {}),
            },
            [forming],
            now,
            limits,
          );
          if (peek.events.length && peek.events.every((e) => EARLY_EVENTS.has(e.kind))) {
            result = { status: peek.status, events: [...result.events, ...peek.events] };
            // That minute is done with: its closed candle isn't judged again.
            peekedAt = forming.t;
          }
        }
        let status = result.status;
        // The lock (or an older breakeven) fired: remembered with the signal,
        // and the Boss's MT5 trade gets its stop moved there too (also after a
        // runner's first take profit, where the stop moves there anyway).
        const guarded = result.events.some((e) => e.kind === "protected");
        if (guarded) row.feeds = { ...row.feeds, protected: true };
        // The trailing stop moved: kept with the signal, and the Boss's MT5
        // trade's stop follows it. Members hear about it once per extra risk
        // locked in (the first time at the entry), not every minute.
        const trailedTo = [...result.events].reverse().find((e) => e.kind === "trailed")?.price;
        // The take profit that followed the stop this pass (saved with the update below).
        let followedTp: number | null = null;
        const trailSaid = Number(row.feeds?.trail?.said ?? -1);
        let trailStep = trailSaid;
        if (trailedTo != null && row.feeds?.trail) {
          const r = Number(row.feeds.trail.risk);
          const side = row.direction === "BUY" ? 1 : -1;
          trailStep = Math.max(
            trailSaid,
            Math.floor(((trailedTo - Number(row.entry)) * side) / r + 1e-9),
          );
          row.feeds = {
            ...row.feeds,
            trail: { ...row.feeds.trail, stop: trailedTo, said: trailStep },
          };
          // Armed at half way to the take profit: the take profit follows the stop up (followingTp).
          const tp0 = Number(row.feeds.tp0 ?? row.tp1);
          const follow = row.feeds.trail?.follow
            ? followingTp({
                direction: row.direction,
                entry: Number(row.entry),
                tp0,
                stop: trailedTo,
                current: Number(row.tp3),
              })
            : null;
          if (follow != null) {
            const dp = Math.max(0, Math.min(8, Number(row.decimals) || 2));
            const tpNow = Number(follow.toFixed(dp));
            if (tpNow !== Number(row.tp3)) {
              row.tp2 = row.tp3 = tpNow;
              followedTp = tpNow;
            }
          }
          if (row.sender_worker === "trade") {
            const mt5 = await import("./mt5-autotrade.server");
            if (follow != null)
              // Both levels at Vantage, moved once the stop has gone a tenth of the TP distance further.
              await mt5
                .trailAtBroker(
                  admin,
                  row,
                  trailedTo,
                  Number(row.tp3),
                  Math.abs(tp0 - Number(row.entry)) * 0.1,
                )
                .catch(() => undefined);
            else await mt5.moveStopToEntry(admin, row, trailedTo).catch(() => undefined);
          }
        }
        // A trailing trade's stop is the trail's (moved above), never pulled back to the lock.
        const firstBank =
          !singleTarget(row) && !row.feeds?.trail && result.events.some((e) => e.kind === "tp1");
        if ((guarded || firstBank) && row.sender_worker === "trade") {
          const { moveStopToEntry } = await import("./mt5-autotrade.server");
          await moveStopToEntry(admin, row, lockOf(row)?.stop).catch(() => undefined);
        }
        // Running out of time isn't news: the status changes, nothing is posted.
        // A learned time stop is: members are told to close it.
        const entered = result.events.find((e) => e.kind === "filled")?.at ?? tracked.enteredAt;
        const timeStopped =
          !!limits.holdMs &&
          entered != null &&
          entered + limits.holdMs < tracked.expiresAt &&
          now >= entered + limits.holdMs;
        const lastTrailed = [...result.events].reverse().find((e) => e.kind === "trailed");
        const shown = result.events
          .filter((e) => e.kind !== "expired" || timeStopped)
          // The trailing stop: only its latest move, and only when it locked in
          // another whole risk (or first reached the entry).
          .filter(
            (e) =>
              e.kind !== "trailed" ||
              (!row.feeds?.trail?.quiet && e === lastTrailed && trailStep > trailSaid),
          )
          // One take profit: its hit is one line, not three; a runner's two
          // last levels are one too.
          .filter((e) => !(singleTarget(row) && (e.kind === "tp2" || e.kind === "tp3")))
          .filter((e) => !(e.kind === "tp2" && Number(row.tp2) === Number(row.tp3)));
        // The signals chat gets short lines in cash, on the demo's lot.
        const inChat = !!row.chat_id && (await sc0.isSignalsChat(row.chat_id));
        const { CARD_LOT } = await import("./trade-bias");
        const chatLots = Number(row.feeds?.paper?.lots) || CARD_LOT;
        const atLast = {
          ...row,
          last_price: Number.isFinite(lastPrice) ? lastPrice : row.last_price,
        };
        const lines = shown.map((e) =>
          inChat ? chatLine(atLast, e, chatLots) : eventLine(atLast, e),
        );

        // Before TP1, a flip in the higher-timeframe trend calls the setup off.
        // Not for a market-bias call: it can lean against that trend on purpose.
        const update: Record<string, unknown> = { last_checked_at: new Date(now).toISOString() };
        if (followedTp != null) update.tp2 = update.tp3 = followedTp;
        // The Boss's "close all in profit": still in profit at the live price,
        // it closes there as a locked-in exit (status breakeven with the trail
        // stop at the exit), so it counts as a win, the test account books it
        // on the spread, and every copier closes because it's no longer active.
        let bossClosed = false;
        const inProfitNow =
          Number.isFinite(lastPrice) &&
          (lastPrice - Number(row.entry)) * (row.direction === "BUY" ? 1 : -1) > 0;
        const running = status === "open" || status === "tp1" || status === "tp2";
        // Bitcoin's 5-minute re-check (the Boss, 2026-12-02): each time a 5-minute candle closes on a running
        // 1- or 5-minute bitcoin trade, its 5-minute bias is read again; turned against the trade, it closes
        // at the live price (in profit as a locked-in win, else called off), the same way as the Boss's close.
        let rebiasClose = false;
        if (
          running &&
          row.market.startsWith("BTC") &&
          (row.timeframe === "5M" || row.timeframe === "1M") &&
          Number.isFinite(lastPrice)
        ) {
          const due = rebiasDue({
            enteredAt: row.entered_at ? Date.parse(row.entered_at) : null,
            checkedAt: Number(row.feeds?.rebiasAt) || null,
            now,
          });
          if (due != null) {
            fiveMin ??= ctx
              .candles(inst, "5m")
              .then((r) => r.data.filter((c) => c.t + REBIAS_MS <= now))
              .catch(() => []);
            const bars = await fiveMin;
            const { readFrame } = await import("./trade-signal");
            const bias = bars.length ? (readFrame("5M", bars)?.bias ?? null) : null;
            row.feeds = { ...row.feeds, rebiasAt: due };
            update.feeds = { ...row.feeds };
            rebiasClose = biasFlipped(row.direction, bias);
          }
        }
        // "Close ALL" on a trade that isn't in profit: called off at the live
        // price (status cancelled: out at the bid/ask on the test account,
        // and every copier closes because it's no longer active).
        if (
          (closeAll.has(row.id) || rebiasClose) &&
          running &&
          Number.isFinite(lastPrice) &&
          !inProfitNow
        ) {
          const dp = Math.max(0, Math.min(8, Number(row.decimals) || 2));
          const exit = Number(lastPrice.toFixed(dp));
          const by = closeAll.has(row.id) ? "boss" : "rebias";
          row.feeds = { ...row.feeds, closedBy: by };
          update.feeds = { ...row.feeds };
          status = "cancelled";
          bossClosed = true;
          const at = exit.toLocaleString("en-GB", {
            minimumFractionDigits: dp,
            maximumFractionDigits: dp,
          });
          lines.push(
            by === "boss"
              ? `🛑 Closed by the Boss at ${at}`
              : `🔁 The 5-minute bias turned against it, so I've closed it at ${at}`,
          );
        }
        // Rebate mode: in profit after the spread, the stop goes past the
        // entry at once and trails the price (gain trail), so more trades
        // end as wins. Once per trade (not when it's already trailing).
        // Every trade, not only rebate mode (the Boss, 2026-12-01: "try not to close in a loss.
        // Close it before that happens"): once it's far enough in profit to cover the spread, the
        // stop goes past the entry at the broker, so a turn closes it green.
        const rebateHere = rebate && mirror.rebateAllowed(row.market, rebateBal);
        if (
          !row.feeds?.bias &&
          !!row.entered_at &&
          running &&
          // Not in the pass a target is hit (that news goes first; the lock follows next pass).
          // After TP1 the profit lock already guards it; this covers the stretch before it.
          (rebateHere || (status === row.status && status === "open")) &&
          row.feeds?.trail?.stop == null
        ) {
          const holdRisk = Math.abs(Number(row.entry) - Number(row.stop));
          const holdGain = (lastPrice - Number(row.entry)) * (row.direction === "BUY" ? 1 : -1);
          // A long hold locks only once it's half its stop distance in profit (room to run).
          const start =
            row.feeds?.hold && !(holdGain >= 0.5 * holdRisk)
              ? null
              : mirror.rebateTrailStart(row.direction, Number(row.entry), lastPrice, half);
          if (start != null) {
            const dp = Math.max(0, Math.min(8, Number(row.decimals) || 2));
            const stopAt = Number(start.toFixed(dp));
            row.feeds = {
              ...row.feeds,
              trail: {
                risk:
                  Math.abs(Number(row.entry) - Number(row.stop)) ||
                  Math.abs(stopAt - Number(row.entry)),
                stop: stopAt,
                gainKeep: GAIN_LOCK.keep,
              },
              ...(rebateHere ? { rebate: true } : { locked: true }),
            };
            update.feeds = { ...row.feeds };
            const at = stopAt.toLocaleString("en-GB", {
              minimumFractionDigits: dp,
              maximumFractionDigits: dp,
            });
            // The group never hears "rebate mode" (the Boss, 2026-12-02): one wording for both.
            lines.push(`🔒 In profit: stop to ${at}, past the entry, and trailing`);
            const { moveStopToEntry } = await import("./mt5-autotrade.server");
            await moveStopToEntry(admin, row, stopAt).catch(() => undefined);
          }
        }
        if (
          (closeIds.has(row.id) || closeAll.has(row.id) || rebiasClose) &&
          running &&
          inProfitNow
        ) {
          const dp = Math.max(0, Math.min(8, Number(row.decimals) || 2));
          const exit = Number(lastPrice.toFixed(dp));
          const by = closeIds.has(row.id) || closeAll.has(row.id) ? "boss" : "rebias";
          row.feeds = {
            ...row.feeds,
            trail: {
              ...(row.feeds?.trail ?? { risk: Math.abs(Number(row.entry) - Number(row.stop)) }),
              stop: exit,
            },
            closedBy: by,
          };
          update.feeds = { ...row.feeds };
          status = "breakeven";
          bossClosed = true;
          const at = exit.toLocaleString("en-GB", {
            minimumFractionDigits: dp,
            maximumFractionDigits: dp,
          });
          lines.push(
            by === "boss"
              ? `🔒 Closed in profit by the Boss at ${at}`
              : `🔁 The 5-minute bias turned, so I've banked it at ${at}`,
          );
        }
        // A trailing stop that moved is saved even when nothing's announced.
        if (trailedTo != null) update.feeds = { ...row.feeds };
        const trendDue =
          !row.feeds?.bias &&
          (status === "pending" || status === "open") &&
          now - (row.last_trend_check_at ? Date.parse(row.last_trend_check_at) : created) >=
            TREND_CHECK_MS;
        if (trendDue) {
          update.last_trend_check_at = new Date(now).toISOString();
          let job = trendCache.get(row.timeframe);
          if (!job) {
            job = ctx.higherTrend(inst, row.timeframe).catch(() => null);
            trendCache.set(row.timeframe, job);
          }
          const bias = await job;
          if (bias && opposite(row.direction, bias)) {
            const ev = { kind: "cancelled" as const, bias };
            lines.push(
              inChat
                ? chatLine({ ...row, status }, ev, chatLots)
                : eventLine({ ...row, status }, ev),
            );
            status = "cancelled";
          }
        }

        // Moving the take profit (one take profit, in the trade, none hit):
        // further while it's still pushing hard, in when it stalls short.
        // Always announced, kept with the signal (feeds.tp0 the original,
        // feeds.tpMoves each move) and mirrored on the Boss's MT5 trade.
        const enteredMs = row.entered_at
          ? Date.parse(row.entered_at)
          : result.events.find((e) => e.kind === "filled")?.at;
        // Balance first: half way to the take profit (TP_TRAIL.ARM, 50%) it
        // starts trailing (tpTrailArm): the stop locks half the gain so far and
        // follows the best price up. TP1 stays: half is banked there (RUNNER)
        // and the rest trails on to a far cap at 3x (TP2/TP3).
        // Said once; the stop then follows quietly and the MT5 trade with it.
        let armed = false;
        // A hedge keeps its one fixed 1R target (its break-even is measured
        // from it), so it never turns into a trail or moves its take profit.
        // A quick reversal keeps its one target the same way.
        const quick = row.feeds as { hedge?: boolean; reversal?: boolean } | null;
        const isHedge = !!(quick?.hedge || quick?.reversal);
        if (
          status === "open" &&
          singleTarget(row) &&
          enteredMs != null &&
          !row.feeds?.trail &&
          !isHedge
        ) {
          const since = closed.filter((c) => c.t >= Math.floor(enteredMs / MINUTE) * MINUTE);
          const buy = row.direction === "BUY";
          const bestPx = since.length
            ? buy
              ? Math.max(...since.map((c) => c.h))
              : Math.min(...since.map((c) => c.l))
            : NaN;
          const { SPREAD_COST } = await import("./signal-learning.server");
          const tp0 = Number(row.feeds.tp0 ?? row.tp1);
          const arm = tpTrailArm({
            direction: row.direction,
            entry: Number(row.entry),
            tp: tp0,
            best: bestPx,
            spread: half > 0 ? half * 2 : (SPREAD_COST[row.market] ?? 0),
          });
          if (arm) {
            armed = true;
            const dp = Math.max(0, Math.min(8, Number(row.decimals) || 2));
            const stop = Number(arm.stop.toFixed(dp));
            // The take profit follows the trailing stop from here, one TP distance ahead (followingTp).
            const cap = Number(
              (
                followingTp({ direction: row.direction, entry: Number(row.entry), tp0, stop }) ??
                arm.cap
              ).toFixed(dp),
            );
            update.tp2 = update.tp3 = cap;
            row.tp2 = row.tp3 = cap;
            row.feeds = {
              ...row.feeds,
              tp0,
              trail: {
                risk: arm.gap,
                stop,
                ...(arm.gainKeep != null ? { gainKeep: arm.gainKeep } : {}),
                quiet: true,
                follow: true,
                armedAt: new Date(now).toISOString(),
              },
            };
            update.feeds = { ...row.feeds };
            lines.push(inChat ? chatTrailArmLine(row, stop) : trailArmLine(row, stop));
            if (row.sender_worker === "trade") {
              // The stop and the take profit both move at Vantage too, in one change.
              const mt5 = await import("./mt5-autotrade.server");
              await mt5.trailAtBroker(admin, row, stop, cap, 0).catch(() => undefined);
            }
          }
        }
        if (
          !armed &&
          status === "open" &&
          singleTarget(row) &&
          enteredMs != null &&
          !row.feeds?.trail &&
          !isHedge
        ) {
          const moves = (row.feeds.tpMoves ?? []) as NonNullable<SignalFeeds["tpMoves"]>;
          const from = Number(row.tp1);
          const mv = tpMove({
            direction: row.direction,
            entry: Number(row.entry),
            tp: from,
            tp0: Number(row.feeds.tp0 ?? row.tp1),
            candles: closed.filter((c) => c.t >= Math.floor(enteredMs / MINUTE) * MINUTE),
            moves,
          });
          if (mv) {
            const dp = Math.max(0, Math.min(8, Number(row.decimals) || 2));
            const tp = Number(mv.tp.toFixed(dp));
            lines.push(
              inChat
                ? chatTpMoveLine(row, { ...mv, tp }, from)
                : tpMoveLine(row, { ...mv, tp }, from),
            );
            update.tp1 = update.tp2 = update.tp3 = tp;
            row.feeds = {
              ...row.feeds,
              tp0: Number(row.feeds.tp0 ?? from),
              tpMoves: [...moves, { kind: mv.kind, from, to: tp, at: new Date(now).toISOString() }],
            };
            update.feeds = { ...row.feeds };
            if (row.sender_worker === "trade") {
              const { moveTakeProfit } = await import("./mt5-autotrade.server");
              await moveTakeProfit(admin, row, tp).catch(() => undefined);
            }
          }
        }

        const best = Math.max(
          row.best_target,
          ...result.events.map((e) => targetsReached(e.kind as SignalStatus)),
        );
        const lastJudged = peekedAt ?? (fresh.length ? fresh[fresh.length - 1].t : null);
        if (lastJudged !== null) update.last_candle_at = new Date(lastJudged).toISOString();
        if (Number.isFinite(lastPrice)) update.last_price = lastPrice;
        if (status !== row.status) update.status = status;
        if (status !== row.status && row.sender_worker === "trade" && !row.feeds?.bias)
          pushOutcome(row, status);
        if (best !== row.best_target) update.best_target = best;
        const filled = result.events.find((e) => e.kind === "filled");
        if (filled) update.entered_at = new Date(filled.at).toISOString();
        if (!isActive(status)) update.closed_at = new Date(now).toISOString();

        // The test account: a finished trade's result goes on the balance,
        // worked out on Vantage's spread (Standard STP: no commission).
        const paper = row.feeds?.paper;
        if (paper && paper.lots > 0 && paper.pnl == null && !isActive(status)) {
          const pa = await import("./paper-account.server");
          const { SPREAD_COST } = await import("./signal-learning.server");
          const entered = !!(row.entered_at || update.entered_at);
          const pnl = pa.paperPnl(
            {
              market: row.market,
              direction: row.direction,
              entry: Number(row.entry),
              stop: Number(row.stop),
              tp1: Number(row.tp1),
              tp2: Number(row.tp2),
              tp3: Number(row.tp3),
              marketEntry: (row as { entry_type?: string }).entry_type === "market",
              entered,
              status,
              bestTarget: best,
              lastPrice: Number.isFinite(lastPrice) ? lastPrice : null,
              // The trailing stop when it took over, else the profit lock.
              lockStop: trailOf(row) ?? lockOf(row)?.stop ?? null,
              trailExit: trailOf(row) != null,
            },
            paper.lots,
            half > 0 ? half * 2 : (SPREAD_COST[row.market] ?? 0),
          );
          const state = await pa.paperState(admin);
          const before = state ? await pa.paperBalance(admin, state) : null;
          const balance = before != null ? Math.round((before + pnl) * 100) / 100 : undefined;
          row.feeds = {
            ...row.feeds,
            paper: { ...paper, pnl, ...(balance != null ? { balance } : {}) },
          };
          // The signals chat: the closing line carries the demo's result
          // (spread counted), so the card matches the balance.
          const closing = shown.length && !isActive(status) ? shown[shown.length - 1] : null;
          const at = closing ? lines.indexOf(chatLine(atLast, closing, chatLots)) : -1;
          if (inChat && entered && at >= 0) {
            lines[at] = chatLine(atLast, closing!, chatLots, pnl);
          } else if (!inChat && entered && balance != null) {
            const money = (n: number) =>
              `$${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            lines.push(`💰 ${pnl >= 0 ? "+" : "−"}${money(pnl)} on this one`);
          } else update.feeds = { ...row.feeds };
          // The Boss's close: its result on the test account, on the card.
          if (bossClosed && entered && row.feeds?.paper?.pnl != null) {
            const p = Number(row.feeds.paper.pnl);
            lines.push(
              `💰 ${p >= 0 ? "+" : "−"}$${Math.abs(p).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} on this one`,
            );
          }
        }

        // One message per trade: each update goes into the card's journal,
        // and the live line stays fresh while the trade runs.
        const log = [...(row.feeds?.log ?? []), ...lines.map((l) => `${ukClock(now)} ${l}`)];
        if (lines.length) update.feeds = { ...row.feeds, log };
        const live = isActive(status) && Number.isFinite(lastPrice);
        // Cards posted in the signals chat before the compact layout are
        // switched to it on their next pass (kept that way from then on).
        let reshaped = false;
        if (row.card && row.chat_id && (await sc0.isSignalsChat(row.chat_id))) {
          const { compactCard } = await import("./signal-broadcast.server");
          const simple = compactCard(row.card);
          if (simple !== row.card) {
            row.card = simple;
            update.card = simple;
            reshaped = true;
          }
        }
        const editDue =
          row.card &&
          row.chat_id &&
          row.message_id &&
          (lines.length > 0 ||
            reshaped ||
            (live &&
              lastPrice !== Number(row.last_price) &&
              now - (row.last_edit_at ? Date.parse(row.last_edit_at) : 0) >= LIVE_EDIT_MS));
        // The signals chat: every live card switches to the simple layout once.
        if (inChat && isActive(status) && !row.feeds?.simple) {
          row.feeds = { ...row.feeds, simple: true };
          update.feeds = {
            ...((update.feeds as SignalFeeds | undefined) ?? row.feeds),
            simple: true,
          };
          reshaped = true;
        }
        let merged = false;
        if (editDue || (inChat && reshaped && row.chat_id && row.message_id && isActive(status))) {
          const shown = inChat ? chatJournal(row.card!, log) : { card: row.card!, log };
          const edited = await senderCall(row, "editMessageText", {
            chat_id: row.chat_id,
            message_id: row.message_id,
            text:
              inChat && isActive(status)
                ? simpleChatCard(row, status, Number.isFinite(lastPrice) ? lastPrice : null, now)
                : journalCard(
                    shown.card,
                    shown.log,
                    live
                      ? inChat
                        ? chatLiveLine({ ...row, status }, lastPrice, now, chatLots)
                        : liveLine({ ...row, status }, lastPrice, now)
                      : null,
                    !!(row.entered_at || update.entered_at),
                  ),
            disable_web_page_preview: true,
          });
          merged = edited !== null;
          update.last_edit_at = new Date(now).toISOString();
        }

        const { error: upErr } = await admin
          .from(TABLE)
          .update(update as never)
          .eq("id" as never, row.id);
        // Into the results book: a target hit (a win) or the stop loss first (a
        // loss). Market-bias calls aren't signals, so they're never booked.
        const decided = result.events.find((e) => /^tp[123]$|^stopped$/.test(e.kind));
        if (decided && !row.feeds?.bias) {
          const { recordResult } = await import("./signal-results.server");
          await recordResult(
            admin,
            {
              ...row,
              entry: Number(row.entry),
              stop: Number(row.stop),
              tp1: Number(row.tp1),
              tp2: Number(row.tp2),
              tp3: Number(row.tp3),
            },
            best,
            result.events.some((e) => e.kind === "stopped"),
            decided.at,
          );
        }
        if (upErr) console.warn("[signals] update failed", row.id, upErr.message);
        if (lines.length) {
          eventCount += lines.length;
          // Written into the card; a separate reply only if the card couldn't be edited.
          const notice = merged ? null : await sendFollowUp(row, lines.join("\n"));
          if (merged && row.chat_id) {
            // In the signals chat the results post moves back under it.
            const sc = await import("./signal-chat.server");
            if (await sc.isSignalsChat(row.chat_id)) await sc.refreshScore(admin, row.chat_id);
          }
          // Only ever one "entry not reached" signal showing in a chat.
          if (result.events.some((e) => e.kind === "unfilled")) await keepOneUnfilled(row, notice);
        }
        // A target hit: tell whoever asked what a 1.0 lot would have paid out.
        const won = [...result.events].reverse().find((e) => /^tp[123]$/.test(e.kind));
        if (won) await sendWinToast(row, won.kind as "tp1" | "tp2" | "tp3");
      }),
    );
  }
  return { active: rows.length, events: eventCount };
}

/**
 * Keeps the signals chat tidy (the Boss, 2026-12-01): a trade that has
 * closed has its card (and any "not reached" notice) deleted from the chat
 * CLOSED_CARD_GRACE_MS after it closed, and once a pair has nothing in play
 * its leftover update messages go too. Nothing stored is deleted: the trade
 * only stops pointing at the chat (chat_id cleared), the same as when a new
 * signal tidies older ones, so it stays in the track record and learning.
 * Never throws; says how many cards went.
 */
export async function tidyClosedCards(now = Date.now()): Promise<number> {
  try {
    const sc = await import("./signal-chat.server");
    const chatId = await sc.signalsChatId();
    if (chatId == null) return 0;
    const admin = await db();
    const { data, error } = await admin
      .from(TABLE)
      .select("*")
      .eq("chat_id" as never, chatId)
      .not("status" as never, "in", `(${ACTIVE_STATUSES.join(",")})`)
      .not("message_id" as never, "is", null)
      .order("closed_at" as never, { ascending: true })
      .limit(30);
    if (error) return 0;
    const { closedCardsDue } = await import("./trade-signal-outcome");
    const due = closedCardsDue(
      (data ?? []) as unknown as (Row & { closed_at: string | null })[],
      now,
    );
    for (const row of due) {
      // Members' copies of it close too (their broker's stop or take profit usually got there first).
      const { closeMemberCopies } = await import("./member-copy.server");
      await closeMemberCopies(admin, {
        ...row,
        entry: Number(row.entry),
        stop: Number(row.stop),
        tp1: Number(row.tp1),
        tp2: Number(row.tp2),
        tp3: Number(row.tp3),
      }).catch(() => 0);
      const ids = [row.message_id, Number(row.feeds?.notice) || null].filter(
        (id): id is number => !!id,
      );
      const gone = { chat_id: chatId, message_ids: ids };
      // Posted by whichever bot sent it; the others try too (any admin bot may delete).
      await senderCall(row, "deleteMessages", gone);
      const { telegramApi } = await import("./telegram-api.server");
      const { workerApi } = await import("./telegram-worker.server");
      await Promise.all([
        telegramApi("deleteMessages", gone).catch(() => null),
        workerApi("deleteMessages", gone).catch(() => null),
      ]);
      await admin
        .from(TABLE)
        .update({ chat_id: null } as never)
        .eq("id" as never, row.id);
      await admin
        .from("signal_chat_messages" as never)
        .delete()
        .eq("chat_id" as never, chatId)
        .in("message_id" as never, ids as never);
    }
    // A pair with nothing left in play: its old update messages go as well.
    for (const market of new Set(due.map((r) => r.market))) {
      const { count } = await admin
        .from(TABLE)
        .select("id", { count: "exact", head: true })
        .eq("chat_id" as never, chatId)
        .eq("market" as never, market)
        .in("status" as never, ACTIVE_STATUSES);
      if (count) continue;
      const { data: ups } = await admin
        .from("signal_chat_messages" as never)
        .select("message_id")
        .eq("chat_id" as never, chatId)
        .eq("market" as never, market)
        .eq("kind" as never, "update")
        .limit(100);
      const ids = ((ups ?? []) as { message_id: number }[]).map((u) => Number(u.message_id));
      if (!ids.length) continue;
      const { telegramApi } = await import("./telegram-api.server");
      const { workerApi } = await import("./telegram-worker.server");
      await Promise.all([
        telegramApi("deleteMessages", { chat_id: chatId, message_ids: ids }).catch(() => null),
        workerApi("deleteMessages", { chat_id: chatId, message_ids: ids }).catch(() => null),
      ]);
      await admin
        .from("signal_chat_messages" as never)
        .delete()
        .eq("chat_id" as never, chatId)
        .in("message_id" as never, ids as never);
    }
    return due.length;
  } catch (e) {
    console.warn("[signals] tidying closed cards failed", (e as Error).message);
    return 0;
  }
}
