// The copy feed (the Boss, 2026-11-10): a read-only list of the OG Trade
// Bot's signals in the signals chat, with the level the bot would close at
// right now, for the Boss's own Python copier (tools/mt5-copier) running next
// to MT5 on a Windows PC. The copier opens at market when a signal fills,
// closes half when TP1 is banked on a runner, and closes the rest at market
// when the signal is over (no stop or take profit sits on the broker: the
// house rule). Pure, so it can be tested.
import { profitLock } from "./trade-signal-outcome";

export type CopyFeedRow = {
  id: string;
  market: string;
  direction: "BUY" | "SELL";
  entry: number | string;
  stop: number | string;
  tp1: number | string;
  tp3: number | string;
  status: string;
  best_target: number | null;
  entered_at: string | null;
  closed_at: string | null;
  created_at: string;
  confidence_pct: number | null;
  feeds: {
    bias?: unknown;
    lock?: boolean;
    protected?: boolean;
    tp0?: number;
    trail?: { stop?: number | null } | null;
    paper?: { lots?: number; botLots?: number } | null;
    /** A counter-trend hedge: the copier keeps it as its own MT5 ticket. */
    hedge?: boolean;
    /** The Boss's manual trade: copied at its own lot. */
    manual?: boolean;
    /** The stop is never put on the broker (a manual trade's hidden stop). */
    hiddenStop?: boolean;
    /** "stop" for a break entry; limit/market are told apart by the status. */
    entry?: unknown;
  } | null;
};

export type CopySignal = {
  id: string;
  market: string;
  direction: "BUY" | "SELL";
  status: string;
  /** Still running: pending (not filled yet), open, or a target banked and the rest running. */
  active: boolean;
  /** Filled: the copier may be in it. */
  filled: boolean;
  entry: number;
  /** Where the bot's stop is now (trailing stop, profit lock or the original stop). */
  stopNow: number;
  tp1: number;
  /** The far target (a runner's cap; the same as tp1 for a one-target trade). */
  tp3: number;
  /** TP1 was banked on a runner: half is closed, the rest runs. */
  halfClosed: boolean;
  /** The lot the bot's test account took on this trade, or null. */
  lots: number | null;
  /** A counter-trend hedge: the copier keeps it as its own ticket (MT5 hedging). */
  hedge: boolean;
  /** The Boss's manual trade: every copier takes exactly its lot (no band or multiplier). */
  manual: boolean;
  /**
   * The stop stays off the broker's order book even with the safety stop on
   * (manual trades' hidden stop): the copier closes at market when it's hit.
   */
  hiddenStop: boolean;
  /** How the bot entered: "stop" (break), "limit" (pullback/sniper) or "market". */
  entryType: "market" | "limit" | "stop";
  confidence: number | null;
  createdAt: string;
  closedAt: string | null;
};

const ACTIVE = new Set(["pending", "open", "tp1", "tp2"]);
const FILLED = new Set(["open", "tp1", "tp2", "tp3", "stopped", "breakeven"]);

/** One feed entry from a trade_signals row. Pure. */
export function copySignal(row: CopyFeedRow): CopySignal {
  const entry = Number(row.entry);
  const tp1 = Number(row.tp1);
  const tp3 = Number(row.tp3);
  const best = Number(row.best_target) || 0;
  const runner = tp1 !== tp3;
  const trail = row.feeds?.trail?.stop;
  const lock = row.feeds?.lock
    ? profitLock(row.direction, entry, Number(row.feeds.tp0 ?? tp1))
    : null;
  let stopNow = Number(row.stop);
  if (trail != null && Number.isFinite(Number(trail))) stopNow = Number(trail);
  else if (row.feeds?.protected || best >= 1) stopNow = lock?.stop ?? entry;
  return {
    id: row.id,
    market: row.market,
    direction: row.direction,
    status: row.status,
    active: ACTIVE.has(row.status),
    filled: !!row.entered_at || FILLED.has(row.status),
    entry,
    stopNow,
    tp1,
    tp3,
    halfClosed: runner && best >= 1,
    // The bot's own lot (before the copier mirror), so the copier applies its
    // own lot rule once; older rows only have lots.
    lots:
      Number(row.feeds?.paper?.botLots ?? row.feeds?.paper?.lots) > 0
        ? Number(row.feeds!.paper!.botLots ?? row.feeds!.paper!.lots)
        : null,
    hedge: !!row.feeds?.hedge,
    manual: !!row.feeds?.manual,
    hiddenStop: !!(row.feeds?.hiddenStop || row.feeds?.manual),
    entryType: row.feeds?.entry === "stop" ? "stop" : row.status === "pending" ? "limit" : "market",
    confidence: row.confidence_pct,
    createdAt: row.created_at,
    closedAt: row.closed_at,
  };
}

