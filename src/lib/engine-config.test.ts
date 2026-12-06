import { describe, expect, it } from "vitest";
import { cleanEngineConfig, DEFAULT_ENGINE_CONFIG } from "./engine-config";
import {
  POST_MIN_CONFIDENCE,
  POST_MIN_RECORD,
  POST_BAD_EDGE,
  POST_MIN_WINRATE,
  POST_MIN_WINRATE_TRADES,
  POST_QUIET_MIN,
} from "./signal-gate";
import {
  CONCURRENCY_FREE,
  CONCURRENCY_STEP,
  CONCURRENCY_BAR_MAX,
  MAX_RUNNING_PER_MARKET,
  SAME_SIDE_GAP_MS,
  AFTER_STOP_MS,
  SAME_SETUP_R,
} from "./signal-broadcast.server";

describe("engine config defaults match the live constants", () => {
  it("gate defaults equal signal-gate's constants (so unset = no change)", () => {
    expect(DEFAULT_ENGINE_CONFIG.gate).toEqual({
      minConfidence: POST_MIN_CONFIDENCE,
      minRecord: POST_MIN_RECORD,
      badEdge: POST_BAD_EDGE,
      minWinRate: POST_MIN_WINRATE,
      minWinRateTrades: POST_MIN_WINRATE_TRADES,
      quietMin: POST_QUIET_MIN,
    });
  });
  it("concurrency defaults equal signal-broadcast's constants", () => {
    expect(DEFAULT_ENGINE_CONFIG.concurrency).toEqual({
      free: CONCURRENCY_FREE,
      step: CONCURRENCY_STEP,
      barMax: CONCURRENCY_BAR_MAX,
      perMarket: MAX_RUNNING_PER_MARKET,
      sameSideGapMins: SAME_SIDE_GAP_MS / 60_000,
      afterStopMins: AFTER_STOP_MS / 60_000,
      sameSetupR: SAME_SETUP_R,
    });
  });
});

describe("cleanEngineConfig", () => {
  it("fills missing values from defaults and keeps a clean full config", () => {
    expect(cleanEngineConfig({})).toEqual(DEFAULT_ENGINE_CONFIG);
    expect(cleanEngineConfig(null)).toEqual(DEFAULT_ENGINE_CONFIG);
  });
  it("clamps out-of-range values to the bounds", () => {
    const c = cleanEngineConfig({
      gate: { minConfidence: 999, minWinRate: -1 },
      concurrency: { perMarket: 0, barMax: 1000 },
    });
    expect(c.gate.minConfidence).toBe(90);
    expect(c.gate.minWinRate).toBe(0.2);
    expect(c.concurrency.perMarket).toBe(1);
    expect(c.concurrency.barMax).toBe(90);
  });
  it("coerces numeric strings and rounds integer fields", () => {
    const c = cleanEngineConfig({ gate: { minConfidence: "73" }, concurrency: { free: "4" } });
    expect(c.gate.minConfidence).toBe(73);
    expect(c.concurrency.free).toBe(4);
  });
  it("strategy toggles are off by default, except trend follow (the Boss, 2026-12-02: on by default)", () => {
    expect(DEFAULT_ENGINE_CONFIG.strategies).toEqual({
      sniper: false,
      hedges: false,
      rangeHedge: false,
      patternsAlongside: false,
      trendTight: true,
    });
    expect(cleanEngineConfig({}).strategies).toEqual(DEFAULT_ENGINE_CONFIG.strategies);
  });
  it("keeps real booleans and ignores non-booleans for strategy toggles", () => {
    const c = cleanEngineConfig({ strategies: { hedges: true, rangeHedge: "yes", sniper: 1 } });
    expect(c.strategies.hedges).toBe(true);
    expect(c.strategies.rangeHedge).toBe(false);
    expect(c.strategies.sniper).toBe(false);
    expect(c.strategies.patternsAlongside).toBe(false);
  });
});

describe("rebate focus", () => {
  it("turns the other strategies and the AI desk wait off, and leaves the posting switch alone", async () => {
    const { rebateFocus, DEFAULT_ENGINE_CONFIG } = await import("./engine-config");
    const f = rebateFocus(DEFAULT_ENGINE_CONFIG);
    expect(f.strategies.sniper).toBe(false);
    expect(f.strategies.hedges).toBe(false);
    expect(f.strategies.rangeHedge).toBe(false);
    expect(f.strategies.patternsAlongside).toBe(false);
    expect(f.group.deskCheck).toBe(false);
    expect(f.group.posting).toBe(true);
  });
});

describe("chart time frames 1m to 60m", () => {
  it("lists every chart up to the chosen one, and steps with − and +", async () => {
    const { framesUpTo, applyFrameTap, DEFAULT_ENGINE_CONFIG } = await import("./engine-config");
    expect(framesUpTo(60)).toEqual(["1m", "5m", "15m", "1h"]);
    expect(framesUpTo(5)).toEqual(["1m", "5m"]);
    expect(framesUpTo(1)).toEqual(["1m"]);
    const down = applyFrameTap(DEFAULT_ENGINE_CONFIG, "ef:-1");
    expect(down.next?.frameMax).toBe(15);
    expect(applyFrameTap({ ...DEFAULT_ENGINE_CONFIG, frameMax: 1 }, "ef:-1").next).toBeNull();
    expect(applyFrameTap(DEFAULT_ENGINE_CONFIG, "ef:1").next).toBeNull();
    expect(applyFrameTap(DEFAULT_ENGINE_CONFIG, "ef:9").next).toBeNull();
  });
});
