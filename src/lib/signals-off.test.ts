import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { safetyRead, signalsOff, signalsQuiet } from "./signals-off";

const src = (p: string) => readFileSync(p, "utf8");

describe("signals off means off", () => {
  it("is off only when posting is off and EA MODE isn't trading", () => {
    expect(signalsOff(false, false)).toBe(true);
    expect(signalsOff(true, false)).toBe(false);
    expect(signalsOff(false, true)).toBe(false);
  });
  it("never goes quiet while something is live, or when a read failed", () => {
    const o = { posting: false, eaMode: false, liveSignals: 0, liveTrades: 0 };
    expect(signalsQuiet(o)).toBe(true);
    expect(signalsQuiet({ ...o, posting: true })).toBe(false);
    expect(signalsQuiet({ ...o, liveSignals: 1 })).toBe(false);
    expect(signalsQuiet({ ...o, liveTrades: 1 })).toBe(false);
    expect(signalsQuiet({ ...o, liveTrades: null })).toBe(false);
  });
  it("always lets the reads that look after positions through", () => {
    expect(safetyRead("/positions")).toBe(true);
    expect(safetyRead("/orders")).toBe(true);
    expect(safetyRead("/account-information")).toBe(false);
    expect(safetyRead("/symbols/BTCUSD/current-price")).toBe(false);
  });
  it("every repeating caller checks it", () => {
    for (const f of [
      "src/lib/mt5-autotrade.server.ts",
      "src/lib/broker-candles.server.ts",
      "src/lib/broker-quotes.server.ts",
      "src/lib/trade-signal-context.server.ts",
      "src/routes/api/public/trade-signal-watch.ts",
      "tools/signal-engine/engine.ts",
    ])
      expect(src(f), f).toContain("signals-off");
  });
});
