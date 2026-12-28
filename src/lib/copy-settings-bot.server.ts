// The Boss's copier settings inside the Copy Trader B0T on Telegram (the
// Boss, 2026-11-11: "add the settings for boss inside copy bot … make it so I
// can press buttons and also make the options make sense"). A settings card
// with tap buttons (inline keyboard) that edits itself in place, in the copy
// bot's private chat, Boss only (a Telegram chat linked to an account with the
// admin or boss role); anyone else gets the copy bot's usual reply. It edits
// site_content "copy.settings", which every Python copier reads on each check
// (copySettings in copy-feed.ts); each change is audit-logged. Typed commands
// (/lot 0.1, /maxopen 6 …) still work for values the buttons don't offer.
import { aimTargetOf, ladderLevels, stepAimTarget, targetForBandChange } from "./dollar-ladder";
import { eaSwitch } from "./ea-mode";
import {
  copySettings,
  MULTIPLIERS,
  multLabel,
  LOT_BAND_ORDER,
  lotBandLabel,
  autopilotOn,
  autopilotSwitch,
  type CopySettings,
  type LotBand,
} from "./copy-feed";
import { nextMaxOpen } from "./risk-sizing";
import {
  GROUP_LABEL,
  STRATEGY_KEYS,
  type EngineConfig,
  type GroupSwitches,
  type StrategyToggles,
} from "./engine-config";

/**
 * The signals group's switchboard on this card (the Boss, 2026-11-15): the
 * group switches and the scan log's status lines. Optional, so the card still
 * draws without them.
 */
export type Board = {
  group: GroupSwitches;
  status: string[];
  /** The largest chart the scanner reads, in minutes (the card's time frames). */
  frameMax?: number;
  /** The Boss's account: balance (null when MetaApi is silent), trades open or pending, and the tally. */
  account?: {
    balance: number | null;
    open: number;
    wins: number;
    losses: number;
    form: string[];
    /** The open and pending trades on the Boss's account, with live profit from the broker when known. */
    trades?: OpenTrade[];
    /** The rebate this calendar month on the bot's closed trades (the Boss's eyes only). */
    rebate?: { gbp: number; lots: number };
    /** The month so far after costs: closed trades' profit, the rebate, MetaApi's hosting (the Boss only). */
    month?: { pnlUsd: number; rebateUsd: number; hostingUsd: number; netUsd: number };
    /** Profit or loss per strategy: closed trades in the tally's window plus the open trades' live profit. */
    strategies?: StrategyPnl[];
  };
};

export type StrategyPnl = { strategy: string; usd: number; trades: number; open: number };

/** Every strategy the card counts, in the Boss's order, with its name (strategy-records.ts Strategy). */
export const STRATEGY_NAMES: [string, string][] = [
  ["ea", "🤖 EA"],
  ["flood", "⚡ HFT"],
  ["reversal", "🔄 Reversal"],
  ["hedge", "⚖️ Hedge"],
  ["range", "🔁 Range"],
  ["dca", "📉 DCA"],
  ["grid", "🔲 Grid"],
  ["mirror", "🪞 Mirror"],
  ["trend", "📈 Trend"],
  ["bias", "🧭 Bias"],
  ["hold", "⏳ Hold"],
  ["signal", "📡 Signals"],
];

/**
 * Profit or loss per strategy (the Boss, 2026-12-11: "Show a live counter of profit or loss per trade taken from each
 * strategy"): each closed trade since `since` (not TEST) plus each open trade's live profit from the broker. Every
 * strategy is listed, even at $0; trades saved before strategies were tagged count as "other". Pure.
 */
export function strategyPnl(
  closed: {
    strategy?: string | null;
    label?: string | null;
    profit: number | null;
    closed_at?: string | null;
  }[],
  open: { strategy?: string | null; profit: number | null }[],
  since: number,
): StrategyPnl[] {
  const by = new Map<string, StrategyPnl>(
    STRATEGY_NAMES.map(([k]) => [k, { strategy: k, usd: 0, trades: 0, open: 0 }]),
  );
  const slot = (k?: string | null) => {
    const key = k && by.has(k) ? k : "other";
    if (!by.has(key)) by.set(key, { strategy: key, usd: 0, trades: 0, open: 0 });
    return by.get(key)!;
  };
  for (const t of closed) {
    const p = Number(t.profit);
    if (t.label === "TEST" || t.profit == null || !Number.isFinite(p)) continue;
    if (t.closed_at && Date.parse(t.closed_at) < since) continue;
    const s = slot(t.strategy);
    s.usd += p;
    s.trades++;
  }
  for (const t of open) {
    const s = slot(t.strategy);
    s.open++;
    if (t.profit != null && Number.isFinite(Number(t.profit))) s.usd += Number(t.profit);
  }
  return [...by.values()]
    .filter((s) => s.strategy !== "other" || s.trades || s.open)
    .map((s) => ({ ...s, usd: Math.round(s.usd * 100) / 100 }));
}

/** The card's strategy lines: name, then + or − the dollars. Pure. */
export function strategyLines(rows: StrategyPnl[] | undefined): string[] {
  if (!rows?.length) return [];
  const names = new Map(STRATEGY_NAMES);
  return [
    "📊 Per strategy (closed + open, live):",
    ...rows.map(
      (r) =>
        `${names.get(r.strategy) ?? "❔ Other"} ${usd(r.usd)}${r.open ? ` (${r.open} open)` : ""}`,
    ),
  ];
}

export type OpenTrade = {
  symbol: string;
  direction: string;
  volume: number;
  entry: number;
  stop: number;
  tp: number;
  status: string;
  profit: number | null;
};

const num = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 5 });
const usd = (n: number) => `${n < 0 ? "−" : "+"}$${Math.abs(n).toFixed(2)}`;

/** One open trade, as the card lists it. Pure. */
export function openTradeLine(t: OpenTrade): string {
  const side = t.direction === "SELL" ? "🔴 SELL" : "🟢 BUY";
  const result =
    t.status === "pending" ? "⏳ waiting to fill" : t.profit == null ? "profit —" : usd(t.profit);
  return `• ${t.symbol} ${side} ${t.volume} lot @ ${num(t.entry)} · SL ${num(t.stop)} · TP ${num(t.tp)} · ${result}`;
}

