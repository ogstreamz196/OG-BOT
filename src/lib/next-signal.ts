// The next-signal countdown on /signals (the Boss's to-do, 2026-12-05). The server sends the signals
// bot's own estimate as three times (signal-eta.server.ts); this turns them into a ticking line. Pure.

export type NextSignal = { lo: string; mid: string; hi: string };

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
};

/**
 * "Next signal likely in 12:30", then "Next signal any minute now" once the middle of the estimate
 * has passed, or null once even its latest point has passed (or there's no estimate).
 */
export function nextSignalText(next: NextSignal | null | undefined, now: number): string | null {
  if (!next) return null;
  const mid = Date.parse(next.mid);
  const hi = Date.parse(next.hi);
  if (!Number.isFinite(mid) || !Number.isFinite(hi) || now > hi) return null;
  if (now >= mid) return "Next signal any minute now";
  return `Next signal likely in ${clock(mid - now)}`;
}

/** The board's market names for the filter (code → short name). */
export const MARKET_NAME: Record<string, string> = {
  XAUUSD: "Gold",
  BTCUSD: "Bitcoin",
  ETHUSD: "Ethereum",
  EURUSD: "EUR/USD",
  GBPUSD: "GBP/USD",
};
