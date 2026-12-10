// Signal plan step 3: every Vantage market, read nonstop on the Boss's PC. The PC's MT5 lists what Vantage offers
// (local-mt5.ts); the markets the engine understands and doesn't post yet are scanned as practice: shadow trades
// only (reason "practice"), never posted, never traded. Their record (after the spread) is what later decides
// whether a market is good enough to post (step 5). Pure.
import type { LocalSymbol } from "./local-mt5";

/** MT5's full-access trade mode (SYMBOL_TRADE_MODE_FULL): the market can be bought and sold. */
export const TRADE_MODE_FULL = 4;
/** At most this many practice markets (the PC reads them in turn, nonstop). */
export const PRACTICE_MAX = 80;
/** The charts practice reads. */
export const PRACTICE_FRAMES = ["5m", "15m", "1h"] as const;

/** OG B0T's code for a Vantage symbol (DJ30.r → US30, NG-Cr → NATGAS, EURUSD+ → EURUSD), or null. */
export function codeForVantage(name: string, brokerSymbols: Record<string, string>): string | null {
  for (const [code, sym] of Object.entries(brokerSymbols)) if (sym === name) return code;
  const s = name.toUpperCase().replace(/[.+\-_#!].*$/, "");
  return /^[A-Z0-9]{3,10}$/.test(s) ? s : null;
}

/**
 * The practice list: Vantage's tradeable symbols (no shares, ETFs or bonds) that the engine's own market reader
 * understands, minus the markets the main scan already posts on and the retired ones. Sorted, capped.
 */
export function practiceMarkets(
  symbols: readonly LocalSymbol[],
  opts: {
    brokerSymbols: Record<string, string>;
    skip: ReadonlySet<string>;
    understood: (code: string) => boolean;
    max?: number;
  },
): string[] {
  const out = new Set<string>();
  for (const s of symbols) {
    if (s.tradeMode !== TRADE_MODE_FULL) continue;
    if (/share|stock|equit|etf|bond|future/i.test(`${s.path} ${s.description}`)) continue;
    const code = codeForVantage(s.name, opts.brokerSymbols);
    if (!code || opts.skip.has(code) || out.has(code)) continue;
    if (!opts.understood(code)) continue;
    out.add(code);
  }
  return [...out].sort().slice(0, opts.max ?? PRACTICE_MAX);
}

/** The next batch in turn (wrapping round). Pure. */
export function nextBatch<T>(
  list: readonly T[],
  cursor: number,
  n: number,
): { batch: T[]; cursor: number } {
  if (!list.length) return { batch: [], cursor: 0 };
  const start = ((cursor % list.length) + list.length) % list.length;
  const batch = Array.from(
    { length: Math.min(n, list.length) },
    (_, i) => list[(start + i) % list.length],
  );
  return { batch, cursor: (start + batch.length) % list.length };
}
