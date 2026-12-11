// EA MODE (the Boss, 2026-12-11: "add it as a toggle on my copy telegram bot. Lets call it EA MODE. When this toggle
// is on, all others turn off and also apply 30usd cap rule. Also make it work perfect as a strategy quick rapid
// fire"). The rules of tools/mt5-ea/OG_BTC_Scalper.mq5 as an OG B0T strategy on the Boss's account: bitcoin on the
// 5-minute chart, in the 15-minute trend's direction only, two setups (a squeeze breakout and a pullback to the
// EMA), cost gates against Vantage's spread, a stop of 1.2 ATR with the take profit at the broker, breakeven, an ATR
// trail, an early cut and a time stop. While it's on, every other way of opening trades on the Boss's account is off.
// The $30 cap (enforceMaxLoss) covers its trades like every other. Pure and browser-safe.
import type { CopySettings } from "./copy-feed";

export const EA_MARKET = "BTCUSD";
export const EA_FRAME_MS = 5 * 60_000;
export const EA_TREND_FRAME_MS = 15 * 60_000;

/** The EA's inputs (the .mq5 defaults), one place for both the strategy and its tests. */
export const EA_RULES = {
  atrPeriod: 14,
  emaPeriod: 21,
  trendFast: 21,
  trendSlow: 55,
  rsiPeriod: 7,
  rsiBuyMin: 55,
  rsiSellMax: 45,
  rsiExhaust: 82,
  channelBars: 12,
  squeezeAtr: 3.5,
  breakBody: 0.55,
  breakRangeAtr: 1.0,
  pullbackAtr: 0.35,
  /** Stop distance in ATR: this is 1R. */
  slAtr: 1.2,
  /** One position per trade, its take profit at the broker (a split into two legs tested no better). */
  tpR: 1.5,
  beTriggerR: 0.7,
  beLockR: 0.1,
  trailStartR: 1.2,
  trailAtr: 1.0,
  earlyCutBars: 3,
  earlyCutR: 0.5,
  maxBars: 18,
  timeStopR: 0.3,
  /** The 5-minute ATR must be at least this many spreads, and the target this many spreads away. */
  minAtrSpreads: 5,
  minTpSpreads: 3,
  /** No entry while the spread is over this many times its running average. */
  spikeMult: 1.8,
  /** A signal is good for the first quarter of the next bar. */
  entryWindowPct: 25,
  /** Rapid fire, within limits: EA trades open at once, per day, the losing streak pause and the day's loss stop. */
  maxOpen: 2,
  maxPerDay: 60,
  lossStreak: 5,
  pauseMin: 60,
  cooldownBars: 1,
  dailyLossPct: 3,
} as const;

export type Bar = { t: number; o: number; h: number; l: number; c: number };
export type Side = "BUY" | "SELL";
export type EaSetup = "breakout" | "pullback";
export type EaSignal = { direction: Side; setup: EaSetup; atr: number; barT: number };

const ms = (t: number) => (t < 1e12 ? t * 1000 : t);

/** Bars that have closed (the newest one is dropped while it's still forming), oldest first. */
export function closedBars(bars: Bar[], frameMs: number, now: number): Bar[] {
  const out = bars
    .map((b) => ({ ...b, t: ms(b.t) }))
    .filter((b) => [b.o, b.h, b.l, b.c].every(Number.isFinite))
    .sort((a, b) => a.t - b.t);
  while (out.length && out[out.length - 1].t + frameMs > now) out.pop();
  return out;
}

/** Exponential moving average, seeded on the first value (as MT5's iMA). */
export function emaSeries(vals: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  let e = NaN;
  for (const v of vals) {
    e = Number.isNaN(e) ? v : e + k * (v - e);
    out.push(e);
  }
  return out;
}

/** MT5's iATR: the simple average of the true range. */
export function atrSeries(bars: Bar[], period: number): number[] {
  const tr = bars.map((b, i) =>
    i === 0 ? b.h - b.l : Math.max(b.h, bars[i - 1].c) - Math.min(b.l, bars[i - 1].c),
  );
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < tr.length; i++) {
    sum += tr[i];
    if (i >= period) sum -= tr[i - period];
    out.push(sum / Math.min(i + 1, period));
  }
  return out;
}

