/**
 * The markets OG B0T gives signals on. Gold was retired (2026-11-02) and
 * brought back alongside Bitcoin (the Boss, 2026-11-07: gold was the winning
 * market, ~68% vs Bitcoin's ~43%). Everything that scans, learns, auto-trades
 * or lists markets reads SIGNAL_MARKETS.
 *
 * A retired market's stored trades and learning stay in the database (never
 * deleted). To retire one, take it out of SIGNAL_MARKETS and add it to
 * RETIRED_MARKETS; to bring it back, the reverse.
 */
export const SIGNAL_MARKETS = [
  "XAUUSD",
  "BTCUSD",
  "XAGUSD",
  "EURUSD",
  "GBPUSD",
  "USOUSD",
  // The Boss's list (2026-12-01), every one checked against Vantage's own symbols. USDHKD is listed at
  // Vantage but not tradable on the account, so it's left out; US30 is Vantage's DJ30.r.
  "XAUEUR",
  "XAUAUD",
  "XAUJPY",
  "USDTRY",
  "USDZAR",
  "USDMXN",
  "USDSEK",
  "USDNOK",
  "USDDKK",
  "USDSGD",
  "GBPNZD",
  "GBPAUD",
  "GBPJPY",
  "EURNZD",
  "EURAUD",
  "AUDNZD",
  "UKOUSD",
  "NATGAS",
  "USDJPY",
  "AUDUSD",
  "USDCAD",
  "ETHUSD",
  // The coins Vantage lists that the engine reads (the Boss, 2026-12-05: "check which other crypto Vantage offers
  // that the signals scan"), each checked against Vantage's specification. Crypto trades all week.
  "SOLUSD",
  "XRPUSD",
  "BNBUSD",
  "ADAUSD",
  "DOTUSD",
  "LTCUSD",
  "TRXUSD",
  "US30",
  "NAS100",
  "GER40",
] as const;

/**
 * Past gold and bitcoin there are many markets, so each pass reads a few of them in turn (MetaApi has a
 * rate limit): EXTRA_PER_PASS of them, a different few each time `slot` moves on. Pure.
 */
export const EXTRA_PER_PASS = 6;

/**
 * Commodities at Vantage (metals, oil, gas): the best rebate per lot on the Boss's IB report (2026-12-03:
 * commodities about £12.70 a lot, forex £4.50, crypto £0.65). Past gold and bitcoin (their rules unchanged),
 * half of each pass's reads go to these, so they're read every pass or two instead of every few minutes.
 */
export const COMMODITY_MARKETS: ReadonlySet<string> = new Set([
  "XAGUSD",
  "XAUEUR",
  "XAUAUD",
  "XAUJPY",
  "USOUSD",
  "UKOUSD",
  "NATGAS",
]);

/** A pass's extra markets: half from the commodities in turn, the rest from the other pairs in turn. Pure. */
export function priorityRotating(
  list: readonly string[],
  slot: number,
  n = EXTRA_PER_PASS,
): string[] {
  const top = list.filter((m) => COMMODITY_MARKETS.has(m));
  const rest = list.filter((m) => !COMMODITY_MARKETS.has(m));
  if (!top.length || !rest.length) return rotating(list, slot, n);
  const k = Math.min(top.length, Math.ceil(n / 2));
  return [...rotating(top, slot, k), ...rotating(rest, slot, n - k)];
}
export function rotating<T>(list: readonly T[], slot: number, n = EXTRA_PER_PASS): T[] {
  if (list.length <= n) return [...list];
  const start = (((Math.floor(slot) * n) % list.length) + list.length) % list.length;
  return Array.from({ length: n }, (_, i) => list[(start + i) % list.length]);
}
export type SignalMarket = (typeof SIGNAL_MARKETS)[number];

/** Markets that used to have signals and don't any more (none right now). */
export const RETIRED_MARKETS: ReadonlySet<string> = new Set<string>([]);

export function isRetiredMarket(code: string | null | undefined): boolean {
  return !!code && RETIRED_MARKETS.has(code.toUpperCase());
}

/** What a member asking for gold is told. */
export const RETIRED_REPLY =
  "🥇 Gold's off the menu: OG B0T only calls Bitcoin now. Ask me for a ₿ BTC signal instead.";

/** Told to the AI when a member asks about gold, so it never makes up a gold call. */
export const RETIRED_BLOCK =
  "GOLD IS RETIRED: OG B0T no longer gives gold (XAU/USD) signals, levels, entries or market calls. " +
  "Say so in one friendly line and offer a Bitcoin signal instead. Never give gold prices, levels or a direction.";

/**
 * For a database read: `.not("market", "in", RETIRED_IN)` leaves retired
 * markets out. With none retired it names a market that never exists, so the
 * filter is valid and excludes nothing.
 */
export const RETIRED_IN = RETIRED_MARKETS.size
  ? `(${[...RETIRED_MARKETS].join(",")})`
  : "(__none__)";
