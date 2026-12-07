import { describe, expect, it } from "vitest";
import { isManualPosition, manualReview, manualTrailStop } from "./manual-trades.server";

describe("each signal reviews every manual trade in profit", () => {
  const base = {
    direction: "BUY" as const,
    signalDirection: "BUY" as const,
    price: 100,
    signalStopDistance: 2,
    stop: 0,
  };
  it("on the signal's pair: same way reopens with the signal's stop, the other way banks", () => {
    expect(manualReview({ ...base, sameMarket: true })).toEqual({ action: "reopen", stop: 98 });
    expect(manualReview({ ...base, sameMarket: true, signalDirection: "SELL" })).toEqual({
      action: "bank",
    });
  });
  it("on any other pair: reopens, keeping its stop while it's behind the price", () => {
    expect(manualReview({ ...base, sameMarket: false, signalDirection: "SELL", stop: 99 })).toEqual(
      {
        action: "reopen",
        stop: 99,
      },
    );
    expect(manualReview({ ...base, sameMarket: false, stop: 101 })).toEqual({
      action: "reopen",
      stop: null,
    });
    expect(manualReview({ ...base, sameMarket: false, direction: "SELL", stop: 101 })).toEqual({
      action: "reopen",
      stop: 101,
    });
  });
});
import { groupShows } from "./signal-broadcast.server";

describe("manual trades trail like the bot's own", () => {
  const base = { direction: "BUY" as const, entry: 100, spread: 0.1, stop: 0 };
  it("waits until the gain covers the spread", () => {
    expect(manualTrailStop({ ...base, price: 100.3 })).toBeNull();
  });
  it("moves the stop past the entry, then keeps half the gain", () => {
    expect(manualTrailStop({ ...base, price: 100.5 })).toBeCloseTo(100.1);
    expect(manualTrailStop({ ...base, price: 102 })).toBeCloseTo(101);
  });
  it("never goes backwards", () => {
    expect(manualTrailStop({ ...base, price: 102, stop: 101.2 })).toBeNull();
  });
  it("works for sells", () => {
    expect(manualTrailStop({ ...base, direction: "SELL", price: 98 })).toBeCloseTo(99);
  });
  it("tells the Boss's trades from the bot's", () => {
    const bot = new Set(["7"]);
    expect(isManualPosition({ id: "7" }, bot)).toBe(false);
    expect(isManualPosition({ id: "8", comment: "OG B0T" }, bot)).toBe(false);
    expect(isManualPosition({ id: "9" }, bot)).toBe(true);
    expect(isManualPosition({ id: "10", comment: "OG B0T (manual)" }, bot)).toBe(true);
  });
});

describe("the group only sees active trades", () => {
  it("posts filled trades, never limit orders or turned-down setups", () => {
    expect(groupShows("opened")).toBe("entered");
    expect(groupShows("pending order placed")).toBe("no");
    expect(groupShows("skipped: under 70%")).toBe("no");
    expect(groupShows("failed: x")).toBe("no");
    expect(groupShows("skipped: switched off")).toBe("as_signal");
    expect(groupShows(undefined)).toBe("as_signal");
  });
});

describe("the posted card says the trade is in", () => {
  it("turns the plan into the done tense", async () => {
    const { journalCard } = await import("./trade-signal-tracker.server");
    const text = journalCard(
      "🟢 I'm gonna buy XAUUSD now at 4,200.50\n🛑 My stop loss will be 4,195.00\n🎯 I'll take profit at 4,210.00",
      [],
      null,
      true,
    );
    expect(text).toContain("🟢 I've bought XAUUSD at 4,200.50");
    expect(text).toContain("🛑 My stop loss is 4,195.00");
    expect(text).not.toMatch(/gonna/);
  });
});

