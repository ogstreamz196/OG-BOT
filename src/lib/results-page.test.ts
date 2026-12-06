import { describe, expect, it } from "vitest";
import { myTradesView, marketOf, money, signalsView, type SettledInput } from "./results-page";
import {
  checkAccess,
  helloFrom,
  mergeTrades,
  newKey,
  parseClosedHeader,
  parseKey,
  TRADES_KEPT,
  type CopiedTrade,
} from "./copier-keys";

const rec = { since: null, signals: 4, wins: 2, losses: 1, running: 1, cancelled: 0 };
const s = (over: Partial<SettledInput>): SettledInput => ({
  market: "BTCUSD",
  label: "Bitcoin",
  unit: "points",
  pips: 100,
  result: "won",
  at: 1,
  pipSize: 1,
  ...over,
});

describe("signalsView", () => {
  it("takes the spread off every settled signal and draws a running line", () => {
    const v = signalsView(
      rec,
      [
        s({ at: 3, pips: -50, result: "lost" }),
        s({ at: 1, pips: 100 }),
        s({ at: 2, market: "EURUSD", label: "EUR/USD", unit: "pips", pips: 20, pipSize: 0.0001 }),
      ],
      (market) => (market === "BTCUSD" ? 10 : 0.0002),
    );
    // 100 − 10, 20 − 2, −50 − 10
    expect(v.curve).toEqual([90, 108, 48]);
    expect(v.netPips).toBe(48);
    expect(v.spreadPips).toBe(22);
    expect(v.winRate).toBe(66.7);
    expect(v.best?.market).toBe("BTCUSD");
    expect(v.worst?.market).toBe("EURUSD");
    expect(v.streak).toEqual({ result: "lost", count: 1 });
  });

  it("counts the pips as they are when no spread was recorded", () => {
    const v = signalsView(rec, [s({ pips: 30 })], () => null);
    expect(v.netPips).toBe(30);
    expect(v.worst).toBeNull();
  });

  it("has no win rate before anything settles", () => {
    expect(signalsView({ ...rec, wins: 0, losses: 0 }, [], () => null).winRate).toBeNull();
  });
});

const t = (id: string, net: number, at: string, symbol = "XAUUSD.s"): CopiedTrade => ({
  id,
  symbol,
  direction: "BUY",
  net,
  at,
});

describe("myTradesView", () => {
  it("adds up the member's own trades in dollars, oldest first", () => {
    const v = myTradesView([
      t("2", -4, "2026-12-02T10:00:00Z", "BTCUSD"),
      t("1", 10.5, "2026-12-01T10:00:00Z"),
      t("3", 2, "2026-12-03T10:00:00Z"),
    ]);
    expect(v.curve).toEqual([10.5, 6.5, 8.5]);
    expect(v.net).toBe(8.5);
    expect(v.wins).toBe(2);
    expect(v.losses).toBe(1);
    expect(v.best).toEqual({ symbol: "XAUUSD", net: 12.5, trades: 2 });
    expect(v.worst?.symbol).toBe("BTCUSD");
    expect(v.recent[0].id).toBe("3");
  });

  it("only counts trades since the record's reset", () => {
    const v = myTradesView(
      [t("1", 5, "2026-11-01T00:00:00Z"), t("2", 3, "2026-12-02T00:00:00Z")],
      "2026-12-01T00:00:00Z",
    );
    expect(v.trades).toBe(1);
    expect(v.net).toBe(3);
  });

  it("names markets without the account's suffix", () => {
    expect(marketOf("XAUUSD.s")).toBe("XAUUSD");
    expect(marketOf("BTCUSD-ECN")).toBe("BTCUSD");
    expect(marketOf("EURUSD")).toBe("EURUSD");
    expect(money(-3)).toBe("−$3");
    expect(money(12.5)).toBe("+$12.50");
  });
});

describe("the bot's closed trades", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");

  it("reads the header and pulls future close times back to now", () => {
    const later = Math.floor(now / 1000) + 7200;
    const got = parseClosedHeader(`123|XAUUSD.s|B|-1.25|${later};bad;456|BTCUSD|S|3.10|1764900000`, now);
    expect(got).toEqual([
      { id: "123", symbol: "XAUUSD.S", direction: "BUY", net: -1.25, at: new Date(now).toISOString() },
      { id: "456", symbol: "BTCUSD", direction: "SELL", net: 3.1, at: new Date(1764900000_000).toISOString() },
    ]);
    expect(parseClosedHeader(null, now)).toBeUndefined();
    expect(parseClosedHeader("", now)).toEqual([]);
  });

  it("adds each ticket once and keeps the newest", () => {
    const a = t("1", 1, "2026-12-01T00:00:00Z");
    const first = mergeTrades(undefined, [a]);
    expect(first).toEqual({ trades: [a], changed: true });
    expect(mergeTrades(first.trades, [a]).changed).toBe(false);
    expect(mergeTrades(first.trades, []).changed).toBe(false);
    const many = Array.from({ length: TRADES_KEPT + 5 }, (_, i) =>
      t(String(i + 10), 1, new Date(now - i * 60_000).toISOString()),
    );
    const kept = mergeTrades(first.trades, many).trades;
    expect(kept).toHaveLength(TRADES_KEPT);
    expect(kept[0].id).toBe("10");
  });

  it("saves them on the key when the bot reports new ones, and they survive a reload", () => {
    const key = newKey("abcdef0123456789", "Sam", 30, now);
    const headers = new Headers({
      "x-copy-stick": "S1",
      "x-copy-account": "1234",
      "x-copy-instance": "i1",
      "x-copy-closed": "77|XAUUSD|S|4.20|1764900000",
    });
    const access = checkAccess(key, helloFrom(headers, now), now);
    expect(access.status).toBe("ok");
    if (access.status === "refused") return;
    expect(access.save).toBe(true);
    expect(access.key.trades?.[0]).toMatchObject({ id: "77", direction: "SELL", net: 4.2 });
    expect(parseKey(JSON.stringify(access.key))?.trades).toEqual(access.key.trades);
    // Nothing new reported: nothing to save for the trades.
    const again = checkAccess(access.key, helloFrom(headers, now + 1000), now + 1000);
    if (again.status === "refused") return;
    expect(again.save).toBe(false);
  });
});
