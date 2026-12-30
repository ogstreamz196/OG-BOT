import { describe, expect, it } from "vitest";
import {
  BTC_FLOOD,
  closerTp,
  floodCard,
  floodLevels,
  floodPicks,
  floodSlots,
  breakEvenStop,
  floodTrailStop,
  floodHoursOk,
  floodSessionOff,
  floodSpreadOk,
  rangeBox,
  rangeFloodStop,
  rangeFloodUsd,
  rangeGrid,
  trendAllows,
  marketBenched,
  probationDue,
  bossBenched,
  hourBenched,
  streakPaused,
  BENCH_PF,
  sideBenched,
} from "./flood-rules";

const plan = {
  direction: "BUY" as const,
  entry: 4000,
  stop: 3996,
  targets: [4004, 4008, 4012],
  confidencePct: 80,
};

describe("flood mode (the Boss, 2026-12-01)", () => {
  it("fills the slots left of 10 after the HFT trades", () => {
    expect(floodSlots(0, 10)).toBe(10);
    expect(floodSlots(7, 10)).toBe(3);
    expect(floodSlots(12, 10)).toBe(0);
  });
  it("halves the stop and puts the targets at 1R, 2R, 3R of it", () => {
    expect(floodLevels(plan, 2)).toMatchObject({ stop: 3998, targets: [4002, 4004, 4006] });
    expect(floodLevels({ ...plan, direction: "SELL", stop: 4004 }, 2)).toMatchObject({
      stop: 4002,
      targets: [3998, 3996, 3994],
    });
  });
  it("shows the flood levels on the card", () => {
    const card = [
      "🟢 I'm gonna buy 🥇 XAU/USD now at 4000.00",
      "🛑 My stop loss will be 3996.00",
      "🎯 Open take profit",
      "⏱ 1M · 💪 80%",
    ].join("\n");
    expect(floodCard(card, floodLevels(plan, 2), 2).split("\n").slice(1)).toEqual([
      "🛑 My stop loss will be 3998.00",
      "🎯 I'll take profit at 4002.00",
      "⏱ 1M · 💪 80% · 🌊 Flood",
    ]);
  });
  it("picks real trades at 70% or more, strongest first", () => {
    const s = (c: number, bias = false) => ({
      plan: { ...plan, confidencePct: c, feeds: bias ? { bias: true } : {} },
    });
    expect(
      floodPicks([s(72), null, s(90, true), s(65), s(88)]).map((x) => x.plan.confidencePct),
    ).toEqual([88, 72]);
  });
});

describe("the limit order book (2 per pair, no total cap, strongest first)", () => {
  it("no total cap: only 2 per pair", async () => {
    const { limitOrdersMax, limitBookChoice } = await import("./flood-rules");
    expect(limitOrdersMax(150)).toBe(Number.POSITIVE_INFINITY);
    // 2 on each of 8 pairs already waiting: a 9th pair still goes in.
    const pairs = ["XAUUSD", "BTCUSD", "EURUSD", "GBPUSD", "XAGUSD", "USOUSD", "USDJPY", "AUDUSD"];
    const book = pairs.flatMap((m, i) => [
      { id: m + "a", market: m, confidence: 80 },
      { id: m + "b", market: m, confidence: 75 + i },
    ]);
    expect(limitBookChoice(book, "NZDUSD", 71, limitOrdersMax(150))).toEqual({ place: true });
  });
  it("a third on one pair only goes in by replacing that pair's weakest", async () => {
    const { limitBookChoice, limitOrdersMax } = await import("./flood-rules");
    const pair = [
      { id: "g1", market: "EURUSD", confidence: 80 },
      { id: "g2", market: "EURUSD", confidence: 72 },
    ];
    expect(limitBookChoice(pair.slice(0, 1), "EURUSD", 60, limitOrdersMax())).toEqual({
      place: true,
    });
    expect(limitBookChoice(pair, "EURUSD", 71, limitOrdersMax()).place).toBe(false);
    expect(limitBookChoice(pair, "EURUSD", 76, limitOrdersMax())).toEqual({
      place: true,
      replace: "g2",
    });
  });
});

