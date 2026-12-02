// Trend follow with a tight stop (the Boss, 2026-12-02: "add signals which follow trending with tight sl",
// on by default, a strategy switch on the website). Pure.

/** The stop sits at this share of the engine's own risk, and the one target at TP_R times that stop. */
export const TIGHT_STOP_SHARE = 0.5;
export const TIGHT_TP_R = 1.5;
/** Trend-follow trades a market may run at once, and how often each market is asked. */
export const TREND_TIGHT_PER_MARKET = 1;
export const TREND_TIGHT_EVERY_MS = 2 * 60_000;

type Plan = {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  targets: [number, number, number];
  decimals: number;
  feeds: Record<string, unknown> & { bias?: boolean };
};

/**
 * The engine's trade turned into a trend-follow trade: only when it goes with the bigger trend (bullish for a
 * buy, bearish for a sell), with the stop at TIGHT_STOP_SHARE of its risk and one target at TIGHT_TP_R times
 * that. Null when it goes against the trend, the trend is ranging or unknown, or it's a bias call. Pure.
 */
export function tightenToTrend<P extends Plan>(
  plan: P,
  trend: "bullish" | "bearish" | "ranging" | null,
): P | null {
  if (plan.feeds?.bias) return null;
  const withTrend =
    (plan.direction === "BUY" && trend === "bullish") ||
    (plan.direction === "SELL" && trend === "bearish");
  if (!withTrend) return null;
  const risk = Math.abs(plan.entry - plan.stop);
  if (!(risk > 0)) return null;
  const side = plan.direction === "BUY" ? 1 : -1;
  const dp = Math.max(0, Math.min(8, plan.decimals));
  const r = (n: number) => Number(n.toFixed(dp));
  const tight = risk * TIGHT_STOP_SHARE;
  const stop = r(plan.entry - side * tight);
  const tp = r(plan.entry + side * tight * TIGHT_TP_R);
  if (stop === plan.entry || tp === plan.entry) return null;
  return { ...plan, stop, targets: [tp, tp, tp], feeds: { ...plan.feeds, trendTight: true } };
}

/** Room for another trend-follow trade in this market. Pure. */
export function trendTightRoom(running: { trendTight?: boolean }[]): boolean {
  return running.filter((r) => r.trendTight).length < TREND_TIGHT_PER_MARKET;
}

/** The card for a trend-follow trade (the signals chat shows its simple card from the next pass). Pure. */
export function trendTightCard(
  p: {
    direction: "BUY" | "SELL";
    label: string;
    entry: number;
    stop: number;
    targets: [number, number, number];
    decimals: number;
    confidencePct: number;
  },
  frame: string,
): string {
  const f = (n: number) => n.toFixed(p.decimals);
  return [
    `${p.direction === "BUY" ? "🟢 I'm gonna buy" : "🔴 I'm gonna sell"} ${p.label} now at ${f(p.entry)}`,
    `🛑 My stop loss will be ${f(p.stop)}`,
    `🎯 I'll take profit at ${f(p.targets[0])}`,
    `⏱ ${frame.toUpperCase()} · 💪 ${p.confidencePct}%`,
    "📈 Trend follow: with the bigger trend, tight stop",
  ].join("\n");
}
