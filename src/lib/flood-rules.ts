// Flood mode's rules (the Boss, 2026-12-01: "opens 10 trades at a time and replaces any closed trades
// with open trades and all trades have much tighter tp and sl. Always analyse current 1minute or shorter
// time frame when generating flood signals. Merge this feature into HFT mode. So hft does its current
// rules and the remaining slots out of 10 get filled with flood rules."). Pure.

/** Flood signals read the 1-minute chart (the shortest the engine has). */
export const FLOOD_FRAME = "1m" as const;
/** A flood trade's stop is this share of the engine's stop distance (never under two spreads at Vantage). */
export const FLOOD_STOP_SHARE = 0.5;
/** A flood trade takes profit at this many dollars after the spread (the quick scalp). */
export const FLOOD_TP_USD = 2;
/**
 * A ranging chart's flood trade (the Boss, 2026-12-07, with a BTC 1-minute screenshot: stop $1.76, take profit
 * $2.15 on 0.01 lot): take profit at FLOOD_RANGE_USD_PER_001 dollars after the spread for every 0.01 lot, and a
 * stop about as far (FLOOD_RANGE_STOP_SHARE of that move), so the two sit close together like in the picture.
 */
export const FLOOD_RANGE_USD_PER_001 = 2;
export const FLOOD_RANGE_STOP_SHARE = 0.85;
/** The take profit's move must be at least this many spreads, or the trade isn't worth the spread. */
export const FLOOD_RANGE_MIN_SPREADS = 3;

/** The dollars a ranging flood trade aims for on this lot: $2 per 0.01 lot. Pure. */
export function rangeFloodUsd(lot: number): number {
  return Number(((FLOOD_RANGE_USD_PER_001 * lot) / 0.01).toFixed(2));
}

/**
 * A ranging flood trade's stop distance from the take profit's move (entry to take profit, spread included),
 * or null when the spread eats too much of it. Pure.
 */
export function rangeFloodStop(tpMove: number, spread: number): number | null {
  if (!(tpMove > 0)) return null;
  if (spread > 0 && tpMove < FLOOD_RANGE_MIN_SPREADS * spread) return null;
  return tpMove * FLOOD_RANGE_STOP_SHARE;
}

/**
 * The range on a 1-minute chart (the Boss, 2026-12-07: "Sometimes the range changes so make the tp and sl
 * appropriate"): the highest high and lowest low of the last RANGE_CANDLES closed candles, when price has
 * touched both edges at least twice and hasn't trended through the box. Null when it isn't ranging. Pure.
 */
export const RANGE_CANDLES = 60;
export type RangeBox = { top: number; bottom: number; height: number };
export function rangeBox(
  cs: { h: number; l: number; c: number }[],
  n = RANGE_CANDLES,
): RangeBox | null {
  const box = cs.slice(-n);
  if (box.length < n) return null;
  const top = Math.max(...box.map((c) => c.h));
  const bottom = Math.min(...box.map((c) => c.l));
  const height = top - bottom;
  if (!(height > 0)) return null;
  // Touches: separate visits to the top and bottom fifth of the box.
  const visits = (near: (c: { h: number; l: number }) => boolean) => {
    let n = 0;
    let inside = false;
    for (const c of box) {
      const at = near(c);
      if (at && !inside) n++;
      inside = at;
    }
    return n;
  };
  const tops = visits((c) => c.h >= top - 0.2 * height);
  const bottoms = visits((c) => c.l <= bottom + 0.2 * height);
  const drift = Math.abs(box[box.length - 1].c - box[0].c);
  if (tops < 2 || bottoms < 2 || drift > 0.6 * height) return null;
  return { top, bottom, height };
}

/**
 * Flood's grid on a range (the Boss, 2026-12-07: "when in flood mode just add loads in both direction at tops
 * and bottoms of range"): GRID_LAYERS sell limits just under the top and buy limits just over the bottom, each
 * with a stop GRID_STOP_OUT of the height outside the range and a take profit GRID_TP of the height back
 * towards the middle, so the levels grow and shrink with the range. Only limits on the right side of the price
 * (sells above, buys below) and only when the take profit's move is at least FLOOD_RANGE_MIN_SPREADS spreads. Pure.
 */
