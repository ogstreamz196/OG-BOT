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
//   - reviewManualOnSignal (each signal posted): the Boss's manual trades on that pair that are $1+ in profit
//     are closed; when the signal goes the same way, one is reopened straight away at market with the same lot
//     and the signal's stop distance (no take profit). The other way, the profit is just banked.
// Both only while auto-trading is on (the Boss's master switch). Never throw.
import { GAIN_LOCK } from "./trade-signal-outcome";
import { MIN_STOP_SPREADS } from "./risk-sizing";

type Admin = any;
export const MANUAL_COMMENT = "OG B0T (manual)";
/** A manual trade is reviewed (closed and reopened) only from this profit, so the spread is worth paying. */
export const MANUAL_REVIEW_MIN_USD = 1;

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

const directionOf = (p: Position): "BUY" | "SELL" => (/SELL/i.test(String(p.type)) ? "SELL" : "BUY");

async function context(admin: Admin) {
  const mt5 = await import("./mt5-autotrade.server");
  if (!(await mt5.autotradeOn(admin))) return null;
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
    const ctx = await context(admin);
    if (!ctx || !ctx.manual.length) return 0;
    const spreads = await ctx.mt5.currentSpreads(admin);
    for (const p of ctx.manual) {
      const market = await marketOf(p.symbol);
      const spread = market ? spreads[market] : NaN;
      const want = manualTrailStop({
        direction: directionOf(p),
        entry: Number(p.openPrice),
        price: Number(p.currentPrice),
        spread: Number(spread),
        stop: Number(p.stopLoss),
      });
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
 * A signal was posted on `plan.market`: the Boss's manual trades there that are $1+ in profit are closed,
 * and reopened at market (same lot, the signal's stop distance, no take profit) when the signal goes the same
 * way. Returns a short note.
 */
export async function reviewManualOnSignal(
  admin: Admin,
  plan: { market: string; direction: "BUY" | "SELL"; entry: number; stop: number },
): Promise<string> {
  try {
    const ctx = await context(admin);
    if (!ctx) return "off";
    const here: Position[] = [];
    for (const p of ctx.manual) if ((await marketOf(p.symbol)) === plan.market) here.push(p);
    const inProfit = here.filter((p) => Number(p.profit) >= MANUAL_REVIEW_MIN_USD);
    if (!inProfit.length) return "nothing in profit";
    const risk = await import("./risk-sizing");
    const spreads = await ctx.mt5.currentSpreads(admin);
    const spread = Number(spreads[plan.market]) || 0;
    const out: string[] = [];
    for (const p of inProfit) {
      const close = await ctx.mt5.metaApi<{ stringCode?: string }>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_CLOSE_ID", positionId: String(p.id) },
      });
      if (!close.ok) {
        out.push(`${p.symbol}: couldn't close`);
        continue;
      }
      if (directionOf(p) !== plan.direction) {
        out.push(`${p.symbol}: banked +$${Number(p.profit).toFixed(2)}`);
        continue;
      }
      // Reopened now, the same way and size, with the signal's stop distance at the broker and no target.
      const price = Number(p.currentPrice);
      const dist = risk.effectiveStopDistance(Math.abs(plan.entry - plan.stop), spread);
      const side = plan.direction === "BUY" ? 1 : -1;
      const dp = Math.max(2, String(p.openPrice).split(".")[1]?.length ?? 2);
      const open = await ctx.mt5.metaApi<{ stringCode?: string }>("/trade", {
        method: "POST",
        body: {
          actionType: plan.direction === "BUY" ? "ORDER_TYPE_BUY" : "ORDER_TYPE_SELL",
          symbol: p.symbol,
          volume: Number(p.volume),
          ...(price > 0 && dist > 0 ? { stopLoss: Number((price - side * dist).toFixed(dp)) } : {}),
          comment: MANUAL_COMMENT,
        },
      });
      out.push(`${p.symbol}: banked +$${Number(p.profit).toFixed(2)}, ${open.ok ? "reopened" : "reopen failed"}`);
    }
    return out.join("; ");
  } catch (e) {
    console.warn("[manual-trades] review failed", (e as Error).message);
    return "failed";
  }
}
