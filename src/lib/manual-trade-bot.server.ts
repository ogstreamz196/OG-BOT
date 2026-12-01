// The manual trade card in the Copy Trader B0T (the partner's to-do #4,
// 2026-11-12; for every member since 2026-11-22, the Boss: "give them full
// ability of manual trades with an invisible trailing stop … keep the manual
// trade section identical for all users including me"): pick the market and
// side, a fixed lot or an account-risk %, the stop and target distances, and
// the hidden trailing stop, then Place → "Yes, place it" (two taps, so one
// slip can't open a trade). The card is the same for everyone; only where the
// trade goes differs (the Boss's: the signals chat, so every copier takes it;
// a member's: their own copier only). The draft is kept in
// site_content "copy.manualDraft"; placing it is manual-trade.server.ts. The
// card text, buttons and tap handling here are pure so they can be tested.
import {
  buildManualTrade,
  clampSl,
  clampTp,
  CONTRACT_VALUE,
  MANUAL_DEFAULTS,
  MARKET_LABEL,
  type Market,
} from "./manual-trade";

export const DRAFT_KEY = "copy.manualDraft";
export const MANUAL_BUTTON = "✋ Manual trade";
export const MANUAL_LOTS = [0.01, 0.05, 0.1, 0.5];
export const MANUAL_RISKS = [0.5, 1, 2];

/**
 * One − or + on the manual lot (the Boss, 2026-12-01): 0.02 steps up to 1.0, then 0.1 steps, never below
 * 0.02 or above 10. Pure.
 */
export function nextManualLot(lot: number, dir: 1 | -1): number {
  const cur = Number.isFinite(lot) && lot > 0 ? lot : 0.02;
  const step = dir > 0 ? (cur < 0.999 ? 0.02 : 0.1) : cur > 1.001 ? 0.1 : 0.02;
  let next = cur + dir * step;
  if (dir < 0 && cur > 1.001 && next < 1) next = 1; // coming down from above 1.0, stop at 1.0
  return Math.min(10, Math.max(0.02, Math.round(next * 100) / 100));
}

export type Draft = {
  market: Market;
  direction: "BUY" | "SELL";
  /** A fixed lot, or (when null) the account-risk %. */
  lot: number | null;
  riskPct: number | null;
  sl: number;
  tp: number;
  /**
   * The hidden trailing stop (on by default): kept by the server, never on
   * the broker's order book; the copier closes at market when it's hit.
   */
  trail: boolean;
  /** Waiting for "Yes, place it". */
  confirming?: boolean;
};

/** Where a placed trade goes: the signals chat (the Boss) or the member's own copier. */
export type TradeScope = "group" | "own";

export const DEFAULT_DRAFT: Draft = {
  market: "XAUUSD",
  direction: "BUY",
  lot: 0.02,
  riskPct: null,
  sl: MANUAL_DEFAULTS.XAUUSD.sl,
  tp: MANUAL_DEFAULTS.XAUUSD.tp,
  trail: true,
};

/** A stored draft, cleaned (anything broken falls back to the default). Pure. */
export function parseDraft(value: string | null | undefined): Draft {
  try {
    const d = JSON.parse(value ?? "") as Partial<Draft>;
    const market: Market = d.market === "BTCUSD" ? "BTCUSD" : "XAUUSD";
    const n = Number(d.lot);
    const lot = Number.isFinite(n) && n >= 0.02 && n <= 10 ? Math.round(n * 100) / 100 : null;
    const riskPct = MANUAL_RISKS.includes(Number(d.riskPct)) ? Number(d.riskPct) : null;
    return {
      market,
      direction: d.direction === "SELL" ? "SELL" : "BUY",
      lot: lot ?? (riskPct ? null : 0.02),
      riskPct: lot ? null : riskPct,
      sl: clampSl(market, Number(d.sl) || MANUAL_DEFAULTS[market].sl),
      tp: clampTp(market, Number(d.tp) || MANUAL_DEFAULTS[market].tp),
      trail: d.trail !== false,
      confirming: d.confirming === true,
    };
  } catch {
    return { ...DEFAULT_DRAFT };
  }
}