export const GRID_LAYERS = 3;
/** The markets flood lays a grid on (the uncapped ones, one candle read each a minute). */
export const GRID_MARKETS = ["BTCUSD", "XAUUSD"];
/** A grid order's confidence: at the account's floor (a rule, not a chart read). */
export const GRID_CONFIDENCE = 70;
export const GRID_DEPTHS = [0.05, 0.15, 0.25] as const;
export const GRID_STOP_OUT = 0.2;
export const GRID_TP = 0.4;
export type GridOrder = { direction: "BUY" | "SELL"; entry: number; stop: number; tp: number };
export function rangeGrid(box: RangeBox, price: number, spread: number, dp: number): GridOrder[] {
  const r = (x: number) => Number(x.toFixed(dp));
  const h = box.height;
  if (!(GRID_TP * h >= FLOOD_RANGE_MIN_SPREADS * Math.max(spread, 0))) return [];
  const out: GridOrder[] = [];
  for (const d of GRID_DEPTHS.slice(0, GRID_LAYERS)) {
    const sell = box.top - d * h;
    if (sell > price + spread)
      out.push({
        direction: "SELL",
        entry: r(sell),
        stop: r(box.top + GRID_STOP_OUT * h),
        tp: r(sell - GRID_TP * h),
      });
    const buy = box.bottom + d * h;
    if (buy < price - spread)
      out.push({
        direction: "BUY",
        entry: r(buy),
        stop: r(box.bottom - GRID_STOP_OUT * h),
        tp: r(buy + GRID_TP * h),
      });
  }
  return out;
}

/* ── Flood quality (the Boss, 2026-12-09: "How would you increase the frequency of winning trades… do all") ──
 * Seven days of flood results: gold won 30% at night and 27% in New York (−$424 of −$525), and in London both
 * markets won over half their trades but lost money because the average loss was bigger than the average win. */

/** Gold flood only in London and the London–New York overlap (07:00–16:00 UTC). Other markets any time. Pure. */
export const FLOOD_GOLD_UTC = { from: 7, to: 16 } as const;
export function floodHoursOk(market: string, now = Date.now()): boolean {
  if (!market.startsWith("XAU")) return true;
  const h = new Date(now).getUTCHours();
  return h >= FLOOD_GOLD_UTC.from && h < FLOOD_GOLD_UTC.to;
}

/** A spread wider than this means a flood trade starts too far behind (gold's is usually about 0.47–0.52). */
export const FLOOD_MAX_SPREAD: Record<string, number> = { XAUUSD: 0.6, BTCUSD: 25 };
export function floodSpreadOk(market: string, spread: number | null | undefined): boolean {
  const max = FLOOD_MAX_SPREAD[market];
  return !max || !(Number(spread) > max);
}

/**
 * The bigger picture agrees (LuxAlgo-style confluence): when the 15-minute chart is a clean trend, flood only
 * trades its way. Mixed or choppy 15 minutes: both ways (a range). Unknown: allowed. Pure.
 */
export function trendAllows(
  direction: "BUY" | "SELL",
  htf: { direction: "BUY" | "SELL"; quality: string } | null | undefined,
): boolean {
  return !htf || htf.quality !== "Clean" || htf.direction === direction;
}

/**
 * Flood's own record per market and session (real results after the spread, from mt5_trades): a market-session
 * that lost money on both its older 70% and its newest 30% of at least FLOOD_REC_MIN trades in FLOOD_REC_DAYS is
 * switched off for flood, the same "holds on unseen data" rule as the signal plan's market records. Pure.
 */
export const FLOOD_REC_DAYS = 14;
export const FLOOD_REC_MIN = 25;
export type FloodResult = {
  market: string;
  opened_at: string | null;
  profit: number | null;
  closed_at?: string | null;
  direction?: string | null;
};
/** The columns every flood-record read selects (the trade gate and flood fill share one cache key). */
export const FLOOD_RECORD_COLS =
  "market, direction, opened_at, closed_at, profit, strategy, fib_zone";
