import { describe, expect, it } from "vitest";
import {
  contractMatches,
  effectiveStopDistance,
  floodMarketRoom,
  holdExpired,
  nextMaxOpen,
  openRiskOf,
  priceForUsdProfit,
  quoteCurrency,
  quoteToUsd,
  riskPctOf,
  riskPerLotUsd,
  sizeNormalLot,
  tp1Usd,
} from "./risk-sizing";

describe("tp1Usd", () => {
  it("grows by 50% per step of risk", () => {
    expect(tp1Usd(10)).toBe(10);
    expect(tp1Usd(25)).toBe(15);
    expect(tp1Usd(50)).toBe(22.5);
  });
});

describe("riskPctOf", () => {
  it("falls back to 10% for anything unknown", () => {
    expect(riskPctOf(25)).toBe(25);
    expect(riskPctOf("50")).toBe(50);
    expect(riskPctOf(12)).toBe(10);
    expect(riskPctOf(undefined)).toBe(10);
  });
});

describe("sizeNormalLot", () => {
  it("sizes gold from the live spread and stop, rounded down to 0.01", () => {
    // $1000 at 10% = $100 budget. Gold: ($5 stop + $0.35 spread) x 100 oz = $535 per lot, so $5.35 per 0.01 lot.
    // The budget would fit 0.18 lot, but normal trades are capped at 0.02, which risks $10.70.
    expect(
      sizeNormalLot({
        balance: 1000,
        riskPct: 10,
        openRiskUsd: 0,
        market: "XAUUSD",
        stopDistance: 5,
        spread: 0.35,
      }),
    ).toEqual({
      lot: 0.02,
      riskUsd: 10.7,
    });
  });
  it("returns null when even the smallest lot doesn't fit the unused budget", () => {
    expect(
      sizeNormalLot({
        balance: 150,
        riskPct: 10,
        openRiskUsd: 15,
        market: "BTCUSD",
        stopDistance: 200,
        spread: 17,
      }),
    ).toBeNull();
  });
  it("uses only the unused part of the account budget", () => {
    const fresh = sizeNormalLot({
      balance: 1000,
      riskPct: 50,
      openRiskUsd: 0,
      market: "BTCUSD",
      stopDistance: 100,
      spread: 17,
    });
    // $500 budget. $499.50 already at risk leaves $0.50, less than one bitcoin lot's $1.17 risk.
    const used = sizeNormalLot({
      balance: 1000,
      riskPct: 50,
      openRiskUsd: 499.5,
      market: "BTCUSD",
      stopDistance: 100,
      spread: 17,
    });
    expect(fresh?.lot).toBe(0.02);
    expect(used).toBeNull();
  });
  it("never sizes a stop inside four spreads (room for a market fill)", () => {
    expect(effectiveStopDistance(10, 17)).toBe(68);
    expect(effectiveStopDistance(100, 17)).toBe(100);
    // Gold: at least 5 spreads (2026-12-03).
    expect(effectiveStopDistance(1.84, 0.47, "XAUUSD")).toBeCloseTo(2.35);
    expect(effectiveStopDistance(1.84, 0.47, "BTCUSD")).toBe(1.88);
  });
  it("cuts a band lot so a wider stop risks the same dollars", async () => {
    const { lotForWiderStop } = await import("./risk-sizing");
    expect(lotForWiderStop(0.05, 1.88, 2.35)).toBe(0.04);
    expect(lotForWiderStop(0.05, 2.35, 2.35)).toBe(0.05);
    expect(lotForWiderStop(0.01, 1.88, 2.35)).toBe(0.01);
  });
});

describe("priceForUsdProfit", () => {
  it("puts TP1 at the price that earns the dollars after the spread", () => {
    // Gold 0.02 lot: $10 profit needs a $5 move (2 oz) plus the $0.35 spread paid out.
    expect(
      priceForUsdProfit({
        entry: 4000,
        direction: "BUY",
        usd: 10,
        lot: 0.02,
        market: "XAUUSD",
        spread: 0.35,
      }),
    ).toBeCloseTo(4005.35, 6);
    expect(
      priceForUsdProfit({
        entry: 4000,
        direction: "SELL",
        usd: 10,
        lot: 0.02,
        market: "XAUUSD",
        spread: 0.35,
      }),
    ).toBeCloseTo(3994.65, 6);
  });
});

describe("openRiskOf", () => {
  it("adds the risk of every open trade with its own market's spread", () => {
    const risk = openRiskOf(
      [
        { market: "XAUUSD", volume: 0.01, entry: 4000, stop: 3995 },
        { market: "BTCUSD", volume: 0.01, entry: 90000, stop: 89900 },
      ],
      { XAUUSD: 0.35, BTCUSD: 17 },
    );
    expect(risk).toBeCloseTo(0.01 * 5.35 * 100 + 0.01 * 117, 2);
  });
});

describe("pair contract sizes", () => {
  it("sizes EURUSD by its 100,000 unit contract", () => {
    // 0.0010 stop + 0.00010 spread = 0.0011 x 100,000 = $110 per lot.
    expect(riskPerLotUsd("EURUSD", 0.001, 0.0001)).toBeCloseTo(110, 6);
  });
});