const money = (n: number) =>
  `$${n.toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/**
 * Dollars a price move is worth on the draft's lot (the Boss, 2026-12-01: show the stop and target as money made
 * or lost, with the price move second). Null when the lot is set by a risk % instead. Pure.
 */
export function moveUsd(d: Pick<Draft, "market" | "lot">, distance: number): number | null {
  if (!d.lot) return null;
  return Math.round(distance * CONTRACT_VALUE[d.market] * d.lot * 100) / 100;
}
const cash = (n: number) => `$${n.toFixed(2)}`;

/** The size line: the fixed lot, or the risk % with the lot it works out to now. Pure. */
export function sizeLine(d: Draft, balance: number | null, account = "the test account"): string {
  if (d.lot) return `📏 Size: ${d.lot} lot`;
  const pct = d.riskPct ?? 1;
  if (!(balance && balance > 0))
    return `📏 Size: risk ${pct}% of ${account}${account === "the test account" ? "" : " (needs your copier's balance: start it once, or pick a lot)"}`;
  // The lot doesn't depend on the price, only on the stop distance.
  const t = buildManualTrade({
    market: d.market,
    direction: d.direction,
    price: 1_000_000,
    slDistance: d.sl,
    tpDistance: d.tp,
    riskPct: pct,
    balance,
  });
  const of =
    account === "the test account"
      ? `the ${money(balance)} test account`
      : `your ${money(balance)} balance`;
  return t
    ? `📏 Size: risk ${pct}% of ${of} → ${t.lot} lot (${money(t.riskAmount ?? 0)} if stopped)`
    : `📏 Size: risk ${pct}% of ${money(balance)} is too small for 0.01 lot at this stop`;
}

/** The hidden trailing stop's line. Pure. */
export function trailLine(d: Draft): string {
  return d.trail
    ? `🫥 Hidden trailing stop: ON. A stop's distance in profit, the stop moves to your entry, then follows the price a stop's distance behind. It's kept on our server, never on the broker's order book.`
    : `🫥 Hidden trailing stop: OFF. The stop stays where it is (still hidden from the order book).`;
}

/** The card's text. Pure. */
export function manualText(
  d: Draft,
  balance: number | null,
  note?: string,
  scope: TradeScope = "group",
): string {
  const name = MARKET_LABEL[d.market];
  const rr = (d.tp / d.sl).toFixed(1).replace(/\.0$/, "");
  return [
    ...(note ? [note, ""] : []),
    d.confirming ? "✋ MANUAL TRADE: PLACE IT?" : "✋ MANUAL TRADE",
    "",
    `${d.direction === "BUY" ? "🟢 BUY" : "🔴 SELL"} ${name} at the price when you place it`,
    sizeLine(d, balance, scope === "own" ? "your balance" : "the test account"),
    // In dollars of profit or loss on this lot (the Boss, 2026-12-01), not the asset's price move.
    moveUsd(d, d.sl) != null
      ? `🛑 Stop: lose ${cash(moveUsd(d, d.sl)!)} if it goes against you`
      : `🛑 Stop: price moves ${money(d.sl)} against you (pick a lot to see dollars)`,
    moveUsd(d, d.tp) != null
      ? `🎯 Target: make ${cash(moveUsd(d, d.tp)!)} profit · reward 1:${rr}`
      : `🎯 Target: price moves ${money(d.tp)} your way · reward 1:${rr}`,
    "The spread comes off both, so the real figures are a little lower.",
    trailLine(d),
    "",
    d.confirming
      ? scope === "own"
        ? "Your copier opens it at market. The bot follows it and closes it at market when the stop, the trailing stop or the target is hit, and tells you here."
        : "It goes in the signals chat, the bot follows it, and every copier copies it at this size."
      : "Set it up, then tap ✅ Place trade.",
  ].join("\n");
}

type Button = { text: string; callback_data: string };

/** The card's buttons; ✅ marks what's chosen. Pure. */
export function manualKeyboard(d: Draft): { inline_keyboard: Button[][] } {
  if (d.confirming)
    return {
      inline_keyboard: [
        [{ text: "✅ Yes, place it", callback_data: "mt:go" }],
        [{ text: "↩️ Back", callback_data: "mt:back" }],
      ],
    };
  const tick = (on: boolean, label: string) => `${on ? "✅ " : ""}${label}`;
  const step = MANUAL_DEFAULTS[d.market].step;
  return {
    inline_keyboard: [
      [
        { text: tick(d.market === "XAUUSD", "🥇 Gold"), callback_data: "mt:mk:XAUUSD" },
        { text: tick(d.market === "BTCUSD", "₿ Bitcoin"), callback_data: "mt:mk:BTCUSD" },
      ],
      [
        { text: tick(d.direction === "BUY", "🟢 BUY"), callback_data: "mt:dir:BUY" },
        { text: tick(d.direction === "SELL", "🔴 SELL"), callback_data: "mt:dir:SELL" },
      ],
      // Lot size: − and + (0.02 steps up to 1.0, then 0.1 steps).
      [
        { text: "➖", callback_data: "mt:lot:-1" },
        { text: `📏 ${d.lot ?? "risk"} lot`, callback_data: "mt:noop" },
        { text: "➕", callback_data: "mt:lot:1" },
      ],
      MANUAL_RISKS.map((n) => ({
        text: tick(!d.lot && d.riskPct === n, `Risk ${n}%`),
        callback_data: `mt:risk:${n}`,
      })),
      [
        { text: "➖", callback_data: d.lot ? "mt:slusd:-1" : `mt:sl:-${step}` },
        {
          text:
            moveUsd(d, d.sl) != null
              ? `🛑 Lose ${cash(moveUsd(d, d.sl)!)}`
              : `🛑 Move ${money(d.sl)}`,
          callback_data: "mt:noop",
        },
        { text: "➕", callback_data: d.lot ? "mt:slusd:1" : `mt:sl:${step}` },
      ],
      [
        { text: "➖", callback_data: d.lot ? "mt:tpusd:-1" : `mt:tp:-${step}` },
        {
          text:
            moveUsd(d, d.tp) != null
              ? `🎯 Make ${cash(moveUsd(d, d.tp)!)}`
              : `🎯 Move ${money(d.tp)}`,
          callback_data: "mt:noop",
        },
        { text: "➕", callback_data: d.lot ? "mt:tpusd:1" : `mt:tp:${step}` },
      ],
      [
        {
          text: d.trail ? "✅ 🫥 Hidden trailing stop: ON" : "🫥 Hidden trailing stop: OFF",
          callback_data: "mt:trail",
        },
      ],
      [
        { text: "✅ Place trade", callback_data: "mt:place" },
        { text: "✖️ Cancel", callback_data: "mt:cancel" },
      ],
    ],
  };
}

/**
 * One tap on the card: the new draft (or null to close the card), what to do
 * ("place" to place it now) and the toast. Pure.
 */
export function applyManualTap(
  d: Draft,
  data: string,
): { draft: Draft | null; place: boolean; toast: string } {
  const [, kind, val] = data.split(":");
  const keep = (next: Draft, toast = "") => ({ draft: next, place: false, toast });
  switch (kind) {
    case "mk": {
      const market: Market = val === "BTCUSD" ? "BTCUSD" : "XAUUSD";
      if (market === d.market) return keep(d);
      // A new market starts from its own sensible distances (gold is tighter).
      const m = MANUAL_DEFAULTS[market];
      return keep({ ...d, market, sl: m.sl, tp: m.tp }, MARKET_LABEL[market]);
    }
    case "dir":
      return keep(
        { ...d, direction: val === "SELL" ? "SELL" : "BUY" },
        val === "SELL" ? "SELL" : "BUY",
      );
    case "lot": {
      const dir = Number(val) < 0 ? -1 : 1;
      const old = d.lot ?? 0.02;
      const n = nextManualLot(old, dir);
      // The stop and target keep the same dollars when the lot changes (the Boss, 2026-12-01).
      const k = old / n;
      const r2 = (x: number) => Math.round(x * 100) / 100;
      return keep(
        {
          ...d,
          lot: n,
          riskPct: null,
          sl: clampSl(d.market, r2(d.sl * k)),
          tp: clampTp(d.market, r2(d.tp * k)),
        },
        `${n} lot`,
      );
    }
    case "slusd":
    case "tpusd": {
      // $1 of profit or loss per tap, at the current lot (the Boss, 2026-12-01: "show it in 3usd profit").
      if (!d.lot) return keep(d);
      const per = 1 / (CONTRACT_VALUE[d.market] * d.lot);
      const move = (Number(val) < 0 ? -1 : 1) * per;
      const r2 = (x: number) => Math.round(x * 100) / 100;
      return kind === "slusd"
        ? keep({ ...d, sl: clampSl(d.market, r2(d.sl + move)) })
        : keep({ ...d, tp: clampTp(d.market, r2(d.tp + move)) });
    }
    case "risk": {
      const n = Number(val);
      return MANUAL_RISKS.includes(n)
        ? keep({ ...d, lot: null, riskPct: n }, `Risk ${n}% of the account`)
        : keep(d);
    }
    case "sl":
      return keep({ ...d, sl: clampSl(d.market, d.sl + Number(val)) });
    case "tp":
      return keep({ ...d, tp: clampTp(d.market, d.tp + Number(val)) });
    case "trail":
      return keep(
        { ...d, trail: !d.trail },
        d.trail ? "Trailing stop off" : "Hidden trailing stop on",
      );
    case "place":
      return keep({ ...d, confirming: true }, "Check it, then tap Yes");
    case "back":
      return keep({ ...d, confirming: false });
    case "go":
      return d.confirming
        ? { draft: { ...d, confirming: false }, place: true, toast: "Placing…" }
        : keep(d);
    case "cancel":
      return { draft: null, place: false, toast: "Cancelled" };
    default:
      return keep(d);
  }
}