/** Before the fib_zone column (migration 20261221090000) exists. */
export const FLOOD_RECORD_COLS_NO_FIB = "market, direction, opened_at, closed_at, profit, strategy";
export const FLOOD_RECORD_COLS_OLD = "market, direction, opened_at, closed_at, profit";
export function floodSessionOff(
  rows: FloodResult[],
  market: string,
  session: (ms: number) => string,
  now = Date.now(),
): boolean {
  const here = session(now);
  const mine = rows
    .filter((r) => r.market === market && r.opened_at && Number.isFinite(Number(r.profit)))
    .filter((r) => session(Date.parse(r.opened_at as string)) === here)
    .sort((a, b) => Date.parse(a.opened_at as string) - Date.parse(b.opened_at as string));
  if (mine.length < FLOOD_REC_MIN) return false;
  const cut = Math.floor(mine.length * 0.7);
  const avg = (xs: FloodResult[]) => xs.reduce((a, r) => a + Number(r.profit), 0) / xs.length;
  return avg(mine.slice(0, cut)) < 0 && avg(mine.slice(cut)) < 0;
}

/**
 * The Boss's own bench (2026-12-29: "Bench XAUJPY, it keeps losing"): these markets open no trades at all, from any
 * strategy, with no test trades, until the Boss brings them back. Gold in yen lost about $273 over its
 * last 30 days (27 trades). Its results stay stored (never deleted).
 */
export const BOSS_BENCHED: ReadonlySet<string> = new Set(["XAUJPY"]);
export function bossBenched(market: string): boolean {
  return BOSS_BENCHED.has(market.toUpperCase());
}

/**
 * Keep learning, keep changing (the Boss, 2026-12-10: "Always change up strat to avoid loosing, constantly learn and
 * keep self improving"). A market that loses on its own record (at least BENCH_MIN of its last trades in
 * FLOOD_REC_DAYS, losing money AND winning under BENCH_WIN of them) goes on the bench: its trades stop and the
 * other markets carry on, so frequency moves to what's working. A benched market is never shut for good: one trade
 * is let through every PROBATION_HOURS as a test, and the newest results decide, so it comes back as soon as it
 * wins again. The same probation lets a losing session (floodSessionOff) test itself. Pure.
 *
 * Losing money while winning often counts too (the Boss, 2026-12-20: "I just had 7 losses in a row. Learn from it").
 * The grid won about half its trades but its losses were twice its wins, so the win-rate test never benched it. Now
 * a record losing money is benched when it wins under BENCH_WIN of its trades OR its wins pay under BENCH_PF of its
 * losses (profit factor). Replayed on the account's last 21 days of HFT trades (983, -$858): the old rule held back
 * 110 trades worth -$146, this one 500 worth -$300; every trade it newly holds back was a net loser.
 */
export const BENCH_MIN = 8;
export const BENCH_LAST = 20;
export const BENCH_WIN = 0.4;
export const BENCH_PF = 0.9;
export const PROBATION_HOURS = 4;
export function marketBenched(
  rows: FloodResult[],
  market: string,
  last = BENCH_LAST,
  min = BENCH_MIN,
): boolean {
  const mine = rows
    .filter((r) => r.market === market && r.opened_at && Number.isFinite(Number(r.profit)))
    .sort((a, b) => Date.parse(b.opened_at as string) - Date.parse(a.opened_at as string))
    .slice(0, last);
  if (mine.length < min) return false;
  const pnl = mine.reduce((a, r) => a + Number(r.profit), 0);
  const wins = mine.filter((r) => Number(r.profit) > 0).length / mine.length;
  const won = mine.reduce((a, r) => a + Math.max(0, Number(r.profit)), 0);
  const lost = mine.reduce((a, r) => a + Math.max(0, -Number(r.profit)), 0);
  return pnl < 0 && (wins < BENCH_WIN || (lost > 0 && won / lost < BENCH_PF));
}