describe("gold's lot cap and the card's tally", () => {
  it("gold never goes above 0.08 lot (2026-12-03); other markets are left alone", async () => {
    const { cappedLot } = await import("./risk-sizing");
    expect(cappedLot("XAUUSD", 0.5)).toBe(0.08);
    expect(cappedLot("XAUUSD", 0.05)).toBe(0.05);
    expect(cappedLot("XAUUSD", 0.1)).toBe(0.08);
    expect(cappedLot("BTCUSD", 0.5)).toBe(0.5);
  });
  it("the card counts the account's own closed trades", async () => {
    const { accountTally } = await import("./copy-settings-bot.server");
    const row = (profit: number, at: string, label = "") => ({
      market: "EURUSD",
      volume: 0.02,
      label,
      profit,
      closed_at: at,
    });
    const t = accountTally(
      [
        row(-2, "2026-12-02T07:10:00Z"),
        row(3, "2026-12-02T07:00:00Z"),
        row(-1, "2026-12-02T07:20:00Z"),
        row(9, "2026-12-02T07:30:00Z", "TEST"),
        row(5, "2026-11-30T07:00:00Z"),
      ],
      Date.parse("2026-12-01T00:00:00Z"),
    );
    expect(t).toEqual({ wins: 1, losses: 2, form: ["✅", "🛑", "🛑"] });
  });
});

describe("the scan log says why setups weren't taken", () => {
  it("counts the account's reasons, markets and numbers left out", async () => {
    const { summariseRun } = await import("./signal-scan-log");
    const run = summariseRun(0, [
      { market: "BTCUSD", frame: "5m", outcome: "waiting_entry", detail: "pending order placed" },
      {
        market: "EURUSD",
        frame: "5m",
        outcome: "not_active",
        detail: "skipped: HFT has learned this setup loses money on EURUSD",
      },
      {
        market: "BTCUSD",
        frame: "5m",
        outcome: "waiting_entry",
        detail: "skipped: HFT has learned this setup loses money on BTCUSD",
      },
      { market: "GBPUSD", frame: "1m", outcome: "waiting" },
    ]);
    expect(run.reasons).toEqual({
      "skipped: HFT has learned this setup loses money": 2,
      "pending order placed": 1,
    });
  });
});

describe("no 2-per-pair cap on bitcoin and gold (2026-12-02)", () => {
  it("limit orders, open trades and reversals pile on for BTC and gold, 2 for the rest", async () => {
    const { limitBookChoice } = await import("./flood-rules");
    const { floodMarketRoom } = await import("./risk-sizing");
    const { reversalRoom } = await import("./signal-broadcast.server");
    const book = (m: string) => [
      { id: "a", market: m, confidence: 90 },
      { id: "b", market: m, confidence: 90 },
    ];
    expect(limitBookChoice(book("BTCUSD"), "BTCUSD", 80, Infinity)).toEqual({ place: true });
    expect(limitBookChoice(book("XAUUSD"), "XAUUSD", 80, Infinity)).toEqual({ place: true });
    expect(limitBookChoice(book("EURUSD"), "EURUSD", 80, Infinity).place).toBe(false);
    expect(floodMarketRoom(5, "XAUUSD")).toBe(true);
    expect(floodMarketRoom(2, "EURUSD")).toBe(false);
    expect(reversalRoom([{ reversal: true }, { reversal: true }], "XAUUSD")).toBe(true);
  });
});

describe("only add to winners (2026-12-02)", () => {
  it("no averaging down on open trades, no limit orders stacked at one price", async () => {
    const { stackBlock } = await import("./flood-rules");
    const buy = (entry: number) => ({ market: "XAUUSD", direction: "BUY" as const, entry });
    const sell = (entry: number) => ({ market: "BTCUSD", direction: "SELL" as const, entry });
    // Gold buy open at 3664.91: another buy lower is averaging down, higher by a spread is fine.
    expect(stackBlock(buy(3662), [{ status: "open", entry: 3664.91 }], 0.46, 4.9)).toMatch(
      /not|aren't/,
    );
    expect(stackBlock(buy(3665.5), [{ status: "open", entry: 3664.91 }], 0.46, 4.9)).toBeNull();
    // BTC sells: lower than the open ones is fine, higher is adding to a loser.
    expect(stackBlock(sell(59400), [{ status: "open", entry: 59500 }], 17, 110)).toBeNull();
    expect(stackBlock(sell(59490), [{ status: "open", entry: 59420 }], 17, 110)).not.toBeNull();
    // Waiting orders keep a whole stop apart (2026-12-03), and at most 3 wait per market and side (2026-12-07).
    expect(stackBlock(sell(59650), [{ status: "pending", entry: 59588.76 }], 17, 110)).toMatch(
      /waits/,
    );
    expect(stackBlock(sell(59700), [{ status: "pending", entry: 59588.76 }], 17, 110)).toBeNull();
    expect(stackBlock(sell(59650), [], 17, 110)).toBeNull();
    const three = [
      { status: "pending", entry: 59100 },
      { status: "pending", entry: 59300 },
      { status: "pending", entry: 59500 },
    ];
    expect(stackBlock(sell(59900), three, 17, 110)).toMatch(/3 BTCUSD sell orders already wait/);
    // The cluster that stopped out together: gold buy limits 3 points apart on a 2.35-point stop.
    expect(stackBlock(buy(4180), [{ status: "pending", entry: 4183 }], 0.47, 2.35)).toBeNull();
    expect(stackBlock(buy(4182), [{ status: "pending", entry: 4183 }], 0.47, 2.35)).toMatch(
      /waits/,
    );
  });
});

