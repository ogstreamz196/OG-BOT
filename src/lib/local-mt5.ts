// Prices straight from the Boss's own Vantage MetaTrader 5 (signal plan step 2). On the PC, the OG SIGNAL ENGINE
// talks to a small read-only helper (MT5_BRIDGE_PY, run in the Boss's Windows session beside MT5) and registers
// it here; brokerQuote and brokerCandles ask it first, so quotes, spreads and Vantage candles cost no MetaApi call
// and every market can be read every minute. On the website nothing is registered and nothing changes.
// The bridge only reads: it never places, changes or closes a trade.

export type LocalQuote = { bid: number; ask: number; time: number };
export type LocalCandle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type LocalSymbol = {
  name: string;
  path: string;
  digits: number;
  contract: number;
  tradeMode: number;
  description: string;
};
export type LocalMt5 = {
  quote(symbol: string): Promise<LocalQuote | null>;
  candles(symbol: string, timeframe: string, limit: number): Promise<LocalCandle[]>;
  symbols(): Promise<LocalSymbol[]>;
};

const KEY = "__ogLocalMt5";
type G = { [KEY]?: LocalMt5 | null };

/** The engine registers the bridge once it answers; null takes it away (the cloud's MetaApi again). */
export function setLocalMt5(src: LocalMt5 | null): void {
  (globalThis as G)[KEY] = src;
}
export function localMt5(): LocalMt5 | null {
  return (globalThis as G)[KEY] ?? null;
}

const NAMES = "__ogLocalMt5Names";
type GN = { [NAMES]?: Map<string, string> };
/** OG B0T code → Vantage's own symbol name on this PC (filled from the MT5 symbol list by the engine). */
export function setLocalNames(m: Map<string, string>): void {
  (globalThis as GN)[NAMES] = m;
}
/** Vantage's name for a code on this PC, else the code itself. */
export function localName(code: string): string {
  return (globalThis as GN)[NAMES]?.get(code) ?? code;
}

const num = (x: unknown) => (typeof x === "number" ? x : Number(x));

/** A bridge quote, or null when it isn't a sane bid/ask. Pure. */
export function parseLocalQuote(raw: unknown): LocalQuote | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const bid = num(o.bid);
  const ask = num(o.ask);
  const time = num(o.time);
  if (!(bid > 0) || !(ask >= bid) || (ask - bid) / bid >= 0.02) return null;
  return { bid, ask, time: Number.isFinite(time) ? time : 0 };
}

/** Bridge candles ([ms, o, h, l, c, v] rows, UTC) as sorted, one-per-time candles; bad rows dropped. Pure. */
export function parseLocalCandles(raw: unknown): LocalCandle[] {
  const rows = Array.isArray((raw as { rates?: unknown })?.rates)
    ? ((raw as { rates: unknown[] }).rates as unknown[])
    : [];
  const byT = new Map<number, LocalCandle>();
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 5) continue;
    const [t, o, h, l, c] = r.slice(0, 5).map(num);
    const v = num(r[5] ?? 0);
    if (
      ![t, o, h, l, c].every(Number.isFinite) ||
      o <= 0 ||
      l <= 0 ||
      h < l ||
      h < Math.max(o, c) ||
      l > Math.min(o, c)
    )
      continue;
    byT.set(t, { t, o, h, l, c, v: Number.isFinite(v) ? v : 0 });
  }
  return [...byT.values()].sort((a, b) => a.t - b.t);
}

/** Vantage's symbol list from the bridge. Pure. */
export function parseLocalSymbols(raw: unknown): LocalSymbol[] {
  const rows = Array.isArray((raw as { symbols?: unknown })?.symbols)
    ? ((raw as { symbols: unknown[] }).symbols as Record<string, unknown>[])
    : [];
  return rows
    .filter((s) => s && typeof s.name === "string")
    .map((s) => ({
      name: String(s.name),
      path: String(s.path ?? ""),
      digits: num(s.digits) || 0,
      contract: num(s.contract) || 0,
      tradeMode: num(s.mode) || 0,
      description: String(s.desc ?? ""),
    }));
}

/** MT5 reports times in the broker's clock (Vantage: UTC+2, +3 in summer); the whole-hour gap to UTC. Pure. */
export function serverOffsetSec(tickSec: number, nowSec: number): number {
  return Math.round((tickSec - nowSec) / 3600) * 3600;
}