/**
 * Each side judged on its own, and quicker (the Boss, 2026-12-20: "Tweak the hft n flood so they counter balance the
 * losses"). Gold buys lost $371 in 21 days while gold sells nearly broke even, but the market's record mixed both,
 * so the losing side kept trading. A market is benched on its last QUICK_LAST trades (at least QUICK_MIN), and a
 * side (buy or sell) on that side's own last QUICK_LAST, by marketBenched's rule, with the usual test trade.
 * Replayed on the 21 days of HFT/flood trades with the hour and strategy benches beside it: -$596 became -$375
 * (the first 10 days -$263 to -$41; the newest 10 about the same, -$333 to -$334). Making lots bigger on what's
 * winning was tried too and lost more (winning runs didn't last), and so did closing losers early at a fixed
 * dollar loss (bitcoin's 1-minute candles: a $15 cut per 0.05 lot turned -$4 into -$191). Pure.
 */
export const QUICK_LAST = 10;
export const QUICK_MIN = 5;
export function sideBenched(rows: FloodResult[], market: string, direction: string): boolean {
  return (
    marketBenched(rows, market, QUICK_LAST, QUICK_MIN) ||
    marketBenched(
      rows.filter((r) => r.direction === direction),
      market,
      QUICK_LAST,
      QUICK_MIN,
    )
  );
}

/**
 * A losing streak pauses (the Boss, 2026-12-20, after 7 losses in a row): when the last STREAK_LOSSES trades all
 * lost and the newest closed under STREAK_PAUSE_MIN minutes ago, no new trade of that record for now. Replayed on
 * 21 days of every strategy's trades: it held back 11 trades, all losers (-$12.73). Pure.
 */
export const STREAK_LOSSES = 4;
export const STREAK_PAUSE_MIN = 120;
export function streakPaused(rows: FloodResult[], market: string, now = Date.now()): boolean {
  const mine = rows
    .filter((r) => r.market === market && r.opened_at && Number.isFinite(Number(r.profit)))
    .sort((a, b) => Date.parse(b.opened_at as string) - Date.parse(a.opened_at as string))
    .slice(0, STREAK_LOSSES);
  if (mine.length < STREAK_LOSSES || mine.some((r) => Number(r.profit) >= 0)) return false;
  const last = Math.max(...mine.map((r) => Date.parse(r.closed_at ?? "") || 0));
  return last > 0 && now - last < STREAK_PAUSE_MIN * 60_000;
}
/**
 * The bench by hour (the Boss, 2026-12-10: "All", for "bench by hour, not just by session"). The account's 14 days
 * showed hours inside one session far apart: gold won 19-25% at 19-20 UTC and 36-40% at 11 and 14, but 53-71% at
 * 12, 13 and 15. So a market's trades opened in this UTC hour are judged on their own, by marketBenched's rule, and
 * probation lets a test trade through. Pure.
 */
export function hourBenched(rows: FloodResult[], market: string, now = Date.now()): boolean {
  const h = new Date(now).getUTCHours();
  return marketBenched(
    rows.filter((r) => r.opened_at && new Date(r.opened_at).getUTCHours() === h),
    market,
  );
}
/** Whether a benched market or session may take its test trade now (none of its trades in the last few hours). */
export function probationDue(lastOpenedMs: number | null, now = Date.now()): boolean {
  return lastOpenedMs == null || now - lastOpenedMs >= PROBATION_HOURS * 3_600_000;
}

/**
 * The flood trail (the Boss, 2026-12-10: "we can use trail sl from when order gets clear of spread"): once a trade
 * is clear of the spread (up FLOOD_TRAIL_START spreads), its stop locks FLOOD_TRAIL_KEEP of the gain and follows
 * it, only ever forward. The first lock is TRAIL_PROFIT_SPREADS-like: 1.2 spreads, so a stop-out is a profit after
 * the spread. Returns the new stop, or null when it isn't time or wouldn't move the stop forward. Pure.
 */