describe("HFT keeps to the card's lot range (2026-12-03)", () => {
  it("raises to the bottom, cuts to the top", async () => {
    const { lotInBand } = await import("./copy-feed");
    expect(lotInBand("large", 0.01)).toBe(0.1);
    expect(lotInBand("large", 0.3)).toBe(0.3);
    expect(lotInBand("large", 0.9)).toBe(0.5);
    expect(lotInBand("small", 0.02)).toBe(0.02);
    expect(lotInBand("medium", 0.01)).toBe(0.05);
    expect(lotInBand("medium", 0.3)).toBe(0.15);
  });
});

describe("less database load (2026-12-03)", () => {
  it("a shadow's candle mark alone is saved every 10 minutes", async () => {
    const { saveMark } = await import("./signal-shadows.server");
    expect(saveMark(-Infinity, 60_000)).toBe(true);
    expect(saveMark(0, 9 * 60_000)).toBe(false);
    expect(saveMark(0, 10 * 60_000)).toBe(true);
  });
  it("the spread model keeps six significant figures", async () => {
    const { sig6, addReading, parseSpreads } = await import("./broker-quotes.server");
    expect(sig6(17.010000000002037)).toBe(17.01);
    expect(sig6(0.00012345678)).toBe(0.000123457);
    const m = addReading(parseSpreads(null), "BTCUSD", 17.010000000002037, Date.now());
    expect(m.markets.BTCUSD.overall?.avg).toBe(17.01);
  });
});

describe("a banked manual trade waits for a pullback (2026-12-03)", () => {
  it("half the banked gain back, at least two spreads", async () => {
    const { manualPullback } = await import("./manual-trades.server");
    expect(manualPullback({ direction: "BUY", entry: 100, price: 110, spread: 1 })).toBe(105);
    expect(manualPullback({ direction: "SELL", entry: 55000, price: 54000, spread: 17 })).toBe(
      54500,
    );
    expect(manualPullback({ direction: "BUY", entry: 100, price: 100.5, spread: 1 })).toBe(98.5);
  });
});

describe("Meta trade SL trails behind the last closed 1-minute candle (2026-12-04)", () => {
  it("a sell's stop goes a spread above the previous candle's top once it breaks down, never closes", async () => {
    const { candleTrailStop, lastClosedMinute } = await import("./manual-trades.server");
    // The Boss's BTC sell at 52,972, his stop at 53,306, price 52,827, spread 17.
    const base = { direction: "SELL" as const, entry: 52972, spread: 17, stop: 53306 };
    expect(candleTrailStop({ ...base, price: 52827, prev: { h: 52940, l: 52800 } })).toBe(52957);
    // Not broken down far enough yet: left alone.
    expect(candleTrailStop({ ...base, price: 52930, prev: { h: 52990, l: 52900 } })).toBeNull();
    // Never closer than 4 spreads to the price.
    expect(candleTrailStop({ ...base, price: 52827, prev: { h: 52830, l: 52800 } })).toBe(52895);
    // Only forwards: a stop the Boss moved tighter is kept.
    expect(
      candleTrailStop({ ...base, stop: 52900, price: 52827, prev: { h: 52940, l: 52800 } }),
    ).toBeNull();
    // A buy trails under the candle's bottom.
    expect(
      candleTrailStop({
        direction: "BUY",
        entry: 100,
        spread: 0.1,
        stop: 0,
        price: 101,
        prev: { h: 100.9, l: 100.6 },
      }),
    ).toBeCloseTo(100.5);
    const now = 9.5 * 60_000;
    expect(
      lastClosedMinute(
        [
          { t: 9 * 60_000, h: 5, l: 4 },
          { t: 8 * 60_000, h: 3, l: 2 },
        ],
        now,
      ),
    ).toEqual({ t: 8 * 60_000, h: 3, l: 2 });
  });
});