describe("trimPendingBook (the Boss's 2026-12-05 screenshot: ~70 BTC sell limits)", () => {
  it("keeps the strongest three per market and side, then the oldest (3 since 2026-12-07)", async () => {
    const { trimPendingBook } = await import("./flood-rules");
    const o = (id: string, market: string, direction: string, confidence: number, min: number) => ({
      id,
      market,
      direction,
      confidence,
      createdAt: new Date(Date.UTC(2026, 11, 5, 4, min)).toISOString(),
    });
    const book = [
      o("a", "BTCUSD", "SELL", 70, 1),
      o("b", "BTCUSD", "SELL", 80, 2),
      o("c", "BTCUSD", "SELL", 70, 3),
      o("d", "BTCUSD", "SELL", 60, 4),
      o("e", "BTCUSD", "BUY", 50, 5),
      o("f", "XAUUSD", "SELL", 50, 6),
    ];
    expect(
      trimPendingBook(book)
        .map((x) => x.id)
        .sort(),
    ).toEqual(["d"]);
  });
});

describe("both sides of a market (the Boss, 2026-12-05)", () => {
  it("mirrors a waiting order on the other side of the price, same distances", async () => {
    const { mirrorLimit } = await import("./flood-rules");
    const buy = {
      direction: "BUY" as const,
      entry: 3597,
      stop: 3592,
      targets: [3604, 3604, 3604] as [number, number, number],
      decimals: 2,
      feeds: {},
    };
    const sell = mirrorLimit(buy, 3600)!;
    expect(sell).toMatchObject({
      direction: "SELL",
      entry: 3603,
      stop: 3608,
      targets: [3596, 3596, 3596],
    });
    expect(sell.feeds).toMatchObject({ mirror: true });
    expect(mirrorLimit(buy, 3597)).toBeNull();
  });
  it("counts the per-pair slots per side, so buys and sells can both wait", async () => {
    const { limitBookChoice } = await import("./flood-rules");
    const book = [
      { id: "1", market: "EURUSD", confidence: 80, direction: "BUY" },
      { id: "2", market: "EURUSD", confidence: 80, direction: "BUY" },
    ];
    expect(limitBookChoice(book, "EURUSD", 70, Infinity, "SELL")).toEqual({ place: true });
    expect(limitBookChoice(book, "EURUSD", 70, Infinity, "BUY").place).toBe(false);
  });
  it("lets a waiting order go the other way on a pair, never the same way", async () => {
    const { doublesUp } = await import("./pair-guards");
    const open = [{ market: "EURAUD", direction: "BUY" as const }];
    expect(doublesUp({ market: "EURAUD", direction: "SELL" }, open, true)).toBeNull();
    expect(doublesUp({ market: "EURAUD", direction: "BUY" }, open, true)).not.toBeNull();
  });
});

describe("bitcoin flood, tighter (the Boss, 2026-12-07)", () => {
  const btc = {
    direction: "BUY" as const,
    entry: 45500,
    stop: 43500,
    targets: [47500, 49500, 51500],
    confidencePct: 82,
    market: "BTCUSD",
    entryType: "limit",
  };
  it("waits half as far from the price and takes profit at 0.3 of the stop", () => {
    // price 46000, limit 500 below → 250 below; stop distance 2000 × 0.3 = 600.
    expect(floodLevels(btc, 2, 46000)).toMatchObject({
      entry: 45750,
      stop: 45150,
      targets: [46350, 46950, 47550],
    });
    const sell = { ...btc, direction: "SELL" as const, entry: 46500, stop: 48500 };
    expect(floodLevels(sell, 2, 46000)).toMatchObject({
      entry: 46250,
      stop: 46850,
      targets: [45650, 45050, 44450],
    });
  });
  it("never goes under the minimum distance", () => {
    expect(floodLevels({ ...btc, stop: 45300 }, 2, 46000)).toMatchObject({
      entry: 45750,
      stop: 45750 - BTC_FLOOD.minDist,
      targets: [
        45750 + BTC_FLOOD.minDist,
        45750 + 2 * BTC_FLOOD.minDist,
        45750 + 3 * BTC_FLOOD.minDist,
      ],
    });
  });
  it("leaves market orders, wrong-side limits and a missing price where they are", () => {
    expect(floodLevels({ ...btc, entryType: "market" }, 2, 46000).entry).toBe(45500);
    expect(floodLevels(btc, 2, 45000).entry).toBe(45500);
    expect(floodLevels(btc, 2).entry).toBe(45500);
  });
  it("gold and forex keep their levels", () => {
    expect(floodLevels({ ...plan, market: "XAUUSD", entryType: "limit" }, 2, 4010)).toMatchObject({
      entry: 4000,
      stop: 3998,
      targets: [4002, 4004, 4006],
    });
  });
});