/**
 * Bank profit before it turns back (the Boss, 2026-12-20: "try and realise profits before they go back into loss.
 * Even if we make pennies just re enter again if need be"). Replayed on 21 days of the account's bitcoin HFT trades
 * with 1-minute candles: starting the lock earlier than 2 spreads lost more (the wiggle closed trades that went on to
 * win), but keeping 80% of the gain instead of 50% did better in both halves (+$32 and +$28 against the old rule).
 * A trade closed in profit no longer counts towards the 2-in-10-minutes stacking limit, so it can re-enter.
 */
export const FLOOD_TRAIL_START = 2.0;
export const FLOOD_TRAIL_KEEP = 0.8;
export function floodTrailStop(
  t: { direction: "BUY" | "SELL"; entry: number; stop: number },
  price: number,
  spread: number,
): number | null {
  const side = t.direction === "BUY" ? 1 : -1;
  const sp = Math.max(0, spread || 0);
  if (!Number.isFinite(price) || !(sp > 0)) return null;
  const gain = (price - t.entry) * side;
  if (gain < FLOOD_TRAIL_START * sp) return null;
  const next = t.entry + side * FLOOD_TRAIL_KEEP * gain;
  // Only forward, and by more than a hair (no broker call for every tick).
  if ((next - t.stop) * side <= sp * 0.1) return null;
  return next;
}

/**
 * Break-even (so losers become small or free): once a flood trade is up by its stop distance, its stop moves to
 * the entry plus the spread (a buy closes on the bid, a sell on the ask). Null when it isn't time, or the stop is
 * already at or past the entry. Pure.
 */
export function breakEvenStop(
  t: { direction: "BUY" | "SELL"; entry: number; stop: number },
  price: number,
  spread: number,
): number | null {
  const side = t.direction === "BUY" ? 1 : -1;
  const risk = (t.entry - t.stop) * side;
  if (!(risk > 0) || !Number.isFinite(price)) return null;
  if ((price - t.entry) * side < risk) return null;
  return t.entry + side * Math.max(0, spread || 0);
}

/** The confidence a flood signal needs (the same floor as every trade on the account). */
export const FLOOD_MIN_CONFIDENCE = 70;

type Plan = {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  targets: number[];
  confidencePct: number;
  market?: string;
  entryType?: string;
};

/**
 * Bitcoin flood trades, tighter (the Boss, 2026-12-07: "increase frequency of trades while on HFT and flood.
 * Tighter trade entries and TP"; he chose bitcoin only). From the 7 days before: bitcoin flood made +$58 over 217
 * trades with its take profit ~58 spreads away, while 450 of its limit orders were cancelled unfilled. So a bitcoin
 * limit waits half as far from the price (more fill), and its stop and take profit are 0.3 of the engine's stop
 * (~35 spreads instead of ~58), never under BTC_FLOOD.minDist dollars (about 6 spreads of ~$17). At the broker the
 * take profit is the closer of the Aim low dollar target and the first target (closerTp), never closer than the stop. Gold and forex
 * keep their levels: gold's take profit is already ~11 spreads and lost $500 that week.
 */
export const BTC_FLOOD = { entryShare: 0.5, stopShare: 0.3, minDist: 100 } as const;

/** The take profit nearer the entry (on the profit side); a missing one falls back to the other. Pure. */
export function closerTp(entry: number, direction: "BUY" | "SELL", a: number, b: number): number {
  const side = direction === "BUY" ? 1 : -1;
  const ok = (t: number) => Number.isFinite(t) && side * (t - entry) > 0;
  if (!ok(b)) return a;
  if (!ok(a)) return b;
  return side * (a - b) <= 0 ? a : b;
}

/** How many flood slots are free: the room left under the cap after the trades already open or waiting. */
export function floodSlots(open: number, max: number): number {
  return Math.max(0, max - Math.max(0, open));
}

