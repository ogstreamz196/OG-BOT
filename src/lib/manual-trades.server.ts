// The Boss's own MT5 trades, placed by hand in MetaTrader (the Boss, 2026-12-02: "apply same stop trail rule
// when my trade is placed manually via MetaTrader 5, also starts trailing when in profit. Don't worry about
// setting TP on the trades I have placed manually. Just read the orders whenever you send a signal and check
// if it's in profit, then close and reopen by replacing it with new entry where you think it might be perfect").
//
// A manual trade is any open position on the Boss's account that the bot didn't place: not in mt5_trades and
// not commented "OG B0T". The bot's replacements are commented "OG B0T (manual)", so they stay manual.
//   - trailManualTrades (every watch pass): once a manual trade is far enough in profit to cover the spread
//     ((1 + MIN_STOP_SPREADS) spreads), its stop goes one spread past the entry at Vantage, then follows the
//     price keeping GAIN_LOCK.keep of the gain, never backwards. Its take profit is left as it is.
//   - reviewManualOnSignal (each signal posted): every manual trade $1+ in profit, on any pair, is closed and
//     comes back as a limit order on a pullback (manualPullback, since 2026-12-03; was at market) with the
//     same lot and no take profit (manualReview). On the signal's pair the same
//     way takes the signal's stop distance and the other way is just banked; other pairs keep their own stop.
// Since 2026-12-04 (the Boss: "for now leave my manual trades via meta alone and just follow with trailing sl
// visible on order so I can keep moving it if need be ... call it meta trade SL"): the review is off
// (MANUAL_REVIEW_ON false: nothing is closed or reopened), and the trail runs on its own copy-card switch
// 🛡 Meta trade SL (copy.settings metaTradeSl, on unless false), whether auto-trading is on or not. The trail
// only ever moves the stop at Vantage forwards, so a stop the Boss moves tighter is kept. Never throw.
import { GAIN_LOCK } from "./trade-signal-outcome";
import { MIN_STOP_SPREADS } from "./risk-sizing";

type Admin = any;
export const MANUAL_COMMENT = "OG B0T (manual)";
/** A manual trade is reviewed (closed and reopened) only from this profit, so the spread is worth paying. */
export const MANUAL_REVIEW_MIN_USD = 1;
/** Closing and reopening manual trades when a signal posts: off (the Boss, 2026-12-04: leave them alone). */
export const MANUAL_REVIEW_ON = false;

/** Whether 🛡 Meta trade SL is on (copy.settings metaTradeSl; on unless false). Never throws. */
export async function metaTradeSlOn(admin: Admin): Promise<boolean> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings } = await import("./copy-feed");
    return copySettings((data as { value?: string } | null)?.value).metaTradeSl !== false;
  } catch {
    return false;
  }
}

type Position = {
  id?: string;
  type?: string;
  symbol?: string;
  openPrice?: number;
  currentPrice?: number;
  volume?: number;
  profit?: number;
  stopLoss?: number;
  takeProfit?: number;
  comment?: string;
};

/**
 * A banked manual trade comes back as a limit order on a pullback, not at market (the Boss, 2026-12-03: "you
 * just closed my btc and entered exact same place, didn't wait for pull back"): PULLBACK_SHARE of the gain
 * it banked back towards its old entry, at least PULLBACK_MIN_SPREADS spreads from the price. The order
 * waits MANUAL_PULLBACK_HOURS, then Vantage cancels it.
 */
export const PULLBACK_SHARE = 0.5;
export const PULLBACK_MIN_SPREADS = 2;
export const MANUAL_PULLBACK_HOURS = 2;

/** Where a banked manual trade waits to come back in. Pure. */
export function manualPullback(o: {
  direction: "BUY" | "SELL";
  /** The old trade's open price. */
  entry: number;
  /** The price it was banked at. */
  price: number;
  spread: number;
}): number {
  const side = o.direction === "BUY" ? 1 : -1;
  const gain = Math.max(0, (o.price - o.entry) * side);
  const back = Math.max(PULLBACK_SHARE * gain, PULLBACK_MIN_SPREADS * Math.max(0, o.spread));
  return o.price - side * back;
}

