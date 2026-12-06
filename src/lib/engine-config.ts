// Engine-wide signal settings the Boss can edit from TradeTweaker (2026-11-07):
// the posting gate and the concurrency limits. These were fixed constants in
// signal-gate.ts and signal-broadcast.server.ts; now they can be overridden by
// a stored config. The defaults here MUST equal those constants (a test checks
// it), so an unset or partial config never changes live behaviour. Pure and
// browser-safe; the server clamps with ENGINE_BOUNDS on save and the live path
// loads it (engine-config.server.ts) with a safe fallback to these defaults.

export const ENGINE_CONFIG_KEY = "signals_engine_config";

export type GateConfig = {
  minConfidence: number;
  minRecord: number;
  badEdge: number;
  minWinRate: number;
  minWinRateTrades: number;
  quietMin: number;
};
export type ConcurrencyConfig = {
  free: number;
  step: number;
  barMax: number;
  perMarket: number;
  sameSideGapMins: number;
  afterStopMins: number;
  sameSetupR: number;
};
/**
 * The Boss's strategy on/off toggles (Telegram buttons, like the copier's
 * high-frequency switch). Several strategies run at once; these turn each one
 * on or off without a code change. All off by default, so live posting is
 * exactly as it was until the Boss flips one.
 */
export type StrategyToggles = {
  /** Force the sniper entry (entryStyle 4) on every market, over the learner. */
  sniper: boolean;
  /** Counter-trend hedges (the other side) while a trend trade still runs. */
  hedges: boolean;
  /** Extra buy/sell hedges that fight each other when a market is ranging. */
  rangeHedge: boolean;
  /** Run the proven patterns alongside the engine, not only when it says wait. */
  patternsAlongside: boolean;
  /**
   * Trend follow with a tight stop (the Boss, 2026-12-02: "signals which follow trending with tight sl",
   * on by default): the engine's trade only when it goes with the bigger trend, stop at half its risk.
   */
  trendTight: boolean;
};
/**
 * The signals group's switchboard (the Boss, 2026-11-15: "make the copy trade
 * bot act like the switchboard for the signal group"). Set from the Copy
 * Trader B0T's card or the website; every post goes through postOnce, which
 * obeys these. All on by default, so posting is unchanged until one is
 * flipped.
 */
export type GroupSwitches = {
  /** The signals bot posts to the group at all. */
  posting: boolean;
  /** Gold alerts. */
  gold: boolean;
  /** Bitcoin alerts. */
  bitcoin: boolean;
  /** Every other pair: silver, oil, the forex pairs and the rest of the universe (pair-universe.ts). */
  pairs: boolean;
  /**
   * Engine alerts wait for the AI desk to back them. High-frequency mode skips
   * the wait either way (it takes 10-20 seconds). The confidence floor and the
   * posting gate never change.
   */
  deskCheck: boolean;
};
export type EngineConfig = {
  gate: GateConfig;
  concurrency: ConcurrencyConfig;
  strategies: StrategyToggles;
  group: GroupSwitches;
  /** The largest chart the scanner reads, in minutes (1, 5, 15 or 60). The Boss's time frames, 1m to 60m. */
  frameMax: number;
};

/** The chart steps the card offers, in minutes. 60 is the hourly chart (1h). */
export const FRAME_STEPS = [1, 5, 15, 60] as const;
const FRAME_NAME: Record<number, "1m" | "5m" | "15m" | "1h"> = {
  1: "1m",
  5: "5m",
  15: "15m",
  60: "1h",
};

/** The scanner's chart list for a largest chart: every step up to it. Pure. */
export function framesUpTo(maxMin: number): ("1m" | "5m" | "15m" | "1h")[] {
  return FRAME_STEPS.filter((m) => m <= maxMin).map((m) => FRAME_NAME[m]);
}

/** One − or + tap on the time frames ("ef:-1" / "ef:1"): the new config and the toast, or next null. Pure. */
export function applyFrameTap(
  current: EngineConfig,
  data: string,
): { next: EngineConfig | null; toast: string } {
  const step = Number(data.split(":")[1]);
  if (step !== -1 && step !== 1) return { next: null, toast: "" };
  const i = (FRAME_STEPS as readonly number[]).indexOf(current.frameMax);
  const at = i < 0 ? FRAME_STEPS.length - 1 : i;
  const j = Math.min(FRAME_STEPS.length - 1, Math.max(0, at + step));
  if (j === at)
    return {
      next: null,
      toast: step > 0 ? "Already at the top (60m)" : "Already at the bottom (1m)",
    };
  const next = cleanEngineConfig({ ...current, frameMax: FRAME_STEPS[j] });
  return { next, toast: `⏱ Charts up to ${FRAME_STEPS[j]}m` };
}

