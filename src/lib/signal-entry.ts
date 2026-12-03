// Waiting entries become market entries (the Boss, 2026-12-01: "Do trades as instant market buy instead
// of announcing the pullback. Just wait silently and enter when u think time is right and announce at
// same time. Do it the same for signal group"). A limit or stop setup isn't posted while price is away
// from its entry; the minute scan rebuilds it each minute (so a setup that stops being relevant simply
// stops appearing), and once price is close the alert goes out as a market entry at the live price,
// with the same stop and target distances. Pure.

/** How close price must be to a waiting entry, as a share of the stop distance. */
export const NEAR_ENTRY_R = 0.25;
/**
 * A strong setup's window is wider (the Boss, 2026-12-01: "try increase confidence trades … enter
 * again if price is slightly higher than the original entry and you still have the same confidence").
 * 90% setups sat as "waiting for entry" run after run at 0.25. The stop and targets move with the
 * entry (marketCard), so the trade's risk and reward stay the same.
 */
// Was a full stop distance (2026-12-02: "instant execution if you think you have good trades"); back to the
// same quarter stop as every setup (the Boss, 2026-12-03: "enter at the planned price"): every bitcoin signal
// read 87% and went in at market up to $760 from its planned sell. Further away it waits as a limit order.
export const STRONG_NEAR_ENTRY_R = NEAR_ENTRY_R;
export const STRONG_CONFIDENCE = 85;

type Levels = {
  direction: "BUY" | "SELL";
  confidencePct?: number;
  entry: number;
  entryType?: "market" | "limit" | "stop";
  stop: number;
  targets?: number[];
};

/**
 * Whether price is close enough to a waiting entry to go in now: within NEAR_ENTRY_R of the stop
 * distance on either side of the entry, still on the right side of the stop and short of the first
 * target. A market entry is always "near".
 */
export function nearEntry(plan: Levels, price: number): boolean {
  if (!plan.entryType || plan.entryType === "market") return true;
  if (!(price > 0)) return false;
  const risk = Math.abs(plan.entry - plan.stop);
  if (!(risk > 0)) return false;
  const buy = plan.direction === "BUY";
  const tp1 = plan.targets?.[0];
  if (buy ? price <= plan.stop : price >= plan.stop) return false;
  if (tp1 != null && (buy ? price >= tp1 : price <= tp1)) return false;
  const window =
    (plan.confidencePct ?? 0) >= STRONG_CONFIDENCE ? STRONG_NEAR_ENTRY_R : NEAR_ENTRY_R;
  return Math.abs(price - plan.entry) <= window * risk;
}

const PRICE = /(?<![$\d])\d[\d,]*\.\d+|(?<![$\d.])\d{2,}(?![\d.,]*%)/g;

/** Moves every price on a card line by `delta` (money after a "$" and percentages are left alone). */
export function shiftLine(line: string, delta: number, dp: number): string {
  return line.replace(PRICE, (m) => {
    const n = Number(m.replace(/,/g, ""));
    if (!Number.isFinite(n)) return m;
    const out = (n + delta).toFixed(dp);
    return m.includes(",")
      ? Number(out).toLocaleString("en-GB", {
          minimumFractionDigits: dp,
          maximumFractionDigits: dp,
        })
      : out;
  });
}

/**
 * The card's lines for a market entry at `price`: the first line says it's going in now, the stop and
 * target lines move by the same amount as the entry. Other lines stay as they are.
 */
export function marketCard(reply: string, oldEntry: number, price: number, dp: number): string {
  const delta = price - oldEntry;
  const px = price.toFixed(dp);
  return reply
    .split("\n")
    .map((l) => {
      if (/^(🟢|🔴) I'm gonna (buy|sell) /.test(l))
        return l.replace(
          /^((?:🟢|🔴) I'm gonna (?:buy|sell) .+?) (?:now at|at|if it breaks (?:above|below)) [\d.,]+(?: on a pullback)?$/,
          `$1 now at ${px}`,
        );
      if (/^(🛑|🎯)/.test(l)) return shiftLine(l, delta, dp);
      return l;
    })
    .join("\n");
}

/** A plan's levels moved to a market entry at `price` (same distances). */
export function shiftLevels<T extends Levels>(plan: T, price: number): T {
  const d = price - plan.entry;
  return {
    ...plan,
    entry: price,
    entryType: "market",
    stop: plan.stop + d,
    ...(plan.targets ? { targets: plan.targets.map((t) => t + d) } : {}),
  };
}
