import { describe, expect, it } from "vitest";
import { LEARN_MIN_TRADES, setupKey, setupScorecard, weakSetups } from "./hft-learning";

const trades = (n: number, profit: number, market = "BTCUSD", label = "Quick Scalp") =>
  Array.from({ length: n }, () => ({ market, label, profit }));

describe("HFT learning", () => {
  it("builds each setup's record and ignores trades with no profit", () => {
    const stats = setupScorecard([
      ...trades(3, 2),
      ...trades(1, -5),
      { market: "BTCUSD", label: "Quick Scalp", profit: null },
    ]);
    expect(stats).toHaveLength(1);
    expect(stats[0]).toMatchObject({ n: 4, wins: 3, net: 1, avg: 0.25 });
  });
  it("pauses a setup only once it has enough trades and loses on average", () => {
    const losing = setupScorecard(trades(LEARN_MIN_TRADES, -1));
    expect(weakSetups(losing).has(setupKey("BTCUSD", "Quick Scalp"))).toBe(true);
    const short = setupScorecard(trades(LEARN_MIN_TRADES - 1, -1));
    expect(weakSetups(short).size).toBe(0);
    const winning = setupScorecard(trades(LEARN_MIN_TRADES, 1));
    expect(weakSetups(winning).size).toBe(0);
  });
});