/** The feed: market-bias calls left out, newest first. Pure. */
export function copyFeed(rows: CopyFeedRow[]): CopySignal[] {
  return rows
    .filter((r) => !r.feeds?.bias)
    .map(copySignal)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * A test signal for the copier only (site_content "copy.testSignal", JSON),
 * so the Boss can check the copier on a demo without anything going to
 * Telegram or the trade records. Shown until `until` (ms). Fields:
 * { id, market, direction, status, halfClosed?, lots?, createdAt, until }. The stop
 * is out of reach, so only the status (or the test ending) closes it. Pure.
 */
export function testSignal(value: string | null | undefined, now: number): CopySignal | null {
  if (!value) return null;
  let t: Record<string, unknown>;
  try {
    t = JSON.parse(value);
  } catch {
    return null;
  }
  const until = Number(t.until);
  const direction = t.direction === "SELL" ? "SELL" : "BUY";
  const market = String(t.market ?? "");
  const createdAt = String(t.createdAt ?? "");
  if (!(until > now) || !market || !Number.isFinite(Date.parse(createdAt))) return null;
  const status = String(t.status ?? "open");
  return {
    id: `test-${String(t.id ?? "1")}`,
    market,
    direction,
    status,
    active: ACTIVE.has(status),
    filled: status !== "pending",
    entry: 0,
    stopNow: direction === "BUY" ? 0 : 1e12,
    tp1: 0,
    tp3: 0,
    halfClosed: !!t.halfClosed,
    lots: Number(t.lots) > 0 ? Number(t.lots) : null,
    hedge: !!t.hedge,
    manual: false,
    hiddenStop: false,
    entryType: "market",
    confidence: null,
    createdAt,
    closedAt: null,
  };
}

/** The copiers' remote settings (site_content "copy.settings"), as the feed sends them. */
/**
 * Risk multipliers offered: -4x (a quarter), -2x (half), 1x, 2x, 4x. 10x was
 * dropped (the Boss, 2026-11-12: "maybe 10x is too much"); a stored 10 is
 * ignored, so the copier falls back to 1x. (Kept for back-compat / typed commands.)
 */
export const MULTIPLIERS = [0.25, 0.5, 1, 2, 4];
/** The most any copier multiplies a lot by, whatever it's told. */
export const MAX_MULTIPLIER = 4;
export const multLabel = (m: number) => (m < 1 ? `-${Math.round(1 / m)}x` : `${m}x`);

/**
 * Lot-size bands (the Boss, 2026-11-12: clearer than "same as the bot" plus a
 * multiplier). The copier takes a lot inside the chosen band, bigger the surer
 * the signal is. Low/medium/high overlap on purpose, the way the bot's own lot
 * does. Replaces the lot/multiplier controls on the settings card.
 */
export const LOT_BANDS = {
  small: [0.01, 0.05],
  medium: [0.05, 0.15],
  large: [0.1, 0.5],
} as const;
export type LotBand = keyof typeof LOT_BANDS;
export const LOT_BAND_ORDER: LotBand[] = ["small", "medium", "large"];
export const lotBandLabel = (b: LotBand) => `${LOT_BANDS[b][0]} – ${LOT_BANDS[b][1]}`;

/** A balance the copier reported is trusted for this long. */
export const COPIER_BALANCE_FRESH_MS = 15 * 60_000;

/** The balance in the copier's x-copy-balance header, or null when it isn't a sane number. Pure. */
export function balanceHeader(v: string | null | undefined): number | null {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null;
}

/**
 * The real account's balance as the copier last reported it (site_content
 * "copy.balance", JSON { balance, at }), or null when there's none or it's
 * older than COPIER_BALANCE_FRESH_MS (the copier is off). Lets the signals
 * chat apply the gold balance rule on the same balance the copier does. Pure.
 */
export function copierBalance(value: string | null | undefined, now: number): number | null {
  if (!value) return null;
  try {
    const t = JSON.parse(value) as { balance?: unknown; at?: unknown };
    const at = Date.parse(String(t.at ?? ""));
    const b = balanceHeader(String(t.balance ?? ""));
    if (
      b == null ||
      !Number.isFinite(at) ||
      now - at > COPIER_BALANCE_FRESH_MS ||
      at > now + 60_000
    )
      return null;
    return b;
  } catch {
    return null;
  }
}

/** Gold only takes the top of its band in high-frequency mode with at least this balance (USD). */
export const GOLD_BIG_LOT_BALANCE = 400;

/**
 * Where in the chosen band a high-frequency trade sits (the Boss, 2026-11-13:
 * "bigger lots" means the top of the range set on the card, never a bigger
 * range): "top" for bitcoin, and for gold with GOLD_BIG_LOT_BALANCE or more on
 * the account; "bottom" for gold under that (gold ties up more margin, which
 * would squeeze the other open trades); null (the usual scaling by confidence)
 * when high-frequency is off or gold's balance isn't known. Pure.
 */
export function hftLotSpot(
  hft: boolean | undefined,
  market?: string,
  balance?: number | null,
): "top" | "bottom" | null {
  if (!hft) return null;
  if (market !== "XAUUSD") return "top";
  if (balance == null || !Number.isFinite(Number(balance))) return null;
  return Number(balance) >= GOLD_BIG_LOT_BALANCE ? "top" : "bottom";
}

/**
 * The Boss's own HFT lot kept inside the lot range picked on the card (the Boss, 2026-12-03: "let HFT respect
 * the lot size selection range"): the risk-sized lot, raised to the bottom of the range or cut to its top.
 * Pure.
 */
export function lotInBand(band: LotBand, lot: number): number {
  const [lo, hi] = LOT_BANDS[band];
  const n = Number.isFinite(lot) ? lot : lo;
  return Math.floor(Math.min(hi, Math.max(lo, n)) * 100 + 0.5 + 1e-9) / 100;
}

/** The lot within a band, bigger the surer the signal (confidence 55–90%). Pure. */
export function lotForBand(band: LotBand, confidence?: number | null): number {
  const [lo, hi] = LOT_BANDS[band];
  const c = Number(confidence);
  const t = Number.isFinite(c) ? Math.min(1, Math.max(0, (c - 55) / 35)) : 0;
  return Math.floor((lo + (hi - lo) * t) * 100 + 0.5 + 1e-9) / 100;
}

/**
 * The most a copied trade's stop may lose, in % of the balance (the Boss,
 * 2026-11-17: "fix the lot sizes so gold stops don't wipe the account"; two
 * gold stops at 0.5 lot had taken about $735 of $1,000). 2% a trade, 1% in
 * high-frequency mode because many run at once. Mirrored in og_copier.py.
 */
export const COPY_RISK_PCT = { normal: 2, hft: 1 } as const;
/** Units in 1 lot at Vantage: 100 oz of gold, 1 BTC. */
export const UNITS_PER_LOT: Record<string, number> = { XAUUSD: 100, BTCUSD: 1 };

/**
 * The biggest lot whose stop loses at most COPY_RISK_PCT of the balance, or
 * null when the stop or balance isn't known (then no cap). Never under 0.01,
 * MT5's smallest lot. Pure.
 */
export function riskCapLot(o: {
  hft?: boolean;
  market?: string;
  entry?: number | null;
  stop?: number | null;
  balance?: number | null;
}): number | null {
  const units = UNITS_PER_LOT[o.market ?? ""];
  const dist = Math.abs(Number(o.entry) - Number(o.stop));
  const bal = Number(o.balance);
  if (!units || !(dist > 0) || !(bal > 0)) return null;
  const pct = o.hft ? COPY_RISK_PCT.hft : COPY_RISK_PCT.normal;
  const lot = (bal * pct) / 100 / (dist * units);
  return Math.max(0.01, Math.floor(lot * 100 + 1e-9) / 100);
}

export type CopySettings = {
  /** No new trades; open ones are still managed and closed. */
  paused?: boolean;
  /** The lot-size band the copier scales within (the card's lot control). */
  lotBand?: LotBand;
  /** "bot" (the Copy Trader B0T's lot) or a fixed lot. Back-compat / typed commands. */
  lot?: "bot" | number;
  markets?: string[];
  maxOpen?: number;
  maxLateMinutes?: number;
  useBrokerStop?: boolean;
  /** Lot multiplier on every copied trade (0.25 to 4). */
  multiplier?: number;
  /** High-frequency mode: faster checks and more trades open at once. */
  hft?: boolean;
  /** Flood mode (the Boss, 2026-11-30): at most FLOOD_MAX_OPEN trades open or pending at once on the Boss's account. */
  flood?: boolean;
  /** Trade hold time in minutes (the Boss, 2026-12-01). 0 means no limit. */
  holdMin?: number;
  /**
   * 🎯 Aim low (the Boss, 2026-12-02): every trade on the Boss's account aims for $5 (DOLLAR_TP), locks $1
   * above $3 and trails from $4 (dollar-ladder.ts).
   */
  aimLow?: boolean;
  /** Aim low's target in dollars (AIM_TARGETS; $5 when unset). */
  aimLowUsd?: number;
  /**
   * 💵 Bank $1+ every 10 minutes (the Boss, 2026-12-02: "check every 10 mins, close all trades which are in profit
   * by 1usd or above"). On unless switched off (false).
   */
  bank10?: boolean;
  /**
   * 🛡 Meta trade SL (the Boss, 2026-12-04): the bot trails a visible stop at Vantage on the Boss's own
   * MetaTrader trades and touches nothing else on them. On unless switched off (false).
   */
  metaTradeSl?: boolean;
  /**
   * 🤖 EA MODE (the Boss, 2026-12-11; ea-mode.ts): the bitcoin scalper strategy trades the Boss's account, beside
   * every other strategy, with no brakes of its own but the balance floor.
   */
  eaMode?: boolean;
  /**
   * 🛰️ AUTOPILOT (the Boss, 2026-12-12: "Let my pc actively scan for set ups and initiate it"): the PC
   * trades every accuracy-passing setup the scan finds on the Boss's account, not just the ones good
   * enough to post in the group. On unless set to false. The balance floor, the $30 cap and the
   * per-strategy bench are the only brakes. Only the Boss's account; members' copiers are unchanged.
   */
  autopilot?: boolean;
};

/** Flood mode's cap: trades open or pending at once on the Boss's account (the Boss, 2026-11-30: "10 open at any 1 time"). */
export const FLOOD_MAX_OPEN = 10;

/**
 * Remote settings for every copier (the Boss, 2026-11-11: settings editable
 * without touching the laptop). Only valid keys get through; anything missing
 * leaves the copier's own config.ini value. Pure.
 */
export function copySettings(value: string | null | undefined): CopySettings {
  if (!value) return {};
  let t: Record<string, unknown>;
  try {
    t = JSON.parse(value);
  } catch {
    return {};
  }
  if (!t || typeof t !== "object") return {};
  const out: CopySettings = {};
  if (typeof t.paused === "boolean") out.paused = t.paused;
  if (LOT_BAND_ORDER.includes(t.lotBand as LotBand)) out.lotBand = t.lotBand as LotBand;
  if (t.lot === "bot") out.lot = "bot";
  else if (Number(t.lot) >= 0.01 && Number(t.lot) <= 5)
    out.lot = Math.round(Number(t.lot) * 100) / 100;
  if (Array.isArray(t.markets)) {
    const m = t.markets.map((x) => String(x).toUpperCase()).filter((x) => /^[A-Z]{3,10}$/.test(x));
    out.markets = [...new Set(m)];
  }
  const int = (v: unknown, lo: number, hi: number) =>
    Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : undefined;
  if (t.maxOpen != null) out.maxOpen = int(t.maxOpen, 0, 50);
  if (t.maxLateMinutes != null) out.maxLateMinutes = int(t.maxLateMinutes, 1, 120);
  if (typeof t.useBrokerStop === "boolean") out.useBrokerStop = t.useBrokerStop;
  if (MULTIPLIERS.includes(Number(t.multiplier))) out.multiplier = Number(t.multiplier);
  if (typeof t.hft === "boolean") out.hft = t.hft;
  if (typeof t.flood === "boolean") out.flood = t.flood;
  if (typeof t.aimLow === "boolean") out.aimLow = t.aimLow;
  if (Number(t.aimLowUsd) >= 1 && Number(t.aimLowUsd) <= 500)
    out.aimLowUsd = Math.round(Number(t.aimLowUsd) * 2) / 2;
  if (typeof t.bank10 === "boolean") out.bank10 = t.bank10;
  if (typeof t.metaTradeSl === "boolean") out.metaTradeSl = t.metaTradeSl;
  if (typeof t.holdMin === "number" && t.holdMin >= 0 && t.holdMin <= 60)
    out.holdMin = Math.round(t.holdMin);
  if (typeof t.eaMode === "boolean") out.eaMode = t.eaMode;
  if (typeof t.autopilot === "boolean") out.autopilot = t.autopilot;
  for (const k of Object.keys(out) as (keyof CopySettings)[])
    if (out[k] === undefined) delete out[k];
  return out;
}

/** Whether the PC's autopilot is on: on unless it's been set to false (the Boss, 2026-12-12). Pure. */
export function autopilotOn(s: CopySettings): boolean {
  return s.autopilot !== false;
}

/**
 * Turn the PC's autopilot on or off. It runs beside the group's posting, so nothing else about the
 * copier changes: only setups too weak to post are affected, and the account's brakes stay in place. Pure.
 */
export function autopilotSwitch(current: CopySettings, on: boolean): CopySettings {
  if (autopilotOn(current) === on) return current;
  return { ...current, autopilot: on };
}

/**
 * The lot the copier takes for a signal under these settings: the same rule
 * as og_copier.py's lot_for, so the bot's test account can trade exactly what
 * the Boss's real account does (the Boss, 2026-11-12: "whatever settings I do
 * inside the copy trade bot, make it reflect inside the signal group"). A
 * manual trade is its own lot; a band scales with confidence (in HFT the top
 * of the band, or the bottom for gold on a small balance: hftLotSpot); otherwise the bot's lot (or a fixed lot) times the multiplier,
 * 0.25x–4x. Rounded to MT5's 0.01 step, never under 0.01. Then, except for
 * a manual trade, capped so the stop loses at most COPY_RISK_PCT of the
 * balance (riskCapLot). Pure.
 */
export function copierLot(
  s: CopySettings,
  sig: {
    botLots: number;
    confidence?: number | null;
    manual?: boolean;
    market?: string;
    balance?: number | null;
    /** The entry and stop, for the risk cap (riskCapLot). */
    entry?: number | null;
    stop?: number | null;
  },
): number {
  const lot = bandOrBotLot(s, sig);
  if (sig.manual) return lot;
  const cap = riskCapLot({ ...sig, hft: s.hft });
  return cap == null ? lot : Math.min(lot, cap);
}

function bandOrBotLot(
  s: CopySettings,
  sig: {
    botLots: number;
    confidence?: number | null;
    manual?: boolean;
    market?: string;
    balance?: number | null;
  },
): number {
  // Halves round up, with a little slack for float sums (0.15 x 0.5 = 0.075
  // -> 0.08), exactly as og_copier.py's round_volume does.
  const r = (n: number) => Math.max(0.01, Math.floor(n * 100 + 0.5 + 1e-9) / 100);
  if (sig.manual) return r(sig.botLots);
  if (s.lotBand) {
    const spot = hftLotSpot(s.hft, sig.market, sig.balance);
    const [lo, hi] = LOT_BANDS[s.lotBand];
    return r(spot === "top" ? hi : spot === "bottom" ? lo : lotForBand(s.lotBand, sig.confidence));
  }
  const m = Number(s.multiplier);
  const mult = Number.isFinite(m) && m > 0 ? Math.min(MAX_MULTIPLIER, Math.max(0.25, m)) : 1;
  const base = typeof s.lot === "number" && s.lot > 0 ? s.lot : sig.botLots;
  return r(base * mult);
}

/** The most trades the copier keeps open: the max-trades button, up to 20, with or without HFT (the Boss, 2026-12-01). Pure. */
export function copierMaxOpen(s: CopySettings): number {
  return Math.min(20, s.maxOpen ?? 6);
}

/**
 * Why the copier wouldn't take a new trade right now (paused, the market
 * switched off, at its max open trades), or null when it would. Pure.
 */
export function copierSkips(s: CopySettings, market: string, openCopied: number): string | null {
  if (s.paused) return "the copier's paused";
  if (s.markets && !s.markets.includes(market)) return "that market's off on the copier";
  if (openCopied >= copierMaxOpen(s)) return "the copier's at its most open trades";
  return null;
}

/** One of the Boss's own account trades (mt5_trades), as the members' feed needs it. */
export type AccountTradeRow = {
  id: string;
  setup_key: string;
  market: string;
  direction: "BUY" | "SELL";
  volume: number | string;
  entry: number | string;
  stop_loss: number | string;
  take_profit: number | string;
  confidence_pct: number | null;
  status: string;
  opened_at: string | null;
  closed_at: string | null;
  created_at: string;
};

/**
 * Members copy every trade the Boss's account takes (the Boss, 2026-12-06: a member's bot had no trade in a
 * day while the account took eight). Since entries went silent and waiting trades became limit orders
 * (#398/#399), most account trades never get a group card, so the signals alone left members' feeds empty.
 * Each filled account trade becomes a feed entry: open while the account trade is open, over once it
 * closed, at the account's own stop (it follows the trail) and take profit, timed from its fill. A trade
 * whose setup is already in the feed as a signal (`skipKeys`) is left out, so nothing is copied twice;
 * unfilled, cancelled and failed orders never show. Pure.
 */
export function accountTradeSignals(rows: AccountTradeRow[], skipKeys: Set<string>): CopySignal[] {
  const out: CopySignal[] = [];
  for (const r of rows) {
    if (skipKeys.has(r.setup_key) || r.setup_key.startsWith("TEST|")) continue;
    if (r.status !== "open" && r.status !== "closed") continue;
    if (!r.opened_at) continue;
    const entry = Number(r.entry);
    const tp = Number(r.take_profit);
    out.push({
      id: `acct-${r.id}`,
      market: r.market,
      direction: r.direction,
      status: r.status,
      active: r.status === "open",
      filled: true,
      entry,
      stopNow: Number(r.stop_loss),
      tp1: tp,
      tp3: tp,
      halfClosed: false,
      lots: Number(r.volume) > 0 ? Number(r.volume) : null,
      hedge: false,
      manual: false,
      hiddenStop: false,
      entryType: "market",
      confidence: r.confidence_pct,
      createdAt: r.opened_at,
      closedAt: r.closed_at,
    });
  }
  return out;
}

/** A trade_signals row's setup key, the same as the account trade's (signal-results setupKey). Pure. */
export function signalSetupKey(r: {
  market: string;
  direction: string;
  entry: number | string;
  stop: number | string;
  decimals?: number | null;
}): string {
  const dp = Math.max(0, Math.min(8, Number(r.decimals) || 2));
  return [r.market, r.direction, Number(r.entry).toFixed(dp), Number(r.stop).toFixed(dp)].join("|");
}