describe("hold time and max trades", () => {
  it("closes a trade once its hold time has passed, never when there is no limit", () => {
    const opened = "2026-12-01T10:00:00Z";
    const at = (m: number) => Date.parse(opened) + m * 60_000;
    expect(holdExpired(opened, at(29), 30)).toBe(false);
    expect(holdExpired(opened, at(30), 30)).toBe(true);
    expect(holdExpired(opened, at(500), 0)).toBe(false);
    expect(holdExpired(null, at(500), 30)).toBe(false);
  });
  it("moves max trades in steps of 5, from 5 to 20", () => {
    expect(nextMaxOpen(5, 5)).toBe(10);
    expect(nextMaxOpen(20, 5)).toBe(20);
    expect(nextMaxOpen(5, -5)).toBe(5);
    expect(nextMaxOpen(6, 5)).toBe(10);
  });
});

describe("contractMatches and flood's per-market cap", () => {
  it("accepts only Vantage's contract size for the market, within half a percent", () => {
    expect(contractMatches("EURUSD", 100000)).toBe(true);
    expect(contractMatches("EURUSD", 10000)).toBe(false);
    expect(contractMatches("EURUSD", undefined)).toBe(false);
    expect(contractMatches("CL-OIL", 1000)).toBe(false); // not in the sizing list: never matches
  });
  it("keeps flood to two trades per market", () => {
    expect(floodMarketRoom(0)).toBe(true);
    expect(floodMarketRoom(1)).toBe(true);
    expect(floodMarketRoom(2)).toBe(false);
  });
});

describe("a waiting order must be near Vantage's price", () => {
  it("allows an entry within four stops or 0.6%, refuses one hundreds of dollars away", async () => {
    const { entryNearPrice } = await import("./risk-sizing");
    expect(entryNearPrice(4195, 4200, 3)).toBe(true); // $5 away, room $25.2
    expect(entryNearPrice(3638.99, 4200, 3)).toBe(false);
    expect(entryNearPrice(90_100, 91_000, 300)).toBe(true); // BTC: room 1200
    expect(entryNearPrice(89_000, 91_000, 300)).toBe(false);
    expect(entryNearPrice(4000, 0, 3)).toBe(true); // no price: no opinion
  });
});

describe("profit in other currencies (the Boss, 2026-12-01: crosses auto-trade too)", () => {
  it("knows the currency each market pays in", () => {
    expect(quoteCurrency("EURUSD")).toBe("USD");
    expect(quoteCurrency("GBPJPY")).toBe("JPY");
    expect(quoteCurrency("XAUEUR")).toBe("EUR");
    expect(quoteCurrency("GER40")).toBe("EUR");
    expect(quoteCurrency("US30")).toBe("USD");
  });
  it("turns it into dollars at the broker's rate", () => {
    expect(quoteToUsd("EURUSD", 1.1)).toBe(1);
    expect(quoteToUsd("USDJPY", 150)).toBeCloseTo(1 / 150, 10);
    expect(quoteToUsd("GBPJPY", 190, { USDJPY: 150 })).toBeCloseTo(1 / 150, 10);
    expect(quoteToUsd("EURAUD", 1.65, { AUDUSD: 0.66 })).toBe(0.66);
    expect(quoteToUsd("GBPNZD", 2.2)).toBeNaN(); // no NZDUSD rate: refused, never guessed
  });
  it("sizes a yen cross on dollars, not yen", () => {
    // 0.50 yen stop on GBPJPY at 150 yen a dollar: 0.5 x 100,000 / 150 = $333.33 a lot.
    expect(riskPerLotUsd("GBPJPY", 0.5, 0, 1 / 150)).toBeCloseTo(333.33, 1);
    expect(riskPerLotUsd("GBPJPY", 0.5, 0)).toBeNaN();
    // $10 profit at 0.01 lots on USDJPY at 150: a 1.5 yen move (plus the spread).
    expect(
      priceForUsdProfit({
        entry: 150,
        direction: "BUY",
        usd: 10,
        lot: 0.01,
        market: "USDJPY",
        spread: 0,
        quoteUsd: 1 / 150,
      }),
    ).toBeCloseTo(151.5, 6);
  });
  it("crosses are confirmed for trading at Vantage's contract sizes", () => {
    expect(contractMatches("GBPJPY", 100000)).toBe(true);
    expect(contractMatches("XAUEUR", 100)).toBe(true);
  });
});

describe("the $30 cap on any trade (the Boss, 2026-12-11)", () => {
  it("cuts silver's 0.05 lot so the stop loses $30 at most, and skips what can't fit", async () => {
    const { lotForMaxLoss, stopForMaxLoss } = await import("./risk-sizing");
    // Silver 5,000 oz a lot, 0.555 stop + 0.046 spread: $3,005 a lot → 0.05 would lose $150; $30 fits 0.009 → skip.
    expect(lotForMaxLoss(0.05, 3005)).toBeNull();
    // Gold at a 3.0 stop + 0.5 spread: $350 a lot, so $30 fits 0.0857 → 0.08.
    expect(lotForMaxLoss(0.15, 350)).toBe(0.08);
    expect(lotForMaxLoss(0.05, 350)).toBe(0.05);
    // An open silver sell at 0.01 lot: the $30 stop sits 0.554 above the entry (0.6 minus the spread).
    expect(stopForMaxLoss({ direction: "SELL", entry: 43.266, volume: 0.01 }, 5000, 0.046)).toBeCloseTo(43.82, 3);
  });
});