/**
 * The Boss's own trade trails behind the last closed 1-minute candle once price breaks his way (the Boss,
 * 2026-12-04: "if it breaks down, it would be good time to start trailing but not to close. Just around
 * middle or top of previous 1m candle"): a sell's stop a spread above that candle's top, a buy's a spread
 * under its bottom, never closer than MIN_STOP_SPREADS spreads to the price, only forwards (half a spread or
 * more). It starts once the trade is (1 + MIN_STOP_SPREADS) spreads in profit. Null when it shouldn't move.
 * Pure.
 */
export function candleTrailStop(o: {
  direction: "BUY" | "SELL";
  entry: number;
  price: number;
  spread: number;
  stop: number;
  /** The last closed 1-minute candle. */
  prev: { h: number; l: number };
}): number | null {
  if (!(o.entry > 0) || !(o.price > 0) || !(o.spread > 0)) return null;
  if (!(o.prev.h > 0) || !(o.prev.l > 0)) return null;
  const side = o.direction === "BUY" ? 1 : -1;
  if ((o.price - o.entry) * side < (1 + MIN_STOP_SPREADS) * o.spread) return null;
  let want = side > 0 ? o.prev.l - o.spread : o.prev.h + o.spread;
  const room = o.price - side * MIN_STOP_SPREADS * o.spread;
  want = side > 0 ? Math.min(want, room) : Math.max(want, room);
  const has = Number.isFinite(o.stop) && o.stop > 0;
  if (has && (want - o.stop) * side < o.spread / 2) return null;
  return want;
}

/** The last closed 1-minute candle in a list (any order), or null. Pure. */
export function lastClosedMinute(
  candles: { t: number; h: number; l: number }[],
  now: number,
): { h: number; l: number } | null {
  const closed = candles.filter((c) => c.t + 60_000 <= now).sort((a, b) => b.t - a.t);
  return closed[0] ?? null;
}

/** The trailing stop for a manual trade, or null when it shouldn't move. Pure. */
export function manualTrailStop(o: {
  direction: "BUY" | "SELL";
  entry: number;
  /** The price it would close at now. */
  price: number;
  spread: number;
  /** Where the stop is now (0 or NaN when unset). */
  stop: number;
}): number | null {
  if (!(o.entry > 0) || !(o.price > 0) || !(o.spread > 0)) return null;
  const side = o.direction === "BUY" ? 1 : -1;
  const gain = (o.price - o.entry) * side;
  if (gain < (1 + MIN_STOP_SPREADS) * o.spread) return null;
  // A spread past the entry at least, then half the gain kept; always MIN_STOP_SPREADS spreads behind the price.
  let want = o.entry + side * Math.max(o.spread, GAIN_LOCK.keep * gain);
  const room = o.price - side * MIN_STOP_SPREADS * o.spread;
  want = side > 0 ? Math.min(want, room) : Math.max(want, room);
  const has = Number.isFinite(o.stop) && o.stop > 0;
  // Only forwards, and only by half a spread or more (MetaApi's rate limit).
  if (has && (want - o.stop) * side < o.spread / 2) return null;
  return want;
}

/** Whether a position is the Boss's own (not placed by the bot). Pure. */
export function isManualPosition(p: Position, botTickets: Set<string>): boolean {
  if (!p.id || botTickets.has(String(p.id))) return false;
  return (p.comment ?? "").trim() !== "OG B0T";
}

const directionOf = (p: Position): "BUY" | "SELL" =>
  /SELL/i.test(String(p.type)) ? "SELL" : "BUY";

async function context(admin: Admin, gate: "autotrade" | "metaTradeSl" = "autotrade") {
  const mt5 = await import("./mt5-autotrade.server");
  if (gate === "autotrade" ? !(await mt5.autotradeOn(admin)) : !(await metaTradeSlOn(admin)))
    return null;
  const { loadLinkedAccount } = await import("./mt5-link.server");
  await loadLinkedAccount(admin);
  if (!mt5.metaApiConfigured()) return null;
  const r = await mt5.metaApi<Position[]>("/positions");
  if (!r.ok || !Array.isArray(r.data)) return null;
  const { data } = await admin
    .from("mt5_trades")
    .select("ticket")
    .in("status", ["open", "pending"])
    .not("ticket", "is", null)
    .limit(500);
  const tickets = new Set(((data ?? []) as { ticket: string }[]).map((t) => String(t.ticket)));
  const manual = r.data.filter((p) => isManualPosition(p, tickets));
  return { mt5, manual };
}

