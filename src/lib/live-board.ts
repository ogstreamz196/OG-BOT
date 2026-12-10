// The live stream page's data (signals.ogbot.co.uk/live, the Boss, 2026-12-09: "a live dashboard showing gold
// and btc chart with all entries and market bias and account figures" to stream on YouTube). Shared by the
// server loader (live-board.server.ts) and the page. Public, so account figures are percentages only: never a
// balance or a £/$ amount.

export const LIVE_MARKETS = [
  { code: "XAUUSD", label: "GOLD", pair: "XAU/USD", decimals: 2 },
  { code: "BTCUSD", label: "BITCOIN", pair: "BTC/USD", decimals: 2 },
] as const;

export type LiveMarketCode = (typeof LIVE_MARKETS)[number]["code"];

export type LiveCandle = { t: number; o: number; h: number; l: number; c: number };

export type LiveOrder = {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number | null;
  tp: number | null;
  /** open: in the trade; pending: a limit waiting at the broker. */
  status: "open" | "pending";
  flood: boolean;
};

export type LiveBias = {
  /** Bullish / Bearish / Ranging, from the bot's 15-minute read. */
  side: "Bullish" | "Bearish" | "Ranging";
  confidencePct: number;
  /** What the bot is doing about it: a trade or waiting (with why). */
  note: string;
};

export type LiveMarket = {
  code: LiveMarketCode;
  label: string;
  pair: string;
  decimals: number;
  price: number | null;
  /** The broker's spread now (Vantage), for the MT5-style SELL/BUY boxes. */
  spread: number | null;
  /** Change over the candles shown, in %. */
  changePct: number | null;
  candles: LiveCandle[];
  orders: LiveOrder[];
  bias: LiveBias | null;
};

export type LiveResult = { market: string; direction: "BUY" | "SELL"; pct: number; at: string };

export type LiveBoard = {
  at: string;
  markets: LiveMarket[];
  account: {
    /** Growth since the start the Boss set (mt5.growthStart), in %. Not shown: deposits and withdrawals
     *  move it (it read -28.8% and +48.2% the same evening). */
    growthPct: number | null;
    /** Last 7 days: money won ÷ money lost on closed trades. Deposits and withdrawals don't touch it. */
    profitFactor: number | null;
    /** Today's closed trades as a % of the balance at the start of the day (UK day). */
    todayPct: number | null;
    /** Last 7 days: closed trades won, in %, and how many closed. */
    winRatePct: number | null;
    closed7d: number;
    open: number;
    pending: number;
  };
  recent: LiveResult[];
  /** When the next signal is likely (the bot's own estimate), ISO, or null. */
  nextSignalAt: string | null;
  /** The Telegram channel promoted on the stream. */
  telegram: { url: string; name: string };
};

/** The OG B0T signals channel (the Boss, 2026-12-09); site_content `live.telegram` can point elsewhere. */
export const LIVE_TELEGRAM_DEFAULT = { url: "https://t.me/ogbotsignalz", name: "@ogbotsignalz" };

/** % with a sign and one decimal: "+2.4%", "-0.8%". Pure. */
export function signedPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const v = Math.round(n * 10) / 10;
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
}

/** The bias from a signal summary's direction and quality. Pure. */
export function biasOf(s: {
  direction: "BUY" | "SELL";
  quality: "Clean" | "Mixed" | "Choppy";
  confidencePct: number;
  verdict: "trade" | "wait";
  waitReason?: string;
}): LiveBias {
  const side = s.quality === "Clean" ? (s.direction === "BUY" ? "Bullish" : "Bearish") : "Ranging";
  const note =
    s.verdict === "trade"
      ? `Looking to ${s.direction === "BUY" ? "buy" : "sell"}`
      : `Waiting${s.waitReason ? `: ${s.waitReason.replace(/^waiting:?\s*/i, "").slice(0, 60)}` : ""}`;
  return { side, confidencePct: Math.round(s.confidencePct), note };
}

/** A closed trade's result as a % of the balance it was taken on. Pure. */
export function pctOf(profit: number, balance: number): number {
  if (!(balance > 0) || !Number.isFinite(profit)) return 0;
  return (profit / balance) * 100;
}

/** Start of today in the UK (midnight Europe/London), as ms. Pure. */
export function ukDayStart(now = Date.now()): number {
  const d = new Date(now);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const since = (n("hour") * 3600 + n("minute") * 60 + n("second")) * 1000 + d.getMilliseconds();
  return now - since;
}