/** The plan with flood's tighter levels: half the stop, targets at 1R, 2R and 3R of that stop. */
export function floodLevels<T extends Plan>(plan: T, dp: number, price?: number): T {
  const sign = plan.direction === "BUY" ? 1 : -1;
  const btc = plan.market?.startsWith("BTC") ?? false;
  let entry = plan.entry;
  // Bitcoin's limit waits closer to the price: only a limit on the right side (a buy below, a sell above) moves.
  if (
    btc &&
    plan.entryType === "limit" &&
    price !== undefined &&
    Number.isFinite(price) &&
    sign * (price - entry) > 0
  ) {
    entry = Number((price + (entry - price) * BTC_FLOOD.entryShare).toFixed(dp));
  }
  const dist = Math.abs(plan.entry - plan.stop);
  const r = btc ? Math.max(dist * BTC_FLOOD.stopShare, BTC_FLOOD.minDist) : dist * FLOOD_STOP_SHARE;
  const at = (k: number) => Number((entry + sign * k * r).toFixed(dp));
  return { ...plan, entry, stop: at(-1), targets: [at(1), at(2), at(3)] };
}

/** The card with flood's levels: the stop and take profit lines replaced, the timeframe line marked 🌊. */
export function floodCard(reply: string, plan: Plan, dp: number): string {
  return reply
    .split("\n")
    .map((l) => {
      if (l.startsWith("🛑")) return `🛑 My stop loss will be ${plan.stop.toFixed(dp)}`;
      if (l.startsWith("🎯")) return `🎯 I'll take profit at ${plan.targets[0].toFixed(dp)}`;
      if (l.startsWith("⏱")) return `${l} · 🌊 Flood`;
      return l;
    })
    .join("\n");
}

/** The strongest signals first, real trades only, at or over the floor. */
export function floodPicks<S extends { plan?: Plan & { feeds?: Record<string, unknown> } }>(
  built: (S | null)[],
): S[] {
  return built
    .filter((s): s is S =>
      Boolean(s?.plan && !s.plan.feeds?.bias && s.plan.confidencePct >= FLOOD_MIN_CONFIDENCE),
    )
    .sort((a, b) => b.plan!.confidencePct - a.plan!.confidencePct);
}

/**
 * Limit orders waiting at the broker, on top of the open trades. First rule (the Boss, 2026-12-01):
 * "upto additional 5 limit orders". Then 5 per pair with a total by balance (5/10/20). Now (the Boss,
 * 2026-12-02): "2 for each pair max and no max for total positions allowed to be placed. So it could
 * potentially be 2 for each pair from the ones I got on my list." So: LIMIT_ORDERS_PER_PAIR per
 * market and no total cap (limitOrdersMax is unlimited).
 */
export const LIMIT_ORDERS_PER_PAIR = 2;
/** Markets with no per-pair cap (the Boss, 2026-12-02: "remove limit of 2 for BTC and gold"). */
export const UNCAPPED_MARKETS = new Set(["BTCUSD", "XAUUSD"]);
/** How many limit orders one market may have waiting. Pure. */
export function limitOrdersPerPair(market: string): number {
  return UNCAPPED_MARKETS.has(market) ? Number.POSITIVE_INFINITY : LIMIT_ORDERS_PER_PAIR;
}

/** How many limit orders may wait at once in all: no cap since 2026-12-02 (only 2 per pair). Pure. */
export function limitOrdersMax(_balance?: number | null): number {
  return Number.POSITIVE_INFINITY;
}

export type BookOrder = { id: string; market: string; confidence: number; direction?: string };

const weakestOf = (orders: BookOrder[]) =>
  [...orders].sort((a, b) => a.confidence - b.confidence)[0];

/**
 * Whether a new limit order goes in the book: at most LIMIT_ORDERS_PER_PAIR on one market and `max`
 * in all (limitOrdersMax of the balance). When either is full, a stronger signal takes the place of
 * the weakest one (that market's when the pair is full, else the weakest in the book). Pure.
 */