/** The market a broker symbol belongs to (Vantage adds suffixes, e.g. XAUUSD+). */
async function marketOf(symbol: string | undefined): Promise<string | null> {
  if (!symbol) return null;
  const mt5 = await import("./mt5-autotrade.server");
  const risk = await import("./risk-sizing");
  for (const m of Object.keys(risk.CONTRACT_SIZE)) if (mt5.brokerSymbol(m) === symbol) return m;
  const plain = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  for (const m of Object.keys(risk.CONTRACT_SIZE)) if (plain.startsWith(m)) return m;
  return null;
}

/**
 * Every watch pass: trail the stops of the Boss's manual trades that are in profit. Returns how many manual
 * trades are open (so the watcher keeps going while there are any).
 */
export async function trailManualTrades(admin: Admin): Promise<number> {
  try {
    const ctx = await context(admin, "metaTradeSl");
    if (!ctx || !ctx.manual.length) return 0;
    const spreads = await ctx.mt5.currentSpreads(admin);
    const { brokerCandles } = await import("./broker-candles.server");
    const minute = new Map<string, { h: number; l: number } | null>();
    for (const p of ctx.manual) {
      const market = await marketOf(p.symbol);
      const spread = market ? spreads[market] : NaN;
      // Behind the last closed 1-minute candle (the Boss, 2026-12-04); the old half-the-gain trail if
      // Vantage's candles don't come.
      const sym = String(p.symbol ?? "");
      if (sym && !minute.has(sym))
        minute.set(sym, lastClosedMinute(await brokerCandles(sym, "1m", 3), Date.now()));
      const prev = minute.get(sym) ?? null;
      const base = {
        direction: directionOf(p),
        entry: Number(p.openPrice),
        price: Number(p.currentPrice),
        spread: Number(spread),
        stop: Number(p.stopLoss),
      };
      const want = prev ? candleTrailStop({ ...base, prev }) : manualTrailStop(base);
      if (want == null) continue;
      const dp = Math.max(2, String(p.openPrice).split(".")[1]?.length ?? 2);
      await ctx.mt5.metaApi<{ stringCode?: string }>("/trade", {
        method: "POST",
        body: {
          actionType: "POSITION_MODIFY",
          positionId: String(p.id),
          stopLoss: Number(want.toFixed(dp)),
          // The take profit stays as the Boss set it (none if none).
          ...(Number(p.takeProfit) > 0 ? { takeProfit: Number(p.takeProfit) } : {}),
        },
      });
    }
    return ctx.manual.length;
  } catch (e) {
    console.warn("[manual-trades] trail failed", (e as Error).message);
    return 0;
  }
}

/**
 * What happens to one manual trade in profit when a signal goes out (pure): "bank" closes it only; "reopen"
 * closes it and opens the same way and lot again at market, with this stop (none if null). On the signal's
 * pair: the same way reopens with the signal's stop distance, the other way is banked. On any other pair it
 * reopens with its own stop carried over while that stop is still behind the price (else none; the trail
 * sets one once it's in profit).
 */
export function manualReview(o: {
  sameMarket: boolean;
  direction: "BUY" | "SELL";
  signalDirection: "BUY" | "SELL";
  price: number;
  /** The signal's stop distance (spread allowed for). */
  signalStopDistance: number;
  /** The trade's own stop now (0 or NaN when unset). */
  stop: number;
}): { action: "bank" } | { action: "reopen"; stop: number | null } {
  const side = o.direction === "BUY" ? 1 : -1;
  if (o.sameMarket) {
    if (o.direction !== o.signalDirection) return { action: "bank" };
    return {
      action: "reopen",
      stop: o.price > 0 && o.signalStopDistance > 0 ? o.price - side * o.signalStopDistance : null,
    };
  }
  const behind = Number.isFinite(o.stop) && o.stop > 0 && (o.price - o.stop) * side > 0;
  return { action: "reopen", stop: behind ? o.stop : null };
}