describe("closerTp (bitcoin flood's take profit at the broker)", () => {
  it("picks the take profit nearer the entry, on either side", () => {
    expect(closerTp(45000, "BUY", 45217, 45113)).toBe(45113);
    expect(closerTp(45000, "BUY", 45050, 45113)).toBe(45050);
    expect(closerTp(45000, "SELL", 44783, 44887)).toBe(44887);
  });
  it("ignores a target on the wrong side or missing", () => {
    expect(closerTp(45000, "BUY", 45217, 44900)).toBe(45217);
    expect(closerTp(45000, "BUY", 45217, Number.NaN)).toBe(45217);
    expect(closerTp(45000, "BUY", Number.NaN, 45113)).toBe(45113);
  });
});

describe("ranging flood levels (the Boss, 2026-12-07)", () => {
  it("aims for $2 per 0.01 lot", () => {
    expect(rangeFloodUsd(0.01)).toBe(2);
    expect(rangeFloodUsd(0.03)).toBe(6);
  });
  it("puts the stop about as far as the take profit", () => {
    // Bitcoin 0.01 lot: $2 is a $200 move, plus a $17 spread.
    expect(rangeFloodStop(217, 17)).toBeCloseTo(184.45, 2);
  });
  it("skips when the spread eats too much of the move", () => {
    expect(rangeFloodStop(2.5, 1)).toBeNull();
    expect(rangeFloodStop(0, 0.5)).toBeNull();
  });
});

describe("range box and grid (the Boss, 2026-12-07)", () => {
  // 60 one-minute candles bouncing between 100 and 110 (12 up, 12 down).
  const cs = Array.from({ length: 60 }, (_, i) => {
    const up = Math.floor(i / 12) % 2 === 0;
    const c = up ? 109 : 101;
    return { h: up ? 110 : 102, l: up ? 108 : 100, c };
  });
  it("finds the range", () => {
    expect(rangeBox(cs)).toEqual({ top: 110, bottom: 100, height: 10 });
  });
  it("isn't a range when price trends through", () => {
    const trend = Array.from({ length: 60 }, (_, i) => ({
      h: 100 + i + 1,
      l: 100 + i,
      c: 100 + i + 0.5,
    }));
    expect(rangeBox(trend)).toBeNull();
  });
  it("lays sells under the top and buys over the bottom, sized from the range", () => {
    const g = rangeGrid({ top: 110, bottom: 100, height: 10 }, 105, 0.2, 2);
    expect(g.filter((o) => o.direction === "SELL").map((o) => o.entry)).toEqual([
      109.5, 108.5, 107.5,
    ]);
    expect(g.filter((o) => o.direction === "BUY").map((o) => o.entry)).toEqual([
      100.5, 101.5, 102.5,
    ]);
    const top = g.find((o) => o.direction === "SELL")!;
    expect(top.stop).toBe(112);
    expect(top.tp).toBe(105.5);
  });
  it("lays nothing when the spread eats the move", () => {
    expect(rangeGrid({ top: 110, bottom: 100, height: 10 }, 105, 2, 2)).toEqual([]);
  });
});