/** MT5's iRSI (Wilder's smoothing). */
export function rsiSeries(closes: number[], period: number): number[] {
  const out: number[] = closes.length ? [50] : [];
  let ag = 0;
  let al = 0;
  for (let i = 1; i < closes.length; i++) {
    const ch = closes[i] - closes[i - 1];
    const g = Math.max(ch, 0);
    const l = Math.max(-ch, 0);
    if (i <= period) {
      ag += g / period;
      al += l / period;
    } else {
      ag = (ag * (period - 1) + g) / period;
      al = (al * (period - 1) + l) / period;
    }
    out.push(al === 0 ? 100 : 100 - 100 / (1 + ag / al));
  }
  return out;
}

/** The 15-minute trend from closed bars: 1 up, -1 down, 0 none (fast EMA over slow and still rising, or the reverse). */
export function trendOf(m15: Bar[]): 1 | -1 | 0 {
  if (m15.length < EA_RULES.trendSlow + 2) return 0;
  const closes = m15.map((b) => b.c);
  const f = emaSeries(closes, EA_RULES.trendFast);
  const s = emaSeries(closes, EA_RULES.trendSlow);
  const i = closes.length - 1;
  if (f[i] > s[i] && f[i] > f[i - 1]) return 1;
  if (f[i] < s[i] && f[i] < f[i - 1]) return -1;
  return 0;
}

/**
 * The signal on the last closed 5-minute bar, or why there's none. Closed bars only (closedBars), oldest first.
 * The spread is Vantage's, in price.
 */
export function eaSignal(m5: Bar[], m15: Bar[], spread: number): EaSignal | { skip: string } {
  const R = EA_RULES;
  if (m5.length < Math.max(R.channelBars + 3, 60)) return { skip: "not enough 5-minute bars" };
  const trend = trendOf(m15);
  if (!trend) return { skip: "no clear 15-minute trend" };
  const atr = atrSeries(m5, R.atrPeriod)[m5.length - 1];
  if (!(atr > 0)) return { skip: "no ATR" };
  if (!(spread > 0)) return { skip: "spread unknown" };
  if (atr < R.minAtrSpreads * spread) return { skip: "the move is too small for the spread" };
  const closes = m5.map((b) => b.c);
  const ema = emaSeries(closes, R.emaPeriod);
  const rsi = rsiSeries(closes, R.rsiPeriod);
  const n = m5.length;
  const b1 = m5[n - 1];
  const b2 = m5[n - 2];
  const range = b1.h - b1.l;
  if (!(range > 0)) return { skip: "flat bar" };
  const body = Math.abs(b1.c - b1.o);
  const r1 = rsi[n - 1];
  const sig = (direction: Side, setup: EaSetup): EaSignal => ({
    direction,
    setup,
    atr,
    barT: b1.t,
  });

  // Squeeze breakout: a strong candle closing out of a tight channel, momentum not exhausted.
  const ch = m5.slice(n - 1 - R.channelBars, n - 1);
  const hi = Math.max(...ch.map((b) => b.h));
  const lo = Math.min(...ch.map((b) => b.l));
  const squeeze = hi - lo <= R.squeezeAtr * atr;
  const strong = body >= R.breakBody * range && range >= R.breakRangeAtr * atr;
  if (squeeze && strong) {
    if (trend > 0 && b1.c > hi && b1.c > b1.o && r1 >= R.rsiBuyMin && r1 <= R.rsiExhaust)
      return sig("BUY", "breakout");
    if (trend < 0 && b1.c < lo && b1.c < b1.o && r1 <= R.rsiSellMax && r1 >= 100 - R.rsiExhaust)
      return sig("SELL", "breakout");
  }
  // Pullback: the bar before touched the EMA, this one closed back through it and the bar before.
  const near = R.pullbackAtr * atr;
  const e1 = ema[n - 1];
  const e2 = ema[n - 2];
  if (
    trend > 0 &&
    b2.l <= e2 + near &&
    b2.c > e2 - near &&
    b1.c > b1.o &&
    b1.c > b2.h &&
    b1.c > e1 &&
    r1 > 50 &&
    r1 <= R.rsiExhaust
  )
    return sig("BUY", "pullback");
  if (
    trend < 0 &&
    b2.h >= e2 - near &&
    b2.c < e2 + near &&
    b1.c < b1.o &&
    b1.c < b2.l &&
    b1.c < e1 &&
    r1 < 50 &&
    r1 >= 100 - R.rsiExhaust
  )
    return sig("SELL", "pullback");
  return { skip: "no setup" };
}

