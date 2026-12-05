// The Results page (the Boss's to-do, 2026-12-05): the signals' win rate, pips after the spread, best
// and worst markets and a running line, with the member's own copied trades beside them. Pure, so it
// can be tested; the server fills it in (results-page.functions.ts).
import type { CopiedTrade } from "./copier-keys";

export type SettledInput = {
  market: string;
  label: string;
  unit: string;
  /** Pips (or points) as the signal's levels read, before the spread. */
  pips: number;
  result: "won" | "lost";
  at: number;
  pipSize: number;
};

export type MarketLine = {
  market: string;
  label: string;
  unit: string;
  /** Net of the spread. */
  pips: number;
  wins: number;
  losses: number;
};

export type SignalsView = {
  since: string | null;
  signals: number;
  wins: number;
  losses: number;
  running: number;
  cancelled: number;
  /** Won out of won + lost, 0 to 100, or null before any settle. */
  winRate: number | null;
  /** Every settled signal's pips added up, after the spread. */
  netPips: number;
  /** The spread taken off in all (pips), so the page can say so. */
  spreadPips: number;
  markets: MarketLine[];
  best: MarketLine | null;
  worst: MarketLine | null;
  /** The running total of net pips, one point per settled signal, oldest first. */
  curve: number[];
  /** The latest run of wins or losses. */
  streak: { result: "won" | "lost"; count: number } | null;
  /** The latest won signals, newest first (for the share card), pips after the spread. */
  recentWins: { market: string; label: string; unit: string; pips: number; at: number }[];
};

export type MyMarketLine = { symbol: string; net: number; trades: number };

export type MyTradesView = {
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  /** Dollars, after the spread (and swap and any commission), as MT5 counts it. */
  net: number;
  curve: number[];
  markets: MyMarketLine[];
  best: MyMarketLine | null;
  worst: MyMarketLine | null;
  recent: CopiedTrade[];
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const rate = (w: number, l: number) => (w + l ? Math.round((w / (w + l)) * 1000) / 10 : null);

/** The signals' side of the page. `spreadAt` gives the typical spread in price, or null. */
export function signalsView(
  record: {
    since: string | null;
    signals: number;
    wins: number;
    losses: number;
    running: number;
    cancelled: number;
  },
  settled: SettledInput[],
  spreadAt: (market: string, at: number) => number | null,
): SignalsView {
  const byMarket = new Map<string, MarketLine>();
  const curve: number[] = [];
  let total = 0;
  let spreadTotal = 0;
  const wins: SignalsView["recentWins"] = [];
  const ordered = [...settled].sort((a, b) => a.at - b.at);
  for (const s of ordered) {
    const spread = spreadAt(s.market, s.at);
    const cost = spread != null && s.pipSize > 0 ? spread / s.pipSize : 0;
    const net = s.pips - cost;
    total += net;
    spreadTotal += cost;
    curve.push(r1(total));
    if (s.result === "won" && net > 0)
      wins.push({ market: s.market, label: s.label, unit: s.unit, pips: r1(net), at: s.at });
    const m = byMarket.get(s.market) ?? {
      market: s.market,
      label: s.label,
      unit: s.unit,
      pips: 0,
      wins: 0,
      losses: 0,
    };
    m.pips += net;
    if (s.result === "won") m.wins++;
    else m.losses++;
    byMarket.set(s.market, m);
  }
  const markets = [...byMarket.values()]
    .map((m) => ({ ...m, pips: r1(m.pips) }))
    .sort((a, b) => b.pips - a.pips);
  let streak: SignalsView["streak"] = null;
  const last = ordered.at(-1)?.result;
  if (last) {
    let count = 0;
    for (let i = ordered.length - 1; i >= 0 && ordered[i].result === last; i--) count++;
    streak = { result: last, count };
  }
  return {
    since: record.since,
    signals: record.signals,
    wins: record.wins,
    losses: record.losses,
    running: record.running,
    cancelled: record.cancelled,
    winRate: rate(record.wins, record.losses),
    netPips: r1(total),
    spreadPips: r1(spreadTotal),
    markets,
    best: markets[0] ?? null,
    worst: markets.length > 1 ? markets[markets.length - 1] : null,
    curve,
    streak,
    recentWins: wins.slice(-5).reverse(),
  };
}

/** The member's own copied trades, closed ones only (MT5's own figures, so the spread is in them). */
export function myTradesView(list: CopiedTrade[], since: string | null = null): MyTradesView {
  const from = since ? Date.parse(since) : -Infinity;
  const trades = list
    .filter((t) => Date.parse(t.at) >= from)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const byMarket = new Map<string, MyMarketLine>();
  const curve: number[] = [];
  let total = 0;
  let wins = 0;
  let losses = 0;
  for (const t of trades) {
    total += t.net;
    curve.push(r2(total));
    if (t.net > 0) wins++;
    else if (t.net < 0) losses++;
    const symbol = marketOf(t.symbol);
    const m = byMarket.get(symbol) ?? { symbol, net: 0, trades: 0 };
    m.net += t.net;
    m.trades++;
    byMarket.set(symbol, m);
  }
  const markets = [...byMarket.values()]
    .map((m) => ({ ...m, net: r2(m.net) }))
    .sort((a, b) => b.net - a.net);
  return {
    trades: trades.length,
    wins,
    losses,
    winRate: rate(wins, losses),
    net: r2(total),
    curve,
    markets,
    best: markets[0] ?? null,
    worst: markets.length > 1 ? markets[markets.length - 1] : null,
    recent: trades.slice(-10).reverse(),
  };
}

/** A broker symbol without its account suffix ("XAUUSD.s" → "XAUUSD", "BTCUSD-ECN" → "BTCUSD"). */
export function marketOf(symbol: string): string {
  const s = symbol.toUpperCase().split(/[._-]/)[0] ?? "";
  return s.replace(/[^A-Z0-9]/g, "") || symbol.toUpperCase();
}

/** Plain money: +$12.50, −$3. */
export function money(n: number): string {
  return `${n >= 0 ? "+" : "−"}$${Math.abs(n)
    .toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/\.00$/, "")}`;
}

/** Plain pips: +12.5, −3. */
export function signed(n: number): string {
  return `${n >= 0 ? "+" : "−"}${Math.abs(n).toLocaleString("en-GB", { maximumFractionDigits: 1 })}`;
}

/** What a share card says: a heading, the big figure and the line under it. Pure. */
export function shareCardLines(win: {
  label: string;
  figure: string;
  at: number | string;
  kind: "signal" | "copied";
}): { title: string; figure: string; sub: string } {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(win.at));
  return {
    title: win.kind === "signal" ? `${win.label} signal won` : `${win.label} trade won`,
    figure: win.figure,
    sub: `${date} · OG B0T Signals · signals.ogbot.co.uk`,
  };
}
