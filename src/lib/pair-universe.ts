// The pairs the bot may trade, with Vantage's contract sizes and rebate terms (the Introducer Appendix,
// STP and ECN columns). Pure and browser-safe. Only pairs whose profit is in dollars are listed, so the
// risk maths in risk-sizing.ts applies without a currency conversion.

export type PairSpec = {
  /** Vantage's symbol name (MT5). */
  symbol: string;
  /** The market key the engine and risk code use. */
  market: string;
  /** Units per 1.0 lot (price moves times this is dollars per lot). */
  contractSize: number;
  /** Rebate terms: pips per lot (forex, oil, gold, silver) or dollars per million of volume (the rest). */
  rebate:
    | { kind: "pips"; amount: number; pipValueUsd: number }
    | { kind: "perMillion"; amount: number };
};

export const PAIRS: PairSpec[] = [
  { symbol: "EURUSD", market: "EURUSD", contractSize: 100000, rebate: { kind: "pips", amount: 1.2, pipValueUsd: 10 } },
  { symbol: "GBPUSD", market: "GBPUSD", contractSize: 100000, rebate: { kind: "pips", amount: 1.2, pipValueUsd: 10 } },
  { symbol: "AUDUSD", market: "AUDUSD", contractSize: 100000, rebate: { kind: "pips", amount: 1.2, pipValueUsd: 10 } },
  { symbol: "NZDUSD", market: "NZDUSD", contractSize: 100000, rebate: { kind: "pips", amount: 1.2, pipValueUsd: 10 } },
  { symbol: "ETHUSD", market: "ETHUSD", contractSize: 1, rebate: { kind: "perMillion", amount: 15 } },
  // Commodities pay the most (the Boss, 2026-11-30). Vantage's symbol name, contract size and pip value
  // were checked on the Vantage MT5 symbol list (2026-11-30): silver is XAGUSD and WTI oil is USOUSD. Contract sizes and pip values are still unconfirmed: check them before the first trade.
  { symbol: "XAGUSD", market: "XAGUSD", contractSize: 5000, rebate: { kind: "pips", amount: 1.2, pipValueUsd: 50 } },
  { symbol: "USOUSD", market: "USOIL", contractSize: 1000, rebate: { kind: "pips", amount: 1.2, pipValueUsd: 10 } },
];

/** The rebate on one lot, in dollars, at a given price (for pips: the pip value; for crypto: the notional). */
export function rebatePerLotUsd(spec: PairSpec, price: number): number {
  if (spec.rebate.kind === "pips") return spec.rebate.amount * spec.rebate.pipValueUsd;
  if (!(price > 0)) return 0;
  const notional = price * spec.contractSize;
  return (spec.rebate.amount * notional) / 1_000_000;
}

/** Pairs ordered by rebate per lot at the given prices (highest first). Unknown prices count as 0. */
export function rankByRebate(prices: Record<string, number>): { spec: PairSpec; rebateUsd: number }[] {
  return PAIRS.map((spec) => ({ spec, rebateUsd: rebatePerLotUsd(spec, prices[spec.market] ?? 0) }))
    .sort((a, b) => b.rebateUsd - a.rebateUsd);
}
