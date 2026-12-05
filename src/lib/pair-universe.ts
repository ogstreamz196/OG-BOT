// The instruments the bot may trade, with Vantage's MT5 symbol names (the Boss's list, 2026-11-30:
// Commodities, Oil and Silver from the Vantage symbol browser) and the rebate terms from the Introducer
// Appendix. Pure and browser-safe.
//
// Where Vantage's contract size or pip value is not known yet it is null. Null means the instrument
// is listed but not traded: sizing refuses it (risk-sizing.ts) and it pays no rebate estimate.

export type PairSpec = {
  /** Vantage's symbol name (MT5). */
  symbol: string;
  /** The market key the engine and risk code use. Same as the symbol here. */
  market: string;
  /** Units per 1.0 lot (price moves times this is dollars per lot). Null until confirmed. */
  contractSize: number | null;
  /** Rebate terms: pips per lot (forex, oil, gold, silver) or dollars per million of volume (the rest). */
  rebate:
    | { kind: "pips"; amount: number; pipValueUsd: number | null }
    | { kind: "perMillion"; amount: number };
};

/** Oil and silver pay pips per lot (Appendix, Products-STP); everything else in this list pays per million. */
const PIPS = (pipValueUsd: number | null) => ({ kind: "pips" as const, amount: 1.2, pipValueUsd });
const PER_MILLION = { kind: "perMillion" as const, amount: 15 };

const spec = (
  symbol: string,
  contractSize: number | null,
  rebate: PairSpec["rebate"],
): PairSpec => ({
  symbol,
  market: symbol,
  contractSize,
  rebate,
});

export const PAIRS: PairSpec[] = [
  // Forex and crypto already in the universe.
  spec("EURUSD", 100000, PIPS(10)),
  spec("GBPUSD", 100000, PIPS(10)),
  spec("AUDUSD", 100000, PIPS(10)),
  spec("NZDUSD", 100000, PIPS(10)),
  spec("ETHUSD", 1, PER_MILLION),
  // More crypto (the Boss, 2026-12-05), contract sizes from Vantage's specification.
  spec("SOLUSD", 10, PER_MILLION),
  spec("XRPUSD", 10000, PER_MILLION),
  spec("BNBUSD", 10, PER_MILLION),
  spec("ADAUSD", 10000, PER_MILLION),
  spec("DOTUSD", 100, PER_MILLION),
  spec("LTCUSD", 100, PER_MILLION),
  spec("TRXUSD", 100000, PER_MILLION),

  // The Boss's list (2026-12-01), each contract size read from Vantage's own specification. They pay in
  // another currency, which the sizing turns into dollars (quoteToUsd in risk-sizing.ts).
  spec("USDJPY", 100000, PIPS(null)),
  spec("USDCAD", 100000, PIPS(null)),
  spec("USDTRY", 100000, PIPS(null)),
  spec("USDZAR", 100000, PIPS(null)),
  spec("USDMXN", 100000, PIPS(null)),
  spec("USDSEK", 100000, PIPS(null)),
  spec("USDNOK", 100000, PIPS(null)),
  spec("USDDKK", 100000, PIPS(null)),
  spec("USDSGD", 100000, PIPS(null)),
  spec("GBPNZD", 100000, PIPS(null)),
  spec("GBPAUD", 100000, PIPS(null)),
  spec("GBPJPY", 100000, PIPS(null)),
  spec("EURNZD", 100000, PIPS(null)),
  spec("EURAUD", 100000, PIPS(null)),
  spec("AUDNZD", 100000, PIPS(null)),
  spec("XAUEUR", 100, PIPS(null)),
  spec("XAUAUD", 100, PIPS(null)),
  spec("XAUJPY", 100, PIPS(null)),

  // Silver (Vantage: "Silver" group). XAGUSD's contract size is an assumption until confirmed.
  spec("XAGUSD", 5000, PIPS(50)),
  spec("XAGAUD", null, PIPS(null)),

  // Oil (Vantage: "Oil" group). USOUSD's contract size is an assumption until confirmed.
  spec("CL-OIL", null, PIPS(null)),
  // Brent cash: 1,000 barrels a lot (Vantage specification, 2026-12-01).
  spec("UKOUSD", 1000, PIPS(10)),
  spec("UKOUSDft", null, PIPS(null)),
  spec("USOUSD", 1000, PIPS(10)),

  // Commodities (Vantage: "Commodities.r" group). Pay per million of volume.
  spec("COPPER-Cr", null, PER_MILLION),
  spec("Cocoa-Cr", null, PER_MILLION),
  spec("Coffee-Cr", null, PER_MILLION),
  spec("Cotton-Cr", null, PER_MILLION),
  spec("GAS-Cr", null, PER_MILLION),
  spec("GASOIL-Cr", null, PER_MILLION),
  spec("NG-Cr", null, PER_MILLION),
  spec("OJ-Cr", null, PER_MILLION),
  spec("Soybean-Cr", null, PER_MILLION),
  spec("Sugar-Cr", null, PER_MILLION),
  spec("Wheat-Cr", null, PER_MILLION),
  spec("XPDUSD.r", null, PER_MILLION),
  spec("XPTUSD.r", null, PER_MILLION),
];

/** The rebate on one lot, in dollars, at a given price. Zero when the terms or the contract aren't known. */
export function rebatePerLotUsd(s: PairSpec, price: number): number {
  if (s.rebate.kind === "pips") {
    return s.rebate.pipValueUsd == null ? 0 : s.rebate.amount * s.rebate.pipValueUsd;
  }
  if (!(price > 0) || s.contractSize == null) return 0;
  const notional = price * s.contractSize;
  return (s.rebate.amount * notional) / 1_000_000;
}

/** Pairs ordered by rebate per lot at the given prices (highest first). Unknown prices count as 0. */
export function rankByRebate(
  prices: Record<string, number>,
): { spec: PairSpec; rebateUsd: number }[] {
  return PAIRS.map((s) => ({ spec: s, rebateUsd: rebatePerLotUsd(s, prices[s.market] ?? 0) })).sort(
    (a, b) => b.rebateUsd - a.rebateUsd,
  );
}