/** A signal is good from its bar's close for the first EA_RULES.entryWindowPct of the next bar. */
export function entryWindowOpen(barT: number, now: number, frameMs = EA_FRAME_MS): boolean {
  const closeAt = barT + frameMs;
  return now >= closeAt && now - closeAt <= (frameMs * EA_RULES.entryWindowPct) / 100;
}

/** Whether the spread is spiking: over EA_RULES.spikeMult times its running average. */
export function spreadSpiking(spread: number, avg: number | null | undefined): boolean {
  return !!avg && avg > 0 && spread > EA_RULES.spikeMult * avg;
}

/** The running average of the spread (about the last 100 readings). */
export function nextSpreadAvg(avg: number | null | undefined, spread: number): number {
  return avg && avg > 0 ? avg + (spread - avg) * 0.01 : spread;
}

export type EaLevels = { entry: number; stop: number; tp: number; risk: number };

/**
 * Entry, stop and take profit for a signal at Vantage's price now: a buy enters on the ask, a sell on the bid; the
 * stop is 1.2 ATR away (1R) and the take profit EA_RULES.tpR beyond, so both are after the spread. Null when the
 * target would be under EA_RULES.minTpSpreads spreads. Pure.
 */
export function eaLevels(
  sig: Pick<EaSignal, "direction" | "atr">,
  q: { bid: number; ask: number },
  dp = 2,
): EaLevels | null {
  const spread = q.ask - q.bid;
  if (!(spread >= 0) || !(sig.atr > 0)) return null;
  const risk = EA_RULES.slAtr * sig.atr;
  if (EA_RULES.tpR * risk < EA_RULES.minTpSpreads * spread) return null;
  const side = sig.direction === "BUY" ? 1 : -1;
  const entry = sig.direction === "BUY" ? q.ask : q.bid;
  const r = (v: number) => Math.round(v * 10 ** dp) / 10 ** dp;
  return {
    entry: r(entry),
    stop: r(entry - side * risk),
    tp: r(entry + side * EA_RULES.tpR * risk),
    risk,
  };
}

export type EaOpenTrade = {
  direction: Side;
  entry: number;
  stop: number;
  risk: number;
  openedAt: number;
};
export type EaAction = { close: string } | { stop: number } | null;

/**
 * What to do with an open EA trade now: close it (early cut, time stop) or move its stop (breakeven, ATR trail), or
 * nothing. The bars and EMA are the last closed 5-minute bar's. The stop only ever moves forward, by at least 5% of
 * 1R, and never during a spread spike. Pure.
 */
export function eaManage(
  t: EaOpenTrade,
  q: { bid: number; ask: number },
  bar: { close: number; ema: number; atr: number },
  now: number,
  spiking = false,
): EaAction {
  const R = EA_RULES;
  if (!(t.risk > 0)) return null;
  const buy = t.direction === "BUY";
  const px = buy ? q.bid : q.ask;
  const inR = (buy ? px - t.entry : t.entry - px) / t.risk;
  const bars = Math.floor((now - t.openedAt) / EA_FRAME_MS);
  const trendLost = buy ? bar.close < bar.ema : bar.close > bar.ema;
  if (bars >= R.earlyCutBars && inR <= -R.earlyCutR && trendLost) return { close: "early cut" };
  if (R.maxBars > 0 && bars >= R.maxBars && inR < R.timeStopR) return { close: "time stop" };
  if (spiking) return null;
  let next = t.stop;
  const better = (a: number, b: number) => (buy ? a > b : a < b);
  if (inR >= R.beTriggerR) {
    const be = t.entry + (buy ? 1 : -1) * R.beLockR * t.risk;
    if (better(be, next)) next = be;
  }
  if (inR >= R.trailStartR && bar.atr > 0) {
    const tr = buy ? q.bid - R.trailAtr * bar.atr : q.ask + R.trailAtr * bar.atr;
    if (better(tr, next)) next = tr;
  }
  if (next === t.stop) return null;
  if (Math.abs(next - t.stop) < 0.05 * t.risk) return null;
  // Never at or through the price it's protecting.
  if (buy ? next >= q.bid : next <= q.ask) return null;
  return { stop: next };
}

