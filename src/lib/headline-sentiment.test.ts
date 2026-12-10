import { describe, expect, it } from "vitest";
import type { Instrument } from "./trade-signal";
import {
  CATALYST_BONUS,
  HEADLINE_WINDOW_MIN,
  catalystFrom,
  classifyHeadline,
  freshShock,
  headlinePush,
  headlineTopics,
  headlineVerdict,
  marketPushFor,
  parseHubHeadlines,
  type Headline,
} from "./headline-sentiment";

const gold: Instrument = { label: "Gold", code: "XAUUSD", asset: "metal" };
const btc: Instrument = { label: "Bitcoin", code: "BTCUSD", asset: "crypto" };
const usdjpy: Instrument = { label: "USD/JPY", code: "USDJPY", asset: "forex" };
const eurusd: Instrument = { label: "EUR/USD", code: "EURUSD", asset: "forex" };

const now = 1_765_000_000_000;
const mins = (n: number) => n * 60_000;
const h = (title: string, topic: string, agoMin = 5): Headline => ({
  at: now - mins(agoMin),
  topic,
  title,
});

describe("classifyHeadline", () => {
  it("reads risk-off, risk-on, strong and weak dollar", () => {
    expect(classifyHeadline("Gold surges as war fears grip markets").risk).toBe(-1);
    expect(classifyHeadline("Stocks rally to record high on relief").risk).toBe(1);
    expect(classifyHeadline("Fed signals another rate hike as inflation stays hot").usd).toBe(1);
    expect(classifyHeadline("Dollar falls after dovish Fed hints at a rate cut").usd).toBe(-1);
  });
  it("marks a sudden shock", () => {
    expect(classifyHeadline("Breaking: missile strike reported near the capital").shock).toBe(true);
    expect(classifyHeadline("Major crypto exchange hacked, withdrawals halted").shock).toBe(true);
    expect(classifyHeadline("Gold edges up slightly in quiet trade").shock).toBe(false);
  });
  it("cancels to neutral when both sides appear", () => {
    expect(classifyHeadline("Markets rally then crash in wild session").risk).toBe(0);
  });
});

describe("headlineTopics", () => {
  it("keeps crypto headlines off gold", () => {
    expect(headlineTopics(gold)).toEqual(["gold", "usd"]);
    expect(headlineTopics(btc)).toEqual(["crypto", "usd"]);
    expect(headlineTopics(usdjpy)).toEqual(["usd"]);
  });
});

describe("marketPushFor", () => {
  it("lifts gold on risk-off and a weaker dollar", () => {
    expect(marketPushFor(gold, { shock: false, risk: -1, usd: -1 })).toBe(1);
    expect(marketPushFor(gold, { shock: false, risk: 1, usd: 1 })).toBe(-1);
  });
  it("lifts crypto on risk-on and a weaker dollar", () => {
    expect(marketPushFor(btc, { shock: false, risk: 1, usd: -1 })).toBe(1);
  });
  it("reads a dollar move through the forex pair", () => {
    expect(marketPushFor(usdjpy, { shock: false, risk: 0, usd: 1 })).toBe(1); // USD base, stronger -> up
    expect(marketPushFor(eurusd, { shock: false, risk: 0, usd: 1 })).toBe(-1); // USD quote, stronger -> down
  });
});

describe("headlinePush", () => {
  it("leans only when a clear fresh cluster agrees", () => {
    const bullish = [
      h("Gold jumps as war escalates in the region", "gold"),
      h("Safe-haven demand lifts gold amid crisis", "gold"),
    ];
    expect(headlinePush(bullish, gold, now).push).toBe(1);
  });
  it("stays quiet on a single stray headline", () => {
    expect(headlinePush([h("Gold rises on crisis fears", "gold")], gold, now).push).toBe(0);
  });
  it("stays quiet on a tug of war", () => {
    const mixed = [
      h("Gold climbs as recession fears mount", "gold"),
      h("Gold slips as dollar surges on rate hike bets", "gold"),
    ];
    expect(headlinePush(mixed, gold, now).push).toBe(0);
  });
  it("ignores stale headlines", () => {
    const old = [
      h("Gold jumps as war escalates", "gold", HEADLINE_WINDOW_MIN + 30),
      h("Safe-haven demand lifts gold amid crisis", "gold", HEADLINE_WINDOW_MIN + 40),
    ];
    expect(headlinePush(old, gold, now).push).toBe(0);
  });
  it("ignores headlines on another market's topic", () => {
    const crypto = [
      h("Bitcoin soars to a record high on risk appetite", "crypto"),
      h("Ethereum rallies as crypto optimism returns", "crypto"),
    ];
    expect(headlinePush(crypto, gold, now).push).toBe(0);
  });
});

describe("headlineVerdict", () => {
  it("is with or against the trade's direction", () => {
    expect(headlineVerdict("BUY", 1)).toBe("with");
    expect(headlineVerdict("SELL", 1)).toBe("against");
    expect(headlineVerdict("BUY", 0)).toBeNull();
  });
});

describe("freshShock", () => {
  it("flags a very recent breaking shock on the market's topic", () => {
    const shock = [h("Breaking: missile strike sends gold soaring", "gold", 3)];
    expect(freshShock(shock, gold, now)).toContain("Breaking news");
  });
  it("ignores an old shock or one on another topic", () => {
    expect(freshShock([h("Missile strike reported", "gold", 120)], gold, now)).toBeNull();
    expect(freshShock([h("Crypto exchange hacked", "crypto", 2)], gold, now)).toBeNull();
  });
});

describe("catalystFrom", () => {
  it("is aligned only when both sources agree with the trade", () => {
    expect(catalystFrom("with", "with")).toBe("aligned");
  });
  it("is opposed only when both sources are against", () => {
    expect(catalystFrom("against", "against")).toBe("opposed");
  });
  it("is null when the sources disagree or one is missing", () => {
    expect(catalystFrom("with", "against")).toBeNull();
    expect(catalystFrom("with", null)).toBeNull();
    expect(catalystFrom(null, "against")).toBeNull();
    expect(catalystFrom(null, null)).toBeNull();
  });
  it("keeps the bonus small", () => {
    expect(CATALYST_BONUS).toBeLessThanOrEqual(5);
  });
});

describe("parseHubHeadlines", () => {
  it("reads the hub shape and drops junk", () => {
    const out = parseHubHeadlines({
      headlines: [
        { at: now, topic: "gold", title: "Gold rises", url: "https://x", source: "Reuters" },
        { at: "nope", topic: "gold", title: "bad time" },
        { at: now, topic: "", title: "no topic" },
      ],
    });
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe("Gold rises");
  });
  it("is empty for the wrong shape", () => {
    expect(parseHubHeadlines(null)).toEqual([]);
    expect(parseHubHeadlines({ events: [] })).toEqual([]);
  });
});