/** The group switches in the order the card shows them. */
export const GROUP_KEYS: readonly (keyof GroupSwitches)[] = [
  "posting",
  "gold",
  "bitcoin",
  "pairs",
  "deskCheck",
];
export const GROUP_LABEL: Record<keyof GroupSwitches, string> = {
  posting: "📡 Signals group posting",
  gold: "🥇 Gold signals",
  bitcoin: "₿ Bitcoin signals",
  pairs: "🌐 All other pairs",
  deskCheck: "🧠 AI desk double-check",
};

/**
 * Rebate mode focus (the Boss, 2026-11-30: "turns off all other modes and focuses on maximum entries"):
 * the four strategy switches and the AI desk wait go off, so every alert that passes the confidence floor
 * can enter. The caller turns high-frequency on with the copier settings. Pure.
 */
export function rebateFocus(cfg: EngineConfig): EngineConfig {
  return {
    ...cfg,
    strategies: {
      ...cfg.strategies,
      sniper: false,
      hedges: false,
      rangeHedge: false,
      patternsAlongside: false,
    },
    group: { ...cfg.group, deskCheck: false },
  };
}

/** Whether the group switches let an alert for this market out now. Pure. */
export function groupAllows(g: GroupSwitches, market: string): boolean {
  // The posting switch is the master: off, nothing is posted. Under it, each market has its own
  // switch (the Boss, 2026-11-30: "a toggle that enables all pairs or just btc or gold as it is").
  if (!g.posting) return false;
  if (market === "XAUUSD") return g.gold;
  if (market.startsWith("BTC")) return g.bitcoin;
  return g.pairs;
}

/**
 * One tap on a group switch ("eg:<key>:on|off"): the new config and the toast,
 * or next null when nothing changes. Pure.
 */
export function applyGroupTap(
  current: EngineConfig,
  data: string,
): { next: EngineConfig | null; toast: string } {
  const [, key, val] = data.split(":");
  if (!(GROUP_KEYS as readonly string[]).includes(key) || (val !== "on" && val !== "off"))
    return { next: null, toast: "" };
  const on = val === "on";
  const next = cleanEngineConfig({ ...current, group: { ...current.group, [key]: on } });
  return { next, toast: `${GROUP_LABEL[key as keyof GroupSwitches]}: ${on ? "ON" : "OFF"}` };
}

/** The strategy toggles in the order the Telegram card shows them. */
export const STRATEGY_KEYS: readonly (keyof StrategyToggles)[] = [
  "sniper",
  "hedges",
  "rangeHedge",
  "patternsAlongside",
];

/** Defaults = the current code constants. Changing these changes live defaults. */
export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  frameMax: 60,
  gate: {
    minConfidence: 65,
    minRecord: 8,
    badEdge: -0.3,
    minWinRate: 0.42,
    minWinRateTrades: 12,
    quietMin: 15,
  },
  concurrency: {
    free: 3,
    step: 2,
    barMax: 84,
    perMarket: 10,
    sameSideGapMins: 1.5,
    afterStopMins: 3,
    sameSetupR: 0.3,
  },
  // All off: live posting is unchanged until the Boss turns one on.
  strategies: {
    sniper: false,
    hedges: false,
    rangeHedge: false,
    patternsAlongside: false,
    // On by default (the Boss, 2026-12-02).
    trendTight: true,
  },
  // All on: the group posts as it always has until the Boss flips one.
  // Other pairs start off: the Boss turns them on (2026-11-30), so nothing new posts by itself.
  group: { posting: true, gold: true, bitcoin: true, pairs: false, deskCheck: true },
};

/**
 * High-frequency mode (the copier card's switch) for the posting limits: no
 * cap on trades per market, no rising confidence bar as more run, and shorter
 * waits (30s between same-side entries, 1 minute after a stop). The posting
 * gate, the room checks and "not the same setup twice" all stay. Pure.
 */
export function hftConcurrency(c: ConcurrencyConfig): ConcurrencyConfig {
  return {
    ...c,
    free: Number.POSITIVE_INFINITY,
    perMarket: Number.POSITIVE_INFINITY,
    // The Boss, 2026-11-16 ("increase the HFT rate"): 15 seconds between
    // same-side entries (was 30) and 30 seconds after a stop (was a minute).
    sameSideGapMins: Math.min(c.sameSideGapMins, 0.25),
    afterStopMins: Math.min(c.afterStopMins, 0.5),
  };
}
/**
 * Hedges a market may run at once: one normally, up to five in
 * high-frequency mode (the Boss, 2026-11-16: "more hedging when the HFT
 * toggle is on"; was three).
 */
export const hedgesPerMarket = (hft: boolean) => (hft ? 5 : 1);
/** Range hedges per side of a market: one normally, three in high-frequency mode (was two). */
export const rangeHedgesPerSide = (hft: boolean) => (hft ? 3 : 1);
/**
 * Whether a hedge step runs: its own strategy switch, or high-frequency mode,
 * which turns hedging and range hedging on by itself (the Boss, 2026-11-16). Pure.
 */