export function limitBookChoice(
  book: BookOrder[],
  market: string,
  confidence: number,
  max = 5,
  /** The new order's side: the per-pair slots count per side, so a market holds buys and sells at once. */
  direction?: string,
): { place: boolean; replace?: string; why?: string } {
  const same = book.filter(
    (o) => o.market === market && (!direction || !o.direction || o.direction === direction),
  );
  const perPair = limitOrdersPerPair(market);
  if (same.length >= perPair) {
    const weakest = weakestOf(same);
    return confidence > weakest.confidence
      ? { place: true, replace: weakest.id }
      : {
          place: false,
          why: `${perPair} limit orders already waiting on ${market}, all as strong or stronger`,
        };
  }
  if (book.length < max) return { place: true };
  const weakest = weakestOf(book);
  return confidence > weakest.confidence
    ? { place: true, replace: weakest.id }
    : {
        place: false,
        why: `${max} limit orders already waiting, all as strong or stronger`,
      };
}

/** Limit orders on one market and side keep at least this share of the stop distance apart. */
export const STACK_GAP_OF_STOP = 1;
/**
 * At most this many limit orders wait on one market and side (the Boss's 2026-12-03 screenshots: about ten
 * gold buy limits a few points apart filled together and all stopped out, twice in an hour).
 */
export const PENDING_PER_SIDE = 3;

/**
 * Only add to a market when what's already there is winning (the Boss, 2026-12-02: "tweak according to u",
 * after nine gold buys stopped out together for -$45 and BTC sells added at worse prices for -$25). A new
 * trade on a market and side must sit at least one spread better than every trade already open there
 * (sells lower, buys higher), no closer than STACK_GAP_OF_STOP of its stop (a whole stop, was a quarter,
 * the Boss, 2026-12-03) to a limit order already waiting there, and at most PENDING_PER_SIDE wait at once. Pure. Null when it may go in, otherwise why not.
 */
export function stackBlock(
  next: { market: string; direction: "BUY" | "SELL"; entry: number },
  same: { status: string; entry: number }[],
  spread: number,
  stopDistance: number,
  /** A grid order's own spacing (rangeGrid layers sit closer than a whole stop); default a whole stop. */
  gap = STACK_GAP_OF_STOP * stopDistance,
): string | null {
  const side = next.direction === "BUY" ? 1 : -1;
  const label = `${next.market} ${next.direction === "BUY" ? "buys" : "sells"}`;
  if (same.filter((t) => t.status === "pending").length >= PENDING_PER_SIDE)
    return `${PENDING_PER_SIDE} ${label.slice(0, -1)} orders already wait`;
  for (const t of same) {
    if (!(t.entry > 0)) continue;
    if (t.status === "open" && side * (next.entry - t.entry) < spread)
      return `the open ${label} aren't in profit at this price (no adding to a losing trade)`;
    if (t.status === "pending" && Math.abs(next.entry - t.entry) < gap)
      return `a ${label.slice(0, -1)} order already waits near this price`;
  }
  return null;
}

/**
 * The waiting orders to cancel so no market and side holds more than PENDING_PER_SIDE (the Boss's 2026-12-05
 * screenshot: about 70 BTC sell limits a few points apart). Each side keeps its strongest, then oldest. Pure.
 */
export function trimPendingBook<
  T extends {
    id: string;
    market: string;
    direction: string;
    confidence: number;
    createdAt: string;
  },
>(pending: T[], perSide = PENDING_PER_SIDE): T[] {
  const sides = new Map<string, T[]>();
  for (const o of pending) {
    const k = `${o.market}|${o.direction}`;
    sides.set(k, [...(sides.get(k) ?? []), o]);
  }
  const extra: T[] = [];
  for (const list of sides.values()) {
    const ranked = [...list].sort(
      (a, b) => b.confidence - a.confidence || Date.parse(a.createdAt) - Date.parse(b.createdAt),
    );
    extra.push(...ranked.slice(perSide));
  }
  return extra;
}

/**
 * Both sides of a market (the Boss, 2026-12-05: "buy and sell limits on both sides of a market"): the mirror of a
 * waiting order on the other side of the price, the same distance away, with the same stop and target distances
 * (a buy limit 3 below gives a sell limit 3 above). Null when the price or the entry is missing. Pure.
 */
export function mirrorLimit<
  P extends {
    direction: "BUY" | "SELL";
    entry: number;
    stop: number;
    targets: [number, number, number];
    decimals: number;
    feeds?: Record<string, unknown>;
  },