describe("flood quality (the Boss, 2026-12-09)", () => {
  const at = (h: number) => Date.UTC(2026, 11, 9, h, 30);
  it("trades gold flood only in London hours", () => {
    expect(floodHoursOk("XAUUSD", at(9))).toBe(true);
    expect(floodHoursOk("XAUUSD", at(3))).toBe(false);
    expect(floodHoursOk("XAUUSD", at(18))).toBe(false);
    expect(floodHoursOk("BTCUSD", at(3))).toBe(true);
  });
  it("skips wide spreads", () => {
    expect(floodSpreadOk("XAUUSD", 0.5)).toBe(true);
    expect(floodSpreadOk("XAUUSD", 0.9)).toBe(false);
  });
  it("only trades with a clean 15-minute trend", () => {
    expect(trendAllows("BUY", { direction: "SELL", quality: "Clean" })).toBe(false);
    expect(trendAllows("BUY", { direction: "SELL", quality: "Choppy" })).toBe(true);
    expect(trendAllows("SELL", null)).toBe(true);
  });
  it("switches off a market-session that keeps losing", () => {
    const sess = (ms: number) => (new Date(ms).getUTCHours() < 7 ? "asia" : "day");
    const rows = Array.from({ length: 30 }, (_, i) => ({
      market: "XAUUSD",
      opened_at: new Date(Date.UTC(2026, 11, 1 + (i % 7), 3)).toISOString(),
      profit: i % 3 === 0 ? 5 : -4,
    }));
    expect(floodSessionOff(rows, "XAUUSD", sess, at(3))).toBe(true);
    expect(floodSessionOff(rows, "XAUUSD", sess, at(10))).toBe(false);
    expect(floodSessionOff(rows.slice(0, 10), "XAUUSD", sess, at(3))).toBe(false);
  });
  it("moves the stop to break-even plus the spread once up by the stop distance", () => {
    expect(breakEvenStop({ direction: "BUY", entry: 100, stop: 98 }, 101, 0.5)).toBeNull();
    expect(breakEvenStop({ direction: "BUY", entry: 100, stop: 98 }, 102, 0.5)).toBe(100.5);
    expect(breakEvenStop({ direction: "SELL", entry: 100, stop: 102 }, 98, 0.5)).toBe(99.5);
    expect(breakEvenStop({ direction: "BUY", entry: 100, stop: 100.5 }, 105, 0.5)).toBeNull();
  });
});

describe("flood trail from clear of the spread (the Boss, 2026-12-10; keeps more from 2026-12-20)", () => {
  const b = { direction: "BUY" as const, entry: 3800, stop: 3795 };
  it("waits until the trade is clear of the spread", () => {
    expect(floodTrailStop(b, 3800.9, 0.5)).toBeNull();
  });
  it("then locks 80% of the gain and only moves forward", () => {
    expect(floodTrailStop(b, 3801, 0.5)).toBeCloseTo(3800.8);
    expect(floodTrailStop(b, 3802, 0.5)).toBeCloseTo(3801.6);
    expect(floodTrailStop({ ...b, stop: 3801.6 }, 3802, 0.5)).toBeNull();
    expect(floodTrailStop({ ...b, stop: 3801.6 }, 3803, 0.5)).toBeCloseTo(3802.4);
    expect(floodTrailStop({ direction: "SELL", entry: 50000, stop: 50200 }, 49950, 17)).toBeCloseTo(
      49960,
    );
  });
});