export const hedgingOn = (strategySwitch: boolean | undefined, hft: boolean) =>
  !!strategySwitch || hft;
/**
 * How often the hedge, range, alongside and reversal steps may read a
 * market's chart: every minute, every 10 seconds in high-frequency mode (was
 * 20; the scan route runs them again once, 20 seconds in, HFT_STEP_MS).
 */
export const stepEveryMs = (hft: boolean) => (hft ? 10_000 : 60_000);
/** The scan route's extra HFT passes: every HFT_STEP_MS, the last starting by HFT_LAST_STEP_MS. */
// Once more, 20 seconds in (was at 10, 20 and 30 seconds: with the main pass twice, the scan call ran out of
// CPU, Cloudflare 1102, 2026-12-06).
export const HFT_STEP_MS = 20_000;
export const HFT_LAST_STEP_MS = 20_000;

type Range = readonly [number, number];
export const ENGINE_BOUNDS: {
  gate: Record<keyof GateConfig, Range>;
  concurrency: Record<keyof ConcurrencyConfig, Range>;
} = {
  gate: {
    minConfidence: [51, 90],
    minRecord: [3, 30],
    badEdge: [-1, 0],
    minWinRate: [0.2, 0.7],
    minWinRateTrades: [5, 40],
    quietMin: [5, 180],
  },
  concurrency: {
    free: [1, 10],
    step: [0, 10],
    barMax: [60, 90],
    perMarket: [1, 20],
    sameSideGapMins: [0, 30],
    afterStopMins: [0, 30],
    sameSetupR: [0, 2],
  },
};

const clamp = (v: unknown, [lo, hi]: Range, fallback: number) => {
  const n = typeof v === "string" ? Number(v) : (v as number);
  if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
};
const round2 = (n: number) => Math.round(n * 100) / 100;

const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

/** Merge a loose/partial config over the defaults and clamp every value. */
export function cleanEngineConfig(input: unknown): EngineConfig {
  const src = (input ?? {}) as {
    gate?: Record<string, unknown>;
    concurrency?: Record<string, unknown>;
    strategies?: Record<string, unknown>;
    group?: Record<string, unknown>;
  };
  const g = src.gate ?? {};
  const c = src.concurrency ?? {};
  const st = src.strategies ?? {};
  const gr = src.group ?? {};
  const d = DEFAULT_ENGINE_CONFIG;
  const gb = ENGINE_BOUNDS.gate;
  const cb = ENGINE_BOUNDS.concurrency;
  const fm = Number((src as { frameMax?: unknown }).frameMax);
  return {
    frameMax: (FRAME_STEPS as readonly number[]).includes(fm) ? fm : d.frameMax,
    gate: {
      minConfidence: Math.round(clamp(g.minConfidence, gb.minConfidence, d.gate.minConfidence)),
      minRecord: Math.round(clamp(g.minRecord, gb.minRecord, d.gate.minRecord)),
      badEdge: round2(clamp(g.badEdge, gb.badEdge, d.gate.badEdge)),
      minWinRate: round2(clamp(g.minWinRate, gb.minWinRate, d.gate.minWinRate)),
      minWinRateTrades: Math.round(
        clamp(g.minWinRateTrades, gb.minWinRateTrades, d.gate.minWinRateTrades),
      ),
      quietMin: Math.round(clamp(g.quietMin, gb.quietMin, d.gate.quietMin)),
    },
    concurrency: {
      free: Math.round(clamp(c.free, cb.free, d.concurrency.free)),
      step: Math.round(clamp(c.step, cb.step, d.concurrency.step)),
      barMax: Math.round(clamp(c.barMax, cb.barMax, d.concurrency.barMax)),
      perMarket: Math.round(clamp(c.perMarket, cb.perMarket, d.concurrency.perMarket)),
      sameSideGapMins: round2(
        clamp(c.sameSideGapMins, cb.sameSideGapMins, d.concurrency.sameSideGapMins),
      ),
      afterStopMins: round2(clamp(c.afterStopMins, cb.afterStopMins, d.concurrency.afterStopMins)),
      sameSetupR: round2(clamp(c.sameSetupR, cb.sameSetupR, d.concurrency.sameSetupR)),
    },
    strategies: {
      sniper: bool(st.sniper, d.strategies.sniper),
      hedges: bool(st.hedges, d.strategies.hedges),
      rangeHedge: bool(st.rangeHedge, d.strategies.rangeHedge),
      patternsAlongside: bool(st.patternsAlongside, d.strategies.patternsAlongside),
      trendTight: bool(st.trendTight, d.strategies.trendTight),
    },
    group: {
      posting: bool(gr.posting, d.group.posting),
      gold: bool(gr.gold, d.group.gold),
      bitcoin: bool(gr.bitcoin, d.group.bitcoin),
      pairs: bool(gr.pairs, d.group.pairs),
      deskCheck: bool(gr.deskCheck, d.group.deskCheck),
    },
  };
}
