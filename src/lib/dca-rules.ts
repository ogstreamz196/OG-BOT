// DCA ladders on the Boss's account (the Boss, 2026-12-10: "do more dca", then "Up to 3 adds, same lot" and "Yh ok"
// to two limits). When a trade goes half its stop distance (R) against, its stop at Vantage moves out to
// DCA_STOP_R and the bot adds the same lot at 1R, 2R and 3R against; every position shares that stop, and the take
// profit of all of them moves to the average entry plus the first trade's take-profit distance, so a bounce closes
// the lot together. Limits: one ladder per market at a time, and a ladder whose worst case (every position stopped
// out, spread paid) is over DCA_MAX_LOSS_PCT of the balance is never started. Pure.
import { CONTRACT_SIZE, quoteCurrency } from "./risk-sizing";

export const DCA_ADDS = 3;
export const DCA_START_R = 0.5;
export const DCA_STOP_R = DCA_ADDS + 1;
export const DCA_MAX_LOSS_PCT = 10;

export type Ladder = {
  root: string; // the first trade's ticket
  market: string;
  symbol: string;
  direction: "BUY" | "SELL";
  entry: number;
  r: number;
  lot: number;
  tpMove: number;
  decimals: number;
  flood: boolean;
  adds: { ticket: string; entry: number }[];
  startedAt: string;
};

/** Markets a ladder can run on: a known contract size, paid in dollars. */
export const dcaMarketOk = (market: string) => !!CONTRACT_SIZE[market] && quoteCurrency(market) === "USD";

/** Dollars lost if every position of a full ladder stops out at the shared stop, spread included. */
export function ladderWorstUsd(market: string, lot: number, r: number, spread: number): number {
  const contract = CONTRACT_SIZE[market];
  if (!contract || !(r > 0) || !(lot > 0)) return NaN;
  let move = 0;
  for (let k = 0; k <= DCA_ADDS; k++) move += (DCA_STOP_R - k) * r + Math.max(0, spread);
  return move * contract * lot;
}

/** Whether a trade should start a ladder now. */
export function shouldStart(a: {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  price: number;
  market: string;
  lot: number;
  spread: number;
  balance: number | null;
  ladderInMarket: boolean;
}): { ok: boolean; why: string; r: number } {
  const side = a.direction === "BUY" ? 1 : -1;
  const r = (a.entry - a.stop) * side;
  if (!(r > 0)) return { ok: false, why: "stop already in profit", r };
  if (!dcaMarketOk(a.market)) return { ok: false, why: "market not supported", r };
  if (a.ladderInMarket) return { ok: false, why: "a ladder is already running on this market", r };
  if ((a.entry - a.price) * side < DCA_START_R * r) return { ok: false, why: "not far enough against", r };
  if (!(a.balance && a.balance > 0)) return { ok: false, why: "balance unknown", r };
  const worst = ladderWorstUsd(a.market, a.lot, r, a.spread);
  if (!(worst <= (DCA_MAX_LOSS_PCT / 100) * a.balance))
    return { ok: false, why: `worst case ${worst.toFixed(2)} is over ${DCA_MAX_LOSS_PCT}% of the balance`, r };
  return { ok: true, why: "start", r };
}

/** The shared stop of a ladder. */
export const ladderStop = (l: Pick<Ladder, "direction" | "entry" | "r">) =>
  l.entry - (l.direction === "BUY" ? 1 : -1) * DCA_STOP_R * l.r;

/** Whether the next add is due at this price. */
export function addDue(l: Ladder, price: number): boolean {
  const n = l.adds.length;
  if (n >= DCA_ADDS) return false;
  const side = l.direction === "BUY" ? 1 : -1;
  return (l.entry - price) * side >= (n + 1) * l.r;
}

/** The take profit for every position: the average entry plus the first trade's take-profit distance. */
export function ladderTp(l: Ladder): number {
  const entries = [l.entry, ...l.adds.map((a) => a.entry)];
  const avg = entries.reduce((a, b) => a + b, 0) / entries.length;
  return avg + (l.direction === "BUY" ? 1 : -1) * l.tpMove;
}