describe("keep learning: the bench and probation (the Boss, 2026-12-10)", () => {
  const row = (i: number, profit: number) => ({
    market: "XAUJPY",
    opened_at: new Date(Date.UTC(2026, 11, 1, i)).toISOString(),
    profit,
  });
  it("benches a market losing money and winning under 40% of its last trades", () => {
    const losing = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => row(i, i % 4 === 0 ? 3 : -5));
    expect(marketBenched(losing, "XAUJPY")).toBe(true);
    expect(marketBenched(losing.slice(0, 5), "XAUJPY")).toBe(false); // too few to judge
    const winning = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => row(i, i % 2 ? 4 : -3));
    expect(marketBenched(winning, "XAUJPY")).toBe(false);
  });
  it("benches a record that wins often but loses more than it wins (the 2026-12-20 grid)", () => {
    // 10 of 20 win $2, 10 lose $4: 50% won, so the old win-rate test let it trade on.
    const grid = Array.from({ length: 20 }, (_, i) => row(i, i % 2 ? 2 : -4));
    expect(marketBenched(grid, "XAUJPY")).toBe(true);
    expect(BENCH_PF).toBe(0.9);
    // Losing a little with wins nearly paying for losses stays on.
    const close = Array.from({ length: 20 }, (_, i) => row(i, i % 2 ? 3.8 : -4));
    expect(marketBenched(close, "XAUJPY")).toBe(false);
  });
  it("pauses after 4 losses in a row for 2 hours", () => {
    const now = Date.UTC(2026, 11, 20, 13);
    const t = (minsAgo: number, profit: number) => ({
      market: "BTCUSD",
      opened_at: new Date(now - (minsAgo + 5) * 60_000).toISOString(),
      closed_at: new Date(now - minsAgo * 60_000).toISOString(),
      profit,
    });
    const streak = [t(10, -4), t(20, -3), t(30, -4), t(40, -3), t(50, 2)];
    expect(streakPaused(streak, "BTCUSD", now)).toBe(true);
    expect(streakPaused(streak, "BTCUSD", now + 3 * 3_600_000)).toBe(false); // the pause is over
    expect(streakPaused([t(10, -4), t(20, 1), t(30, -4), t(40, -3)], "BTCUSD", now)).toBe(false);
    expect(streakPaused(streak.slice(0, 3), "BTCUSD", now)).toBe(false); // only 3
  });
  it("lets one test trade through every 4 hours", () => {
    const now = Date.UTC(2026, 11, 10, 12);
    expect(probationDue(null, now)).toBe(true);
    expect(probationDue(now - 3 * 3_600_000, now)).toBe(false);
    expect(probationDue(now - 4 * 3_600_000, now)).toBe(true);
  });
});

describe("the bench by hour (the Boss, 2026-12-10)", () => {
  it("benches a market's losing hour and leaves its other hours trading", () => {
    const at = (day: number, h: number) => new Date(Date.UTC(2026, 11, day, h, 5)).toISOString();
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => ({
        market: "XAUUSD",
        opened_at: at(i + 1, 19),
        profit: i % 5 === 0 ? 4 : -5,
      })),
      ...Array.from({ length: 10 }, (_, i) => ({
        market: "XAUUSD",
        opened_at: at(i + 1, 13),
        profit: i % 3 === 0 ? -5 : 4,
      })),
    ];
    expect(hourBenched(rows, "XAUUSD", Date.UTC(2026, 11, 12, 19, 30))).toBe(true);
    expect(hourBenched(rows, "XAUUSD", Date.UTC(2026, 11, 12, 13, 30))).toBe(false);
  });
});

describe("each side judged on its own, and quicker (the Boss, 2026-12-20)", () => {
  const at = (i: number) => new Date(Date.UTC(2026, 11, 20, 10, i)).toISOString();
  const row = (i: number, direction: string, profit: number) => ({
    market: "XAUUSD",
    direction,
    opened_at: at(i),
    closed_at: at(i),
    profit,
  });
  it("benches gold buys that keep losing while its sells win", () => {
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => row(i, "BUY", -5)),
      ...Array.from({ length: 14 }, (_, i) => row(10 + i, "SELL", 3)),
    ];
    expect(sideBenched(rows, "XAUUSD", "BUY")).toBe(true);
    expect(sideBenched(rows, "XAUUSD", "SELL")).toBe(false);
  });
  it("reacts on the last 10 trades, not 20", () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => row(i, "SELL", 4)),
      ...Array.from({ length: 10 }, (_, i) => row(20 + i, "SELL", -2)),
    ];
    expect(marketBenched(rows, "XAUUSD")).toBe(false);
    expect(sideBenched(rows, "XAUUSD", "SELL")).toBe(true);
  });
  it("needs at least 5 trades on a side", () => {
    const rows = Array.from({ length: 4 }, (_, i) => row(i, "BUY", -5));
    expect(sideBenched(rows, "XAUUSD", "BUY")).toBe(false);
  });
});

describe("the Boss's bench", () => {
  it("keeps gold in yen off and leaves the rest alone", () => {
    expect(bossBenched("XAUJPY")).toBe(true);
    expect(bossBenched("xaujpy")).toBe(true);
    expect(bossBenched("XAUUSD")).toBe(false);
    expect(bossBenched("BTCUSD")).toBe(false);
  });
});