>(plan: P, price: number): P | null {
  const dist = Math.abs(plan.entry - price);
  if (!(dist > 0) || !Number.isFinite(price)) return null;
  const dp = Math.max(0, Math.min(8, plan.decimals));
  const r = (n: number) => Number(n.toFixed(dp));
  const below = plan.entry < price;
  const entry = r(below ? price + dist : price - dist);
  const direction = plan.direction === "BUY" ? "SELL" : "BUY";
  const side = direction === "BUY" ? 1 : -1;
  const stopDist = Math.abs(plan.entry - plan.stop);
  const targets = plan.targets.map((t) => r(entry + side * Math.abs(t - plan.entry))) as [
    number,
    number,
    number,
  ];
  return {
    ...plan,
    direction,
    entry,
    stop: r(entry - side * stopDist),
    targets,
    feeds: { ...(plan.feeds ?? {}), mirror: true },
  };
}

/**
 * News pause (2026-12-10, from the record: in the 24 hours to 10 Dec gold flood made +$48 outside news and lost $54
 * in the hour after the Fed and $55 in the two hours after US CPI). From FLOOD_NEWS_BEFORE minutes before a
 * high-impact release for the market's currencies until FLOOD_NEWS_AFTER minutes after (FLOOD_NEWS_AFTER_BIG for rate
 * decisions, the Fed, CPI and jobs reports), HFT and flood open nothing and their waiting orders are cancelled. Gold,
 * silver and crypto count US news. Pure; the reason in plain words, or null.
 */
export const FLOOD_NEWS_BEFORE = 15;
export const FLOOD_NEWS_AFTER = 60;
export const FLOOD_NEWS_AFTER_BIG = 90;
const BIG_NEWS =
  /rate decision|interest rate|fomc|fed chair|cpi|non-?farm|payroll|employment change|monetary policy/i;
export type NewsEvent = { title: string; currency: string; at: number; impact: string };
export function floodNewsCurrencies(market: string): string[] {
  const m = market.toUpperCase();
  const out = new Set<string>();
  if (/^[A-Z]{6}$/.test(m)) {
    out.add(m.slice(0, 3));
    out.add(m.slice(3, 6));
  }
  if (
    /^(XAU|XAG|BTC|ETH|SOL|XRP|BNB|ADA|DOT|LTC|TRX|DOGE)/.test(m) ||
    /^(US30|NAS100|US500|SPX|USTEC)/.test(m)
  )
    out.add("USD");
  if (/^(GER40|DE40)/.test(m)) out.add("EUR");
  if (/^UK100/.test(m)) out.add("GBP");
  return [...out];
}
export function floodNewsPause(market: string, news: NewsEvent[], now = Date.now()): string | null {
  const ccys = new Set(floodNewsCurrencies(market));
  const hit = news
    .filter((e) => e.impact === "High" && ccys.has(e.currency))
    .find((e) => {
      const after = BIG_NEWS.test(e.title) ? FLOOD_NEWS_AFTER_BIG : FLOOD_NEWS_AFTER;
      return now >= e.at - FLOOD_NEWS_BEFORE * 60_000 && now < e.at + after * 60_000;
    });
  if (!hit) return null;
  const mins = Math.round((hit.at - now) / 60_000);
  return `${hit.currency} ${hit.title} ${mins > 0 ? `in ${mins} min` : mins === 0 ? "now" : `${-mins} min ago`}`;
}

/**
 * Whether a waiting order's fill window is over (its expiry, or a day after it was made when it has none), with
 * two minutes' grace. Found 2026-12-20: waiting orders kept "waiting" long past their window. Pure.
 */
export function pendingPastWindow(
  expiresAt: string | null | undefined,
  createdAt: string,
  now = Date.now(),
): boolean {
  const set = Date.parse(expiresAt ?? "");
  const end = Number.isFinite(set) ? set : Date.parse(createdAt) + 24 * 3_600_000;
  return Number.isFinite(end) && now > end + 2 * 60_000;
}