/** 1R of an EA trade from its setup key (market|direction|entry|stop, the plan's own levels). */
export function riskFromSetupKey(key: string | null | undefined): number | null {
  const p = String(key ?? "").split("|");
  const d = Math.abs(Number(p[2]) - Number(p[3]));
  return p.length >= 4 && d > 0 ? d : null;
}

export type EaRow = {
  status: string;
  profit: number | null;
  created_at: string;
  opened_at: string | null;
  closed_at: string | null;
};

/**
 * Whether EA MODE may open another trade now, from its own trades: open at once, trades today (UTC), the losing
 * streak pause, a bar's cooldown after a loss and the day's loss stop (a share of the balance). Null = go. Pure.
 */
export function eaGate(rows: EaRow[], balance: number | null, now: number): string | null {
  const R = EA_RULES;
  const open = rows.filter((r) => r.status === "open" || r.status === "pending").length;
  if (open >= R.maxOpen) return `${R.maxOpen} EA trades already open`;
  const day = now - (now % 86_400_000);
  const today = rows.filter((r) => Date.parse(r.created_at) >= day && r.status !== "failed");
  if (today.length >= R.maxPerDay) return `${R.maxPerDay} EA trades today`;
  const closed = rows
    .filter((r) => r.status === "closed" && r.closed_at && Number.isFinite(Number(r.profit)))
    .sort((a, b) => Date.parse(b.closed_at as string) - Date.parse(a.closed_at as string));
  const last = closed[0];
  if (last && Number(last.profit) < 0) {
    const at = Date.parse(last.closed_at as string);
    if (now - at < R.cooldownBars * EA_FRAME_MS) return "cooling down after a loss";
    let streak = 0;
    for (const r of closed) {
      if (Number(r.profit) < 0) streak++;
      else break;
    }
    if (streak >= R.lossStreak && now - at < R.pauseMin * 60_000)
      return `${streak} losses in a row, pausing ${R.pauseMin} min`;
  }
  const dayPnl = closed
    .filter((r) => Date.parse(r.closed_at as string) >= day)
    .reduce((a, r) => a + Number(r.profit), 0);
  if (balance && balance > 0 && dayPnl <= -(balance * R.dailyLossPct) / 100)
    return `the day's EA loss reached ${R.dailyLossPct}% of the balance`;
  return null;
}

/** The switches EA MODE turns off, kept so switching it off puts them back. */
export type EaPrev = Pick<
  CopySettings,
  "hft" | "flood" | "aimLow" | "bank10" | "metaTradeSl" | "holdMin"
>;
const EA_PREV_KEYS = ["hft", "flood", "aimLow", "bank10", "metaTradeSl", "holdMin"] as const;

/**
 * EA MODE on or off on the copy card. On: every other strategy switch goes off (HFT, flood, Aim low, banking every
 * 10 minutes, the Meta trade SL and the hold time) and is remembered. Off: they're put back as they were. Pure.
 */
export function eaSwitch(current: CopySettings, on: boolean): CopySettings {
  if (on) {
    if (current.eaMode) return current;
    const prev: EaPrev = {};
    for (const k of EA_PREV_KEYS)
      if (current[k] !== undefined) (prev as Record<string, unknown>)[k] = current[k];
    return {
      ...current,
      eaMode: true,
      eaPrev: prev,
      hft: false,
      flood: false,
      aimLow: false,
      bank10: false,
      metaTradeSl: false,
      holdMin: 0,
    };
  }
  if (!current.eaMode) return current;
  const next: CopySettings = { ...current, eaMode: false };
  for (const k of EA_PREV_KEYS) delete next[k];
  Object.assign(next, current.eaPrev ?? {});
  delete next.eaPrev;
  return next;
}

/** In EA MODE only EA trades go on the Boss's account; EA trades only while it's on. Pure. */
export function eaAllows(
  eaMode: boolean,
  feeds: Record<string, unknown> | null | undefined,
): string | null {
  const isEa = !!feeds?.ea;
  if (eaMode && !isEa) return "EA MODE is on (only its own trades)";
  if (!eaMode && isEa) return "EA MODE is off";
  return null;
}
