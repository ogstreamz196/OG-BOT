// HFT learning (the Boss, 2026-12-01: "improve the hft mode to learn and self improve"). Pure.
// A scorecard of the Boss's closed MT5 trades by market and setup. When HFT is on, a setup on a market that
// has lost money over enough trades is paused until its record recovers. This only removes trades: it never
// adds risk, and it never changes a stop, a target or a lot.

export type ClosedTrade = { market: string; label: string; profit: number | null };

export type SetupStat = {
  key: string;
  market: string;
  label: string;
  n: number;
  wins: number;
  net: number;
  avg: number;
};

/** Fewer settled trades than this and a setup is never judged (too little to tell luck from edge). */
export const LEARN_MIN_TRADES = 8;

export function setupKey(market: string, label: string): string {
  return `${market}|${label}`;
}

/** Each setup's record from closed trades (no profit recorded means it isn't counted). */
export function setupScorecard(trades: ClosedTrade[]): SetupStat[] {
  const by = new Map<string, SetupStat>();
  for (const t of trades) {
    if (t.profit == null) continue;
    const p = Number(t.profit);
    if (!Number.isFinite(p)) continue;
    const key = setupKey(t.market, t.label || "setup");
    const s = by.get(key) ?? {
      key,
      market: t.market,
      label: t.label || "setup",
      n: 0,
      wins: 0,
      net: 0,
      avg: 0,
    };
    s.n += 1;
    if (p > 0) s.wins += 1;
    s.net = Math.round((s.net + p) * 100) / 100;
    by.set(key, s);
  }
  return [...by.values()].map((s) => ({ ...s, avg: Math.round((s.net / s.n) * 100) / 100 }));
}

/** The setups HFT pauses: enough trades and a negative average after everything (spread and fees included). */
export function weakSetups(stats: SetupStat[]): Set<string> {
  return new Set(stats.filter((s) => s.n >= LEARN_MIN_TRADES && s.avg < 0).map((s) => s.key));
}