/**
 * A signal was posted: every one of the Boss's manual trades (any pair, the Boss, 2026-12-02: "all manual
 * trades, not just pair") that is $1+ in profit is closed and, as manualReview says, reopened at market with
 * the same lot and no take profit. Returns a short note.
 */
export async function reviewManualOnSignal(
  admin: Admin,
  plan: { market: string; direction: "BUY" | "SELL"; entry: number; stop: number },
): Promise<string> {
  try {
    if (!MANUAL_REVIEW_ON) return "off";
    const ctx = await context(admin);
    if (!ctx) return "off";
    // No re-entry orders under the balance floor (the Boss, 2026-12-10).
    if (ctx.mt5.belowFloor(await ctx.mt5.realBalance(admin))) return "balance under the floor: no new orders";
    const inProfit = ctx.manual.filter((p) => Number(p.profit) >= MANUAL_REVIEW_MIN_USD);
    if (!inProfit.length) return "nothing in profit";
    const risk = await import("./risk-sizing");
    const spreads = await ctx.mt5.currentSpreads(admin);
    const signalStopDistance = risk.effectiveStopDistance(
      Math.abs(plan.entry - plan.stop),
      Number(spreads[plan.market]) || 0,
    );
    const out: string[] = [];
    for (const p of inProfit) {
      const direction = directionOf(p);
      const what = manualReview({
        sameMarket: (await marketOf(p.symbol)) === plan.market,
        direction,
        signalDirection: plan.direction,
        price: Number(p.currentPrice),
        signalStopDistance,
        stop: Number(p.stopLoss),
      });
      const close = await ctx.mt5.metaApi<{ stringCode?: string }>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_CLOSE_ID", positionId: String(p.id) },
      });
      if (!close.ok) {
        out.push(`${p.symbol}: couldn't close`);
        continue;
      }
      const banked = `${p.symbol}: banked +$${Number(p.profit).toFixed(2)}`;
      if (what.action === "bank") {
        out.push(banked);
        continue;
      }
      const dp = Math.max(2, String(p.openPrice).split(".")[1]?.length ?? 2);
      // Back in on a pullback, not at the same price (the Boss, 2026-12-03): a limit order, its stop the same
      // distance behind as it would have had at market.
      const price = Number(p.currentPrice);
      const at = manualPullback({
        direction,
        entry: Number(p.openPrice),
        price,
        spread: Number(spreads[(await marketOf(p.symbol)) ?? ""]) || 0,
      });
      const stop = what.stop != null ? what.stop + (at - price) : null;
      // The $30 cap (the Boss, 2026-12-11): the re-entry's lot fits it, or it isn't placed.
      const rs = await import("./risk-sizing");
      const mk = (await marketOf(p.symbol)) ?? "";
      const perLot =
        stop != null ? rs.riskPerLotUsd(mk, Math.abs(at - stop), Number(spreads[mk]) || 0) : NaN;
      const lot = Number.isFinite(perLot) ? rs.lotForMaxLoss(Number(p.volume), perLot) : null;
      if (lot == null) {
        out.push(`${banked}, not re-entered: it can't be kept under $${rs.MAX_TRADE_LOSS_USD} at its stop`);
        continue;
      }
      const open = await ctx.mt5.metaApi<{ stringCode?: string }>("/trade", {
        method: "POST",
        body: {
          actionType: direction === "BUY" ? "ORDER_TYPE_BUY_LIMIT" : "ORDER_TYPE_SELL_LIMIT",
          symbol: p.symbol,
          volume: lot,
          openPrice: Number(at.toFixed(dp)),
          ...(stop != null ? { stopLoss: Number(stop.toFixed(dp)) } : {}),
          expiration: {
            type: "ORDER_TIME_SPECIFIED",
            time: new Date(Date.now() + MANUAL_PULLBACK_HOURS * 3600_000).toISOString(),
          },
          comment: MANUAL_COMMENT,
        },
      });
      out.push(
        `${banked}, ${open.ok ? `waits to come back at ${at.toFixed(dp)}` : "reorder failed"}`,
      );
    }
    return out.join("; ");
  } catch (e) {
    console.warn("[manual-trades] review failed", (e as Error).message);
    return "failed";
  }
}