/** The account lines at the top of the card (the Boss's order: balance, open trades, tally). Pure. */
export function accountLines(a?: Board["account"]): string[] {
  if (!a) return [];
  const bal =
    a.balance == null
      ? "not available right now"
      : `$${a.balance.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const decided = a.wins + a.losses;
  const rate = decided
    ? `${Math.round((a.wins / decided) * 100)}% win rate`
    : "no trades settled yet";
  return [
    `💰 Balance: ${bal}`,
    // The rebate is for the Boss only: this card, never the signals group.
    ...(a.rebate && a.rebate.lots > 0
      ? [`💸 Rebate this month: about £${a.rebate.gbp.toFixed(2)} on ${a.rebate.lots} lots`]
      : []),
    // MetaApi is paid by the hour (the Boss, 2026-12-01): the month's profit counts it.
    ...(a.month
      ? [
          `🖥 MetaApi hosting this month: about −$${a.month.hostingUsd.toFixed(2)}`,
          `📊 Month after costs: ${usd(a.month.netUsd)} (trades ${usd(a.month.pnlUsd)}, rebate +$${a.month.rebateUsd.toFixed(2)}, MetaApi −$${a.month.hostingUsd.toFixed(2)})`,
        ]
      : []),
    ...strategyLines(a.strategies),
    `📂 Open trades: ${a.open}${a.open ? "" : " (none right now)"}`,
    ...(a.trades ?? []).slice(0, 10).map(openTradeLine),
    ...(a.open > 10 ? [`…and ${a.open - 10} more`] : []),
    `🏆 ${rate} this month · ✅ ${a.wins} · 🛑 ${a.losses}`,
    ...(a.form.length ? [a.form.join("")] : []),
  ];
}

type Admin = any;
type ClosedRow = {
  market: string;
  volume: number;
  label: string;
  profit: number | null;
  closed_at?: string | null;
};

/**
 * The tally on the Boss's card from the account's own closed trades (the Boss, 2026-12-02: the card said 82%
 * from the signals group's record while MetaTrader showed mostly losses). Counted from `since` (the month's
 * start, or the last purge if later); the last ten in order. Pure.
 */
export function accountTally(rows: ClosedRow[], since: number) {
  const done = rows
    .filter(
      (t) => t.label !== "TEST" && Number.isFinite(Number(t.profit)) && Number(t.profit) !== 0,
    )
    .filter((t) => !t.closed_at || Date.parse(t.closed_at) >= since)
    .sort((a, b) => Date.parse(a.closed_at ?? "") - Date.parse(b.closed_at ?? ""));
  const wins = done.filter((t) => Number(t.profit) > 0).length;
  return {
    wins,
    losses: done.length - wins,
    form: done.slice(-10).map((t) => (Number(t.profit) > 0 ? "✅" : "🛑")),
  };
}

/** Short labels for the strategy switches shown in the copier card. */
const STRATEGY_LABEL: Record<keyof StrategyToggles, string> = {
  sniper: "🎯 Sniper entries",
  hedges: "⚖️ Counter-trend hedges",
  rangeHedge: "🔁 Range hedging",
  patternsAlongside: "➕ Patterns alongside",
  trendTight: "📈 Trend follow",
};

export const SETTINGS_KEY = "copy.settings";

/** Defaults a copier uses when a setting isn't set (config.example.ini). */
const DEFAULTS = { maxOpen: 6, maxLateMinutes: 10 };
const ALL_MARKETS = ["XAUUSD", "BTCUSD"];
const MARKET_LABEL: Record<string, string> = { XAUUSD: "Gold", BTCUSD: "Bitcoin" };
const MARKET_NAMES: Record<string, string> = {
  GOLD: "XAUUSD",
  XAU: "XAUUSD",
  XAUUSD: "XAUUSD",
  BTC: "BTCUSD",
  BITCOIN: "BTCUSD",
  BTCUSD: "BTCUSD",
};
export const LOT_CHOICES = [0.01, 0.02, 0.05, 0.1];
export const OPEN_BUTTON = "⚙️ Copier settings";
/** The bottom-keyboard BTC test trade (the Boss, 2026-12-01: in place of manual trade). */
export const TEST_BUTTON = "🧪 BTC test trade";

const COMMANDS = [
  "settings",
  "copysettings",
  "pause",
  "resume",
  "lot",
  "markets",
  "maxopen",
  "late",
  "brokerstop",
] as const;

/* ── reading the settings ──────────────────────────────────────────────── */

const marketsOf = (s: CopySettings) => s.markets ?? ALL_MARKETS;
const maxOpenOf = (s: CopySettings) => s.maxOpen ?? DEFAULTS.maxOpen;
const lateOf = (s: CopySettings) => s.maxLateMinutes ?? DEFAULTS.maxLateMinutes;
const lotIsBot = (s: CopySettings) => s.lot === undefined || s.lot === "bot";
/** Off (all switches off) unless the engine config says otherwise. */
const noStrategies: StrategyToggles = {
  sniper: false,
  hedges: false,
  rangeHedge: false,
  patternsAlongside: false,
  trendTight: false,
};

/** The settings card's text: what each setting means, in plain words. Pure. */
export function panelText(
  s: CopySettings,
  strategies: StrategyToggles = noStrategies,
  note?: string,
  board?: Board,
): string {
  const markets = marketsOf(s);
  // A fixed lot still shows (set by the /lot command); the bands are the buttons.
  const lot =
    typeof s.lot === "number"
      ? `${s.lot} on every trade`
      : s.lotBand
        ? `${lotBandLabel(s.lotBand)} (bigger when the signal's surer)`
        : // No range picked yet: say what really happens instead of ticking one.
          `the bot's own lot${
            Number(s.multiplier) > 0 && Number(s.multiplier) !== 1 ? ` × ${s.multiplier}` : ""
          }. Tap a range below to set yours.`;
  // Short lines, no explanations (the Boss, 2026-12-01: "tidy up clutter for dev telegram bots too").
  return [
    ...(note ? [note, ""] : []),
    ...(board
      ? [
          ...accountLines(board.account),
          "",
          board.group.posting
            ? "✅ SIGNALS: ON · posting to the group"
            : "⛔️ SIGNALS: OFF · nothing posted",
          s.paused
            ? "⬜️ COPY: OFF · the group shows the demo account"
            : "✅ COPY: ON · your account trades every signal",
          `📈 Posting: 🥇 Gold ${board.group.gold ? "✅" : "⬜"} · ₿ BTC ${board.group.bitcoin ? "✅" : "⬜"} · 🌐 Other pairs ${board.group.pairs ? "✅" : "⬜"}`,
          `🧠 ${GROUP_LABEL.deskCheck}: ${board.group.deskCheck ? "ON" : "OFF"}`,
          ...board.status.slice(0, 2).map((l) => `• ${l}`),
          "",
        ]
      : []),
    "⚙️ SETTINGS",
    s.paused
      ? "⏸ PAUSED: no new trades. Open trades are still managed and closed."
      : "▶️ COPYING: new trades are copied.",
    `📏 Lot size: ${lot}`,
    `📈 Markets: ${markets.length ? markets.map((m) => MARKET_LABEL[m] ?? m).join(" and ") : "none"}`,
    `🔢 Max trades open at once: ${maxOpenOf(s)}`,
    `⏱ Late: joins a trade up to ${lateOf(s)} min after it opens`,
    s.holdMin ? `⏳ Hold: closes winners after ${s.holdMin} min (losers run on)` : "⏳ Hold: off",
    `📊 Charts: up to ${board?.frameMax && board.frameMax < 60 ? `${board.frameMax}m` : "1h"}`,
    s.eaMode
      ? "🤖 EA MODE: ON · the ₿ BTC rapid-fire scalper trades beside your other strategies · $30 loss cap"
      : "🤖 EA MODE: OFF",
    autopilotOn(s)
      ? "🛰️ AUTOPILOT: ON · the PC trades every accuracy-passing setup it finds, not only the ones strong enough to post · floor, $30 cap and auto-bench still apply"
      : "🛰️ AUTOPILOT: OFF · only setups posted to the group are traded",
    s.hft
      ? "⚡ HFT (with rebate mode): ON · 10 trades open, limit orders up to 2 per pair"
      : "⚡ HFT (with rebate mode): OFF",
    aimLowLine(s),
    s.bank10 === false
      ? "💵 Bank $1+ every 10 min: ❌"
      : "💵 Bank $1+ every 10 min: ✅ trades $1 or more in profit are closed every 10 minutes",
    s.metaTradeSl === false
      ? "🛡 Meta trade SL: ❌ your own MetaTrader trades are left alone"
      : "🛡 Meta trade SL: ✅ a trailing stop follows your own MetaTrader trades (you can still move it)",
  ].join("\n");
}

type Button = { text: string; callback_data: string };

/** The card's tap buttons; ✅ marks what's chosen. Pure. */
export function panelKeyboard(
  s: CopySettings,
  strategies: StrategyToggles = noStrategies,
  board?: Board,
): { inline_keyboard: Button[][] } {
  const tick = (on: boolean, label: string) => `${on ? "✅ " : ""}${label}`;
  const markets = marketsOf(s);
  const g = board?.group;
  const on = (k: keyof GroupSwitches, label: string) => ({
    text: `${label} ${g![k] ? "✅" : "⬜"}`,
    callback_data: `eg:${k}:${g![k] ? "off" : "on"}`,
  });
  const stepRow = (action: string, step: number, label: string) => [
    { text: "➖", callback_data: `${action}:-${step}` },
    { text: label, callback_data: "cs:noop" },
    { text: "➕", callback_data: `${action}:${step}` },
  ];
  const frameName = (m: number) => (m >= 60 ? "1h" : `${m}m`);
  return {
    // Short labels: Telegram splits a row evenly, so long middle labels get cut off (the Boss, 2026-12-01).
    inline_keyboard: [
      // Signals and copy, side by side.
      [
        ...(g
          ? [
              {
                text: g.posting ? "📡 Signals ✅" : "📡 Signals ⬜",
                callback_data: g.posting ? "eg:posting:off" : "eg:posting:on",
              },
            ]
          : []),
        {
          text: s.paused ? "🤖 Copy ⬜" : "🤖 Copy ✅",
          callback_data: s.paused ? "cs:resume" : "cs:pause",
        },
      ],
      // Pairs: gold, bitcoin, or every other pair.
      ...(g ? [[on("gold", "🥇 Gold"), on("bitcoin", "₿ BTC"), on("pairs", "🌐 All")]] : []),
      // Max trades, hold time, late joining and charts: − value +.
      stepRow("cs:open", 5, `🔢 Max ${maxOpenOf(s)}`),
      stepRow("cs:hold", 5, `⏳ Hold ${s.holdMin ? `${s.holdMin}m` : "off"}`),
      stepRow("cs:late", 5, `⏱ Late ${lateOf(s)}m`),
      [
        { text: "➖", callback_data: "ef:-1" },
        { text: `📊 Up to ${frameName(board?.frameMax ?? 60)}`, callback_data: "cs:noop" },
        { text: "➕", callback_data: "ef:1" },
      ],
      // 🤖 EA MODE (the Boss, 2026-12-11): the bitcoin scalper, beside every other strategy.
      // 🛰️ AUTOPILOT (the Boss, 2026-12-12): the PC trades every accuracy-passing setup, not only
      // the ones strong enough to post. On by default.
      [
        {
          text: s.eaMode ? "🤖 EA MODE ✅" : "🤖 EA MODE ⬜",
          callback_data: s.eaMode ? "cs:ea:off" : "cs:ea:on",
        },
        {
          text: autopilotOn(s) ? "🛰️ AUTOPILOT ✅" : "🛰️ AUTOPILOT ⬜",
          callback_data: autopilotOn(s) ? "cs:auto:off" : "cs:auto:on",
        },
      ],
      // HFT (with rebate mode), flood rules built in (the Boss, 2026-12-01: no separate flood button).
      [
        {
          text: s.hft ? "⚡ HFT ✅" : "⚡ HFT ⬜",
          callback_data: s.hft ? "cs:hft:off" : "cs:hft:on",
        },
        // The Boss's master switch (2026-12-02): every trade aims for $5 and trails from $4.
        {
          text: s.aimLow ? "🎯 Aim low ✅" : "🎯 Aim low ❌",
          callback_data: s.aimLow ? "cs:aimlow:off" : "cs:aimlow:on",
        },
      ],
      // Bank every trade $1 or more in profit, every 10 minutes (the Boss, 2026-12-02). On by default.
      [
        {
          text: s.bank10 === false ? "💵 Bank $1+ every 10m ❌" : "💵 Bank $1+ every 10m ✅",
          callback_data: s.bank10 === false ? "cs:bank10:on" : "cs:bank10:off",
        },
      ],
      // Trail a visible stop on the Boss's own MetaTrader trades only (the Boss, 2026-12-04). On by default.
      [
        {
          text: s.metaTradeSl === false ? "🛡 Meta trade SL ❌" : "🛡 Meta trade SL ✅",
          callback_data: s.metaTradeSl === false ? "cs:metasl:on" : "cs:metasl:off",
        },
      ],
      // Its target, lower or higher (the Boss, 2026-12-02).
      [
        { text: "🎯 ➖", callback_data: "cs:aimusd:-1" },
        { text: `🎯 Target $${aimTargetOf(s.aimLowUsd)}`, callback_data: "cs:noop" },
        { text: "🎯 ➕", callback_data: "cs:aimusd:1" },
      ],
      // Lot size range, right under the Aim low target (the Boss, 2026-12-02): a band change moves the
      // target by half the lot change; the target's own buttons still change it alone.
      LOT_BAND_ORDER.map((b) => ({
        text: tick(
          typeof s.lot !== "number" && s.lotBand === b,
          lotBandLabel(b).replace(/ – /g, "–"),
        ),
        callback_data: `cs:band:${b}`,
      })),
      // The AI desk check and the Boss's BTC test trade.
      [
        ...(g ? [on("deskCheck", "🧠 AI desk")] : []),
        { text: "🧪 Test BTC", callback_data: "cs:test:btc" },
      ],
      [{ text: "🔄 Refresh", callback_data: "cs:refresh" }],
    ],
  };
}

/**
 * One button tap on the card: the new settings and the toast Telegram shows,
 * or next null when nothing changes (refresh, a label, an out-of-range step). Pure.
 */
export function applyPanelAction(
  current: CopySettings,
  data: string,
): { next: CopySettings | null; toast: string } {
  const [, kind, val] = data.split(":");
  const save = (patch: CopySettings, toast: string) => ({
    next: copySettings(JSON.stringify({ ...current, ...patch })),
    toast,
  });
  switch (kind) {
    case "pause":
      return save({ paused: true }, "🤖 Copy OFF: your account takes no new trades");
    case "resume":
      return save({ paused: false }, "🤖 Copy ON: your account trades every signal");
    case "band": {
      if (!LOT_BAND_ORDER.includes(val as LotBand)) return { next: null, toast: "" };
      // Picking a band clears any fixed lot so the band is in charge. The Aim low target follows it by
      // half the lot change (targetForBandChange), and back again when the band goes back.
      const was = aimTargetOf(current.aimLowUsd);
      const target = targetForBandChange(was, current.lotBand, val);
      return save(
        { lotBand: val as LotBand, lot: undefined, aimLowUsd: target },
        `📏 Lot ${lotBandLabel(val as LotBand)}${target !== was ? ` · 🎯 target $${was} → $${target}` : ""}`,
      );
    }
    case "lot": {
      if (val === "bot") return save({ lot: "bot" }, "📏 Lot: same as the bot");
      const n = Number(val);
      if (!LOT_CHOICES.includes(n)) return { next: null, toast: "" };
      return save({ lot: n }, `📏 ${n} lot on every trade`);
    }
    case "mk": {
      if (!ALL_MARKETS.includes(val)) return { next: null, toast: "" };
      const now = marketsOf(current);
      const on = now.includes(val);
      if (on && now.length === 1)
        return { next: null, toast: "Keep at least one market (or tap Pause)" };
      const markets = on
        ? now.filter((m) => m !== val)
        : ALL_MARKETS.filter((m) => m === val || now.includes(m));
      return save({ markets }, `${MARKET_LABEL[val]} ${on ? "off" : "on"}`);
    }
    case "open": {
      // Max trades in steps of 5, 5 to 20 (the Boss, 2026-12-01).
      const n = nextMaxOpen(maxOpenOf(current), Number(val));
      return save({ maxOpen: n }, `🔢 Up to ${n} trades open`);
    }
    case "hold": {
      // Trade hold time: off (0) or 5 to 60 minutes, in steps of 5 (the Boss, 2026-12-01).
      const cur = Number(current.holdMin ?? 0);
      const next = Math.min(60, Math.max(0, Math.round((cur + Number(val)) / 5) * 5));
      return save(
        { holdMin: next },
        next ? `⏳ Winners close after ${next} min (losers run on)` : "⏳ Hold time off (no limit)",
      );
    }
    case "late": {
      const n = lateOf(current) + Number(val);
      if (!(n >= 5 && n <= 60)) return { next: null, toast: "Between 5 and 60 minutes" };
      return save({ maxLateMinutes: n }, `⏱ Joins up to ${n} min late`);
    }
    case "stop":
      return save(
        { useBrokerStop: val === "on" },
        val === "on" ? "🛑 Safety stop on the broker: ON" : "🛑 Safety stop on the broker: OFF",
      );
    case "mult": {
      const m = Number(val);
      if (!MULTIPLIERS.includes(m)) return { next: null, toast: "" };
      return save({ multiplier: m }, `🎯 Risk multiplier: ${multLabel(m)}`);
    }
    case "hft":
      // HFT and rebate mode are one switch now (the Boss, 2026-12-01): on = HFT with the broker stop off.
      return save(
        { hft: val === "on", useBrokerStop: val !== "on" },
        val === "on" ? "⚡ HFT (rebate): ON" : "⚡ HFT (rebate): OFF",
      );
    case "aimusd": {
      const was = aimTargetOf(current.aimLowUsd);
      const next = stepAimTarget(was, val === "-1" ? -1 : 1);
      if (next === was) return { next: null, toast: `🎯 Target stays $${next}` };
      const L = ladderLevels(next);
      return save(
        { aimLowUsd: next },
        `🎯 Aim low target: $${next} (trails from $${L.chaseFrom}, the TP runs $${L.ahead} ahead)`,
      );
    }
    case "metasl":
      return save(
        { metaTradeSl: val === "on" },
        val === "on"
          ? "🛡 Meta trade SL on: a trailing stop follows your own MetaTrader trades"
          : "🛡 Meta trade SL off: your own MetaTrader trades are left alone",
      );
    case "bank10":
      return save(
        { bank10: val === "on" },
        val === "on"
          ? "💵 Every 10 minutes, trades $1 or more in profit are closed"
          : "💵 Banking every 10 minutes: off",
      );
    case "aimlow":
      return save(
        { aimLow: val === "on" },
        val === "on"
          ? aimLowLine({ ...current, aimLow: true })
          : "🎯 Aim low ❌: back to the normal take profits",
      );
    case "flood":
      return save(
        { flood: val === "on" },
        val === "on" ? "🌊 Flood mode: ON (up to 10 trades at once)" : "🌊 Flood mode: OFF",
      );
    case "ea": {
      if (val !== "on" && val !== "off") return { next: null, toast: "" };
      const next = eaSwitch(current, val === "on");
      if (next === current)
        return {
          next: null,
          toast: val === "on" ? "🤖 EA MODE is already on" : "🤖 EA MODE is already off",
        };
      return {
        next: copySettings(JSON.stringify(next)),
        toast:
          val === "on"
            ? "🤖 EA MODE ON: the BTC scalper trades beside your other strategies"
            : "🤖 EA MODE OFF: the BTC scalper stops opening trades",
      };
    }
    case "auto": {
      if (val !== "on" && val !== "off") return { next: null, toast: "" };
      const next = autopilotSwitch(current, val === "on");
      if (next === current)
        return {
          next: null,
          toast: val === "on" ? "🛰️ AUTOPILOT is already on" : "🛰️ AUTOPILOT is already off",
        };
      return {
        next: copySettings(JSON.stringify(next)),
        toast:
          val === "on"
            ? "🛰️ AUTOPILOT ON: the PC trades every accuracy-passing setup it finds"
            : "🛰️ AUTOPILOT OFF: only setups posted to the group are traded",
      };
    }
    case "refresh":
      return { next: null, toast: "Up to date" };
    default:
      return { next: null, toast: "" };
  }
}

/* ── typed commands (for values the buttons don't offer) ───────────────── */

/** The Boss's reply-keyboard: the settings button beside the ⚡ signal button. */
export function bossKeyboard(generateText: string, boss = true) {
  return {
    keyboard: [
      // The BTC test trade replaces manual trade; ⚡ and 💰 share the bottom row (the Boss, 2026-12-01).
      [{ text: OPEN_BUTTON }, { text: TEST_BUTTON }],
      // Members' keys and wiping the group are the Boss's alone, not a bot admin's.
      ...(boss ? [[{ text: "👥 Copier users" }, { text: "🧹 Purge & reset" }]] : []),
      [{ text: generateText }, { text: "💰 Close trades" }],
    ],
    is_persistent: true,
    resize_keyboard: true,
    input_field_placeholder: "Tap ⚙️ for the copier settings",
  };
}

/** The settings button or /start as /settings, else the text as sent. Pure. */
export function asCommand(text: string): string {
  const t = text.trim();
  if (t === OPEN_BUTTON || /^⚙️?\s*settings$/i.test(t)) return "/settings";
  if (/^\/start(?:@\w+)?(?:\s|$)/i.test(t)) return "/settings";
  return t;
}

/** The command word of a settings command ("/lot 0.05" → "lot"), or null. Pure. */
export function settingsCommand(text: string): string | null {
  const m = /^\/([a-z]+)(?:@\w+)?(?:\s|$)/i.exec(text.trim());
  const cmd = m?.[1]?.toLowerCase() ?? "";
  return (COMMANDS as readonly string[]).includes(cmd) ? cmd : null;
}

/**
 * Applies one typed command. Returns the new settings and a short note, or
 * an error note with no change. Pure.
 */
export function applyCommand(
  current: CopySettings,
  text: string,
): { next: CopySettings | null; reply: string } {
  const cmd = settingsCommand(text);
  const arg = text.trim().split(/\s+/).slice(1).join(" ").trim();
  const words = arg.split(/[\s,]+/).filter(Boolean);
  const done = (patch: CopySettings, reply: string) => ({
    next: copySettings(JSON.stringify({ ...current, ...patch })),
    reply: `✅ ${reply}`,
  });
  const bad = (reply: string) => ({ next: null, reply: `⚠️ ${reply}` });
  switch (cmd) {
    case "pause":
      return done({ paused: true }, "Paused: no new trades. Open ones are still managed.");
    case "resume":
      return done({ paused: false }, "Copying new trades again.");
    case "lot": {
      if (/^bot$/i.test(arg)) return done({ lot: "bot" }, "Lot: same as the bot.");
      const n = Number(arg);
      if (!(n >= 0.01 && n <= 5)) return bad("Use /lot bot or a lot from 0.01 to 5, e.g. /lot 0.1");
      const lot = Math.round(n * 100) / 100;
      return done({ lot }, `Lot: ${lot} on every trade.`);
    }
    case "markets": {
      const all = /^all$/i.test(arg);
      const mapped = words.map((w) => MARKET_NAMES[w.toUpperCase()]);
      if (!all && (!words.length || mapped.some((m) => !m)))
        return bad("Use /markets gold btc, /markets gold, /markets btc or /markets all");
      const picked = all ? ALL_MARKETS : [...new Set(mapped as string[])];
      return done(
        { markets: picked },
        `Markets: ${picked.map((m) => MARKET_LABEL[m]).join(" and ")}.`,
      );
    }
    case "maxopen": {
      const n = Number(arg);
      if (!(Number.isInteger(n) && n >= 0 && n <= 50))
        return bad("Use /maxopen with 0 to 50, e.g. /maxopen 6");
      return done({ maxOpen: n }, `Up to ${n} trades open at once.`);
    }
    case "late": {
      const n = Number(arg);
      if (!(Number.isInteger(n) && n >= 1 && n <= 120))
        return bad("Use /late with 1 to 120 minutes, e.g. /late 10");
      return done({ maxLateMinutes: n }, `Joins a trade up to ${n} min after it opens.`);
    }
    case "brokerstop": {
      if (!/^(on|off)$/i.test(arg)) return bad("Use /brokerstop on or /brokerstop off");
      const on = /^on$/i.test(arg);
      return done({ useBrokerStop: on }, `Safety stop on the broker: ${on ? "ON" : "OFF"}.`);
    }
    default:
      return { next: null, reply: "" };
  }
}

/* ── the database side ─────────────────────────────────────────────────── */

/** Whether this private Telegram chat (or user id) is the Boss's (admin or boss role). */
export async function isBossChat(
  admin: Admin,
  chatId: number,
): Promise<{ ok: boolean; userId?: string }> {
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("telegram_chat_id", chatId)
    .maybeSingle();
  if (!profile?.id) return { ok: false };
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", profile.id);
  const ok = ((roles ?? []) as { role: string }[]).some(
    (r) => r.role === "admin" || r.role === "boss",
  );
  return { ok, userId: profile.id };
}

/**
 * Who may use the trading buttons (copier settings, test trade, manual trade, close trades): the Boss, or a bot
 * admin by Telegram's permanent account number (the Boss, 2026-12-28: "Yes, trading too"). The list is read fresh, so
 * removing someone counts at once; any doubt is a no. The PC, purge and members' keys still ask isBossChat.
 */
export async function tradingRights(
  admin: Admin,
  chatId: number,
): Promise<{ ok: boolean; boss: boolean; userId?: string }> {
  try {
    const who = await isBossChat(admin, chatId);
    if (who.ok) return { ...who, boss: true };
    if (!who.userId) return { ok: false, boss: false };
    const { loadBotAdmins } = await import("./bot-admins.server");
    const ok = (await loadBotAdmins(admin)).some(
      (a) => a.telegramId === chatId && a.userId === who.userId,
    );
    return { ok, boss: false, userId: who.userId };
  } catch {
    return { ok: false, boss: false };
  }
}

/** The card as a bot admin sees it: the rebate and the month's costs are for the Boss's eyes only. Pure. */
export function boardFor(board: Board | undefined, boss: boolean): Board | undefined {
  if (boss || !board?.account) return board;
  const { rebate: _rebate, month: _month, ...account } = board.account;
  return { ...board, account };
}

async function loadSettings(admin: Admin): Promise<CopySettings> {
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", SETTINGS_KEY)
    .maybeSingle();
  return copySettings((data as { value?: string } | null)?.value);
}

async function saveSettings(
  admin: Admin,
  userId: string | undefined,
  next: CopySettings,
  what: string,
): Promise<boolean> {
  const at = new Date().toISOString();
  const { error } = await admin
    .from("site_content")
    .upsert(
      { key: SETTINGS_KEY, value: JSON.stringify(next), updated_at: at },
      { onConflict: "key" },
    );
  if (error) return false;
  // The Boss's one copy switch also runs the MT5 auto-trading (so the
  // group's results show the real account while copy is on, the demo when off).
  if (what === "cs:pause" || what === "cs:resume") {
    const { AUTOTRADE_KEY } = await import("./mt5-autotrade.server");
    await admin
      .from("site_content")
      .upsert(
        { key: AUTOTRADE_KEY, value: next.paused ? "off" : "on", updated_at: at },
        { onConflict: "key" },
      )
      .then(
        () => undefined,
        () => undefined,
      );
  }
  await admin
    .from("boss_audit_log")
    .insert({
      actor_id: userId,
      action: "copy_settings",
      category: "signals",
      target_key: what.slice(0, 60),
      metadata: { settings: next },
    })
    .then(
      () => undefined,
      () => undefined,
    );
  return true;
}

export type Panel = { text: string; reply_markup: { inline_keyboard: Button[][] } };

/** The engine strategy switches, shown in the copier card's Strategies section. */
async function loadStrategies(admin: Admin): Promise<StrategyToggles> {
  try {
    const { engineConfig } = await import("./engine-config.server");
    return (await engineConfig()).strategies;
  } catch {
    return noStrategies;
  }
}
/** The switchboard: the group switches and the scan log's status. Never throws. */
export async function loadBoard(admin: Admin, now = Date.now()): Promise<Board | undefined> {
  try {
    const { engineConfig } = await import("./engine-config.server");
    const { loadScanLog } = await import("./signal-scan-log.server");
    const { scanStatus } = await import("./signal-scan-log");
    const [cfg, log] = await Promise.all([engineConfig(), loadScanLog(admin)]);
    const { realBalance } = await import("./mt5-autotrade.server");
    const { signalRecord } = await import("./signal-record.server");
    const { metaApi } = await import("./mt5-autotrade.server");
    const month = new Date(now);
    month.setUTCDate(1);
    month.setUTCHours(0, 0, 0, 0);
    const [balance, record, rows, positions, closedThisMonth] = await Promise.all([
      realBalance(admin).catch(() => null),
      signalRecord(admin).catch(() => null),
      admin
        .from("mt5_trades")
        .select(
          "symbol, direction, volume, entry, stop_loss, take_profit, status, ticket, strategy",
        )
        .in("status", ["open", "pending"])
        .order("created_at", { ascending: false })
        .limit(50)
        .then((r: { data?: unknown[] }) => (r.data ?? []) as Record<string, unknown>[])
        .catch(() => [] as Record<string, unknown>[]),
      metaApi<{ id?: string; profit?: number }[]>("/positions", { timeoutMs: 5_000 }).catch(
        () => null,
      ),
      admin
        .from("mt5_trades")
        .select("market, volume, label, profit, closed_at, strategy")
        .eq("status", "closed")
        .gte("closed_at", month.toISOString())
        .limit(5000)
        .then((r: { data?: unknown[] }) => (r.data ?? []) as ClosedRow[])
        .catch(() => [] as ClosedRow[]),
    ]);
    const { rebateEarned, metaApiHostingUsd, monthAfterCosts } = await import("./trade-strategy");
    const counted = (closedThisMonth as ClosedRow[]).filter((t) => t.label !== "TEST");
    const rebate = rebateEarned(counted);
    // The month after costs: MetaApi's hosting counts from the 1st (the account runs all month).
    const monthNet = monthAfterCosts({
      pnlUsd: counted.reduce((s, t) => s + (Number(t.profit) || 0), 0),
      rebateGbp: rebate.gbp,
      hostingUsd: metaApiHostingUsd(month.getTime(), now),
    });
    const live = new Map<string, number>();
    if (positions?.ok && Array.isArray(positions.data))
      for (const p of positions.data)
        if (p.id && Number.isFinite(Number(p.profit))) live.set(String(p.id), Number(p.profit));
    const openRows = rows.length;
    const trades: OpenTrade[] = (rows as Record<string, unknown>[]).map(
      (r: Record<string, unknown>) => ({
        symbol: String(r.symbol ?? ""),
        direction: String(r.direction ?? ""),
        volume: Number(r.volume),
        entry: Number(r.entry),
        stop: Number(r.stop_loss),
        tp: Number(r.take_profit),
        status: String(r.status ?? ""),
        profit: r.ticket != null && live.has(String(r.ticket)) ? live.get(String(r.ticket))! : null,
      }),
    );
    const since = Math.max(month.getTime(), record?.since ? Date.parse(record.since) : 0);
    const account = {
      balance,
      open: openRows,
      // The account's own trades this month (from the last purge if later), not the signals group's record.
      ...accountTally(counted, since),
      strategies: strategyPnl(
        counted as (ClosedRow & { strategy?: string | null })[],
        (rows as Record<string, unknown>[]).map((r, i) => ({
          strategy: r.strategy == null ? null : String(r.strategy),
          profit: trades[i].profit,
        })),
        since,
      ),
      trades,
      rebate,
      month: monthNet,
    };
    return {
      group: cfg.group,
      status: scanStatus(log, now, cfg.group.posting),
      account,
      frameMax: cfg.frameMax,
    };
  } catch {
    return undefined;
  }
}
const card = (s: CopySettings, strat: StrategyToggles, note?: string, board?: Board): Panel => ({
  text: panelText(s, strat, note, board),
  reply_markup: panelKeyboard(s, strat, board),
});

/** The Boss's main copy card with a note on top (e.g. after a purge). */
export async function mainCard(admin: Admin, note?: string): Promise<Panel> {
  return card(await loadSettings(admin), await loadStrategies(admin), note, await loadBoard(admin));
}

/** The copier settings and the strategy switches, for the website's Trading switches card. */
export async function copierState(
  admin: Admin,
): Promise<{ settings: CopySettings; strategies: StrategyToggles; board?: Board }> {
  return {
    settings: await loadSettings(admin),
    strategies: await loadStrategies(admin),
    board: await loadBoard(admin),
  };
}

/**
 * A switch flipped on the website (Signals › Control room): exactly the same
 * actions as the copier card's buttons ("cs:…" copier settings, "es:…"
 * strategies), through the same pure functions, so the two never disagree.
 * The caller checks the Boss. Returns the toast and the state now.
 */
export async function applyCopierAction(
  admin: Admin,
  userId: string,
  data: string,
): Promise<{
  ok: boolean;
  toast: string;
  settings: CopySettings;
  strategies: StrategyToggles;
  board?: Board;
}> {
  if (data === "cs:test:btc") {
    // Boss only: asks the watcher for one small BTC test trade (the normal test path, within a minute).
    const { TEST_TRADE_KEY } = await import("./mt5-autotrade.server");
    const req = JSON.stringify({
      market: "BTCUSD",
      direction: "BUY",
      at: new Date().toISOString(),
    });
    const { error } = await (admin as any)
      .from("site_content")
      .upsert(
        { key: TEST_TRADE_KEY, value: req, updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    return {
      ok: !error,
      toast: error
        ? "Couldn't request the test. Try again."
        : "🧪 BTC test trade requested: placed within a minute",
      settings: await loadSettings(admin),
      strategies: await loadStrategies(admin),
      board: await loadBoard(admin),
    };
  }
  if (data.startsWith("ef:")) {
    // Chart time frames (the card's − and +): saved in the engine config, like the signal switches.
    const { engineConfig, saveEngineConfig } = await import("./engine-config.server");
    const { applyFrameTap } = await import("./engine-config");
    const cfg: EngineConfig = await engineConfig();
    const { next, toast } = applyFrameTap(cfg, data);
    const settings = await loadSettings(admin);
    const saved = next ? await saveEngineConfig(admin, next, userId).catch(() => null) : null;
    return {
      ok: !!saved,
      toast: !next ? toast || "No change" : saved ? toast : "Couldn't save that. Try again.",
      settings,
      strategies: (saved ?? cfg).strategies,
      board: await loadBoard(admin),
    };
  }
  if (data.startsWith("eg:")) {
    const { engineConfig, saveEngineConfig } = await import("./engine-config.server");
    const { applyGroupTap } = await import("./engine-config");
    const cfg: EngineConfig = await engineConfig();
    const { next, toast } = applyGroupTap(cfg, data);
    const settings = await loadSettings(admin);
    const saved = next ? await saveEngineConfig(admin, next, userId).catch(() => null) : null;
    return {
      ok: !!saved,
      toast: !next ? toast || "No change" : saved ? toast : "Couldn't save that. Try again.",
      settings,
      strategies: (saved ?? cfg).strategies,
      board: await loadBoard(admin),
    };
  }
  if (data.startsWith("es:")) {
    const { engineConfig, saveEngineConfig } = await import("./engine-config.server");
    const { applyStrategyTap } = await import("./engine-strategies-bot.server");
    const cfg: EngineConfig = await engineConfig();
    const { next, toast } = applyStrategyTap(cfg, data);
    const settings = await loadSettings(admin);
    if (!next)
      return { ok: false, toast: toast || "No change", settings, strategies: cfg.strategies };
    const saved = await saveEngineConfig(admin, next, userId).catch(() => null);
    return {
      ok: !!saved,
      toast: saved ? toast : "Couldn't save that. Try again.",
      settings,
      strategies: (saved ?? cfg).strategies,
    };
  }
  const current = await loadSettings(admin);
  const strategies = await loadStrategies(admin);
  const { next, toast } = applyPanelAction(current, data);
  if (!next) return { ok: false, toast: toast || "No change", settings: current, strategies };
  if (!(await saveSettings(admin, userId, next, data)))
    return { ok: false, toast: "Couldn't save that. Try again.", settings: current, strategies };
  return { ok: true, toast, settings: next, strategies };
}

/**
 * The copy bot's answer to a settings message from a private chat (the
 * settings card, after applying a typed command), or null when it isn't one
 * or isn't the Boss, so the usual reply goes instead.
 */
/** "🧪 BTC test trade" from the Boss: asks for the test trade and shows the card with the answer. */
export async function testTradeReply(
  admin: Admin,
  chatId: number,
  sent: string,
): Promise<Panel | null> {
  if (sent.trim() !== TEST_BUTTON) return null;
  const boss = await tradingRights(admin, chatId);
  if (!boss.ok) return null;
  const r = await applyCopierAction(admin, String(boss.userId ?? ""), "cs:test:btc");
  return card(r.settings, r.strategies, r.toast, boardFor(r.board, boss.boss));
}

export async function copySettingsReply(
  admin: Admin,
  chatId: number,
  sent: string,
): Promise<Panel | null> {
  const text = asCommand(sent);
  const cmd = settingsCommand(text);
  if (!cmd) return null;
  const boss = await tradingRights(admin, chatId);
  if (!boss.ok) return null;
  const current = await loadSettings(admin);
  const strat = await loadStrategies(admin);
  const board = boardFor(await loadBoard(admin), boss.boss);
  if (cmd === "settings" || cmd === "copysettings") return card(current, strat, undefined, board);
  const { next, reply } = applyCommand(current, text);
  if (!next) return card(current, strat, reply, board);
  const saved = await saveSettings(admin, boss.userId, next, cmd);
  const shown = saved ? next : current;
  return card(shown, strat, saved ? reply : "⚠️ Couldn't save that. Try again in a minute.", board);
}

/**
 * A tap on the settings card (callback data "cs:…"), Boss only: the toast to
 * show and the card to put in place of the old one (null when unchanged).
 */
export async function copySettingsTap(
  admin: Admin,
  fromId: number,
  data: string,
): Promise<{ toast: string; panel: Panel | null }> {
  const boss = await tradingRights(admin, fromId);
  if (!boss.ok) return { toast: "Only the Boss can change these.", panel: null };

  // A switchboard tap (eg:…) edits the signals group's switches in the engine config.
  if (data.startsWith("eg:")) {
    const { engineConfig, saveEngineConfig } = await import("./engine-config.server");
    const { applyGroupTap } = await import("./engine-config");
    const cfg: EngineConfig = await engineConfig();
    const { next: nextCfg, toast } = applyGroupTap(cfg, data);
    const settings = await loadSettings(admin);
    if (nextCfg) await saveEngineConfig(admin, nextCfg, boss.userId).catch(() => null);
    const board = boardFor(await loadBoard(admin), boss.boss);
    return {
      toast: nextCfg ? `✅ ${toast}` : toast || "Up to date",
      panel: card(settings, cfg.strategies, undefined, board),
    };
  }
  // Time frames (ef:) and the BTC test button go through the same handler as the website.
  if (data.startsWith("ef:") || data === "cs:test:btc") {
    const r = await applyCopierAction(admin, String(boss.userId ?? ""), data);
    return {
      toast: r.toast,
      panel: card(r.settings, r.strategies, undefined, boardFor(r.board, boss.boss)),
    };
  }
  const board = boardFor(await loadBoard(admin), boss.boss);
  // A strategy switch (es:…) edits the engine config, not the copier settings.
  if (data.startsWith("es:")) {
    const { engineConfig, saveEngineConfig } = await import("./engine-config.server");
    const { applyStrategyTap } = await import("./engine-strategies-bot.server");
    const cfg: EngineConfig = await engineConfig();
    const { next: nextCfg, toast } = applyStrategyTap(cfg, data);
    const settings = await loadSettings(admin);
    if (!nextCfg)
      return {
        toast: toast || "Up to date",
        panel: card(settings, cfg.strategies, undefined, board),
      };
    const saved = await saveEngineConfig(admin, nextCfg, boss.userId).catch(() => null);
    const strat = (saved ?? cfg).strategies;
    return {
      toast: saved ? `✅ ${toast}` : "⚠️ Couldn't save that. Try again.",
      panel: card(settings, strat, undefined, board),
    };
  }

  const current = await loadSettings(admin);
  const strat = await loadStrategies(admin);
  const { next, toast } = applyPanelAction(current, data);
  if (data === "cs:refresh") return { toast, panel: card(current, strat, undefined, board) };
  if (!next) return { toast, panel: null };
  if (!(await saveSettings(admin, boss.userId, next, data)))
    return { toast: "⚠️ Couldn't save that. Try again.", panel: null };
  return { toast: `✅ ${toast}`, panel: card(next, strat, undefined, board) };
}

/** The Aim low line on the copy card, with its target and the levels it scales to. Pure. */
export function aimLowLine(s: CopySettings): string {
  if (!s.aimLow) return `🎯 Aim low: ❌ (target $${aimTargetOf(s.aimLowUsd)})`;
  const L = ladderLevels(s.aimLowUsd);
  const f = (n: number) => `$${Number(n.toFixed(2))}`;
  return `🎯 Aim low: ✅ every trade aims for ${f(L.tp)} · from ${f(L.chaseFrom)} the stop trails ${f(L.gapWide)} behind, closing to ${f(L.gapTight)} at ${f(L.tp)} · the TP runs ${f(L.ahead)} ahead`;
}
