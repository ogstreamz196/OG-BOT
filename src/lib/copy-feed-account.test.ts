import { describe, expect, it } from "vitest";
import { accountTradeSignals, signalSetupKey, type AccountTradeRow } from "./copy-feed";

const trade = (over: Partial<AccountTradeRow> = {}): AccountTradeRow => ({
  id: "t1",
  setup_key: "ETHUSD|BUY|3000.00|2950.00",
  market: "ETHUSD",
  direction: "BUY",
  volume: "0.10",
  entry: "3000",
  stop_loss: "2960",
  take_profit: "3080",
  confidence_pct: 72,
  status: "open",
  opened_at: "2026-12-06T09:00:00Z",
  closed_at: null,
  created_at: "2026-12-06T08:59:00Z",
  ...over,
});

describe("accountTradeSignals", () => {
  it("turns an open account trade into a live, filled feed entry at the account's own levels", () => {
    const [s] = accountTradeSignals([trade()], new Set());
    expect(s).toMatchObject({
      id: "acct-t1",
      market: "ETHUSD",
      active: true,
      filled: true,
      entry: 3000,
      stopNow: 2960,
      tp1: 3080,
      tp3: 3080,
      lots: 0.1,
      createdAt: "2026-12-06T09:00:00Z",
    });
  });

  it("keeps a closed trade but marks it over", () => {
    const [s] = accountTradeSignals([trade({ status: "closed", closed_at: "2026-12-06T10:00:00Z" })], new Set());
    expect(s.active).toBe(false);
    expect(s.closedAt).toBe("2026-12-06T10:00:00Z");
  });

  it("leaves out trades already in the feed as a signal, tests, unfilled and failed orders", () => {
    const rows = [
      trade({ id: "dup" }),
      trade({ id: "test", setup_key: "TEST|x" }),
      trade({ id: "pending", status: "pending" }),
      trade({ id: "failed", status: "failed" }),
      trade({ id: "unfilled", opened_at: null }),
      trade({ id: "ok", setup_key: "XAUUSD|SELL|2400.00|2410.00", market: "XAUUSD", direction: "SELL" }),
    ];
    const out = accountTradeSignals(rows, new Set(["ETHUSD|BUY|3000.00|2950.00"]));
    expect(out.map((s) => s.id)).toEqual(["acct-ok"]);
  });

  it("gives no lot when the account volume is missing", () => {
    expect(accountTradeSignals([trade({ volume: 0 })], new Set())[0].lots).toBeNull();
  });
});

describe("signalSetupKey", () => {
  it("matches the account trade's setup key format", () => {
    expect(signalSetupKey({ market: "ETHUSD", direction: "BUY", entry: 3000, stop: 2950, decimals: 2 })).toBe(
      "ETHUSD|BUY|3000.00|2950.00",
    );
    expect(signalSetupKey({ market: "EURUSD", direction: "SELL", entry: "1.0812", stop: 1.085, decimals: 5 })).toBe(
      "EURUSD|SELL|1.08120|1.08500",
    );
  });
});
