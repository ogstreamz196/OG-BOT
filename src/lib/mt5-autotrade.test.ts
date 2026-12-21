import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  announceText,
  dealResult,
  openedFromDeals,
  followAutoTrades,
  guardHiddenStops,
  hiddenStopHit,
  moveStopToEntry,
  moveTakeProfit,
  placeAutoTrade,
  clientIdFor,
  tradeRequest,
  type Mt5Trade,
} from "./mt5-autotrade.server";
import type { SignalPlan } from "./trade-signal-context.server";

const plan = (over: Partial<SignalPlan> = {}): SignalPlan => ({
  market: "XAUUSD",
  label: "XAU/USD (Gold)",
  feeds: {},
  style: "scalp",
  timeframe: "5M",
  direction: "BUY",
  entry: 2400.123,
  entryType: "market",
  stop: 2395.456,
  targets: [2403.789, 2406, 2410],
  confidencePct: 75,
  quality: "Clean",
  decimals: 2,
  pip: 0.1,
  expiresAt: "2026-10-28T12:00:00.000Z",
  ...over,
});

/** A tiny in-memory stand-in for the database. */
function fakeDb(settings: Record<string, string>, trades: Mt5Trade[] = []) {
  const tables: Record<string, Record<string, unknown>[]> = {
    site_content: Object.entries(settings).map(([key, value]) => ({ key, value })),
    mt5_trades: trades as unknown as Record<string, unknown>[],
  };
  const from = (name: string) => {
    const rows = (tables[name] ??= []);
    let filters: ((r: Record<string, unknown>) => boolean)[] = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;
    let pendingDelete = false;
    const q: Record<string, unknown> = {};
    const matches = () => rows.filter((r) => filters.every((f) => f(r)));
    q.select = () => q;
    q.order = () => q;
    q.limit = () => q;
    q.eq = (k: string, v: unknown) => {
      filters.push((r) => r[k] === v);
      if (pendingDelete) {
        const gone = new Set(matches());
        rows.splice(0, rows.length, ...rows.filter((r) => !gone.has(r)));
        pendingDelete = false;
        filters = [];
        return Promise.resolve({ error: null });
      }
      if (pendingUpdate) {
        for (const r of matches()) Object.assign(r, pendingUpdate);
        pendingUpdate = null;
        filters = [];
        return Promise.resolve({ error: null });
      }
      return q;
    };
    q.gte = () => q;
    q.in = (k: string, vs: unknown[]) => {
      filters.push((r) => vs.includes(r[k]));
      return q;
    };
    // Awaiting the query gives the matching rows.
    q.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
      Promise.resolve({ data: matches(), error: null }).then(ok, bad);
    q.maybeSingle = () => {
      if (pendingInsert) {
        const dup = rows.some((r) => r.setup_key === pendingInsert!.setup_key);
        if (dup) return Promise.resolve({ data: null, error: { code: "23505" } });
        const row = { id: `t${rows.length + 1}`, created_at: "now", ...pendingInsert };
        rows.push(row);
        return Promise.resolve({ data: row, error: null });
      }
      return Promise.resolve({ data: matches()[0] ?? null, error: null });
    };
    q.insert = (row: Record<string, unknown>) => {
      pendingInsert = row;
      return q;
    };
    q.delete = () => {
      pendingDelete = true;
      return q;
    };
    q.update = (patch: Record<string, unknown>) => {
      pendingUpdate = patch;
      return q;
    };
    return q;
  };
  return { db: { from } as never, tables };
}

// The broker's recorded bitcoin spread, as the watcher saves it (the spread is read live at each order).
const LIVE_SPREADS = JSON.stringify({
  v: 1,
  markets: { BTCUSD: { buckets: {}, last: { spread: 17, at: Date.now() } } },
});

type Call = { url: string; method: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
function metaApi(routes: Record<string, unknown>, status = 200) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { method: string; body?: string }) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
      const key = Object.keys(routes).find((k) => url.endsWith(k));
      return new Response(JSON.stringify(key ? routes[key] : null), { status: key ? status : 404 });
    }),
  );
}

beforeEach(() => {
  process.env.METAAPI_TOKEN = "tok";
  process.env.METAAPI_ACCOUNT_ID = "acc";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.METAAPI_TOKEN;
  delete process.env.METAAPI_ACCOUNT_ID;
});

describe("tradeRequest", () => {
  it("market orders: 0.01 lot, Quick Scalp as take profit, no stop at the broker", () => {
    expect(tradeRequest(plan(), "XAUUSD", "tag")).toEqual({
      actionType: "ORDER_TYPE_BUY",
      symbol: "XAUUSD",
      volume: 0.01,
      takeProfit: 2403.79,
      comment: "OG B0T",
      clientId: "OG_tag_1",
    });
  });
  it("limit and stop entries are pending orders that expire with the signal", () => {
    const sell = tradeRequest(plan({ direction: "SELL", entryType: "limit" }), "XAUUSD", "t");
    expect(sell).toMatchObject({
      actionType: "ORDER_TYPE_SELL_LIMIT",
      openPrice: 2400.12,
      expiration: { type: "ORDER_TIME_SPECIFIED", time: "2026-10-28T12:00:00.000Z" },
    });
    expect(tradeRequest(plan({ entryType: "stop" }), "XAUUSD", "t").actionType).toBe(
      "ORDER_TYPE_BUY_STOP",
    );
  });
});

describe("placeAutoTrade", () => {
  // Bitcoin only: gold is retired.
  const btc = (over: Partial<SignalPlan> = {}) =>
    plan({ market: "BTCUSD", label: "BTC/USD", ...over });
  it("does nothing until the Boss switches it on", async () => {
    metaApi({});
    const { db } = fakeDb({});
    expect(await placeAutoTrade(db, btc())).toBe("skipped: switched off");
    expect(calls).toHaveLength(0);
  });
  it("never trades bias calls, other markets or under 70%", async () => {
    metaApi({});
    const { db } = fakeDb({ "mt5.autotrade": "on" });
    expect(await placeAutoTrade(db, btc({ feeds: { bias: true } }))).toBe("skipped: bias call");
    expect(await placeAutoTrade(db, btc({ market: "US500" }))).toBe("skipped: market");
    expect(await placeAutoTrade(db, btc({ confidencePct: 69 }))).toBe("skipped: under 70%");
    expect(calls).toHaveLength(0);
    // A listed pair with no confirmed contract size from Vantage is never traded (metaApi answers 404 for its specification).
    metaApi({ "/account-information": { balance: 1000 } });
    // Inside London hours, so the crosses' session guard doesn't answer first.
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-02T12:00:00Z"));
    const eurSpreads = JSON.stringify({
      v: 1,
      markets: { EURUSD: { buckets: {}, last: { spread: 0.0001, at: Date.now() } } },
    });
    const { db: dbEur } = fakeDb({ "mt5.autotrade": "on", "signals.spreads": eurSpreads });
    expect(await placeAutoTrade(dbEur, btc({ market: "EURUSD", entry: 1.1, stop: 1.099 }))).toBe(
      "skipped: Vantage's contract size isn't confirmed for this pair",
    );
  });
  it("places the trade once per setup and records it", async () => {
    metaApi({
      "/account-information": { balance: 1000 },
      "/trade": { stringCode: "TRADE_RETCODE_DONE", orderId: "555", positionId: "555" },
    });
    const { db, tables } = fakeDb({ "mt5.autotrade": "on", "signals.spreads": LIVE_SPREADS });
    expect(await placeAutoTrade(db, btc())).toBe("opened");
    const order = calls.find((c) => c.url.endsWith("/trade"))!;
    expect(order.url).toBe(
      "https://mt-client-api-v1.new-york.agiliumtrade.ai/users/current/accounts/acc/trade",
    );
    // Sized from the live balance and risk setting (10% of $1,000, capped at 0.02 for a normal trade).
    expect(order.body).toMatchObject({ actionType: "ORDER_TYPE_BUY" });
    expect([0.01, 0.02]).toContain(order.body!.volume);
    expect(tables.mt5_trades[0]).toMatchObject({ status: "open", ticket: "555" });
    // The stop and the first take profit go to the broker, so the trade keeps both if the bot disconnects.
    expect(typeof order.body!.stopLoss).toBe("number");
    expect(typeof order.body!.takeProfit).toBe("number");
    expect(order.body!.takeProfit as number).toBeGreaterThan(order.body!.stopLoss as number);
    expect(tables.mt5_trades[0]).toMatchObject({ stop_loss: order.body!.stopLoss });
    // The same setup again (another scan pass): no second trade (same price as the open one, so the
    // only-add-to-winners rule turns it down first).
    expect(await placeAutoTrade(db, btc())).toMatch(
      /^skipped: (already traded|the open BTCUSD buys)/,
    );
    expect(calls.filter((c) => c.url.endsWith("/trade"))).toHaveLength(1);
  });
  it("records a broker rejection as failed", async () => {
    metaApi({
      "/account-information": { balance: 1000 },
      "/trade": { stringCode: "TRADE_RETCODE_INVALID_STOPS", message: "Invalid stops" },
    });
    const { db, tables } = fakeDb({ "mt5.autotrade": "on", "signals.spreads": LIVE_SPREADS });
    expect(await placeAutoTrade(db, btc())).toBe("failed: Invalid stops");
    expect(tables.mt5_trades[0]).toMatchObject({ status: "failed", error: "Invalid stops" });
  });
});

const trade = (over: Partial<Mt5Trade>): Mt5Trade => ({
  id: "t1",
  setup_key: "k",
  market: "XAUUSD",
  label: "Gold",
  symbol: "XAUUSD",
  direction: "BUY",
  order_type: "ORDER_TYPE_BUY",
  volume: 0.01,
  entry: 2400,
  stop_loss: 2395,
  take_profit: 2403,
  confidence_pct: 75,
  ticket: "9",
  status: "open",
  error: null,
  profit: null,
  expires_at: null,
  opened_at: null,
  closed_at: null,
  created_at: "now",
  ...over,
});

describe("followAutoTrades", () => {
  it("closes a position that's gone, with its real result", async () => {
    metaApi({
      "/positions": [],
      "/orders": [],
      "/history-deals/position/9": [
        { profit: 0, commission: -0.1 },
        { profit: 3.2, swap: -0.05 },
      ],
    });
    const { db, tables } = fakeDb({}, [trade({})]);
    expect(await followAutoTrades(db)).toBe(1);
    expect(tables.mt5_trades[0]).toMatchObject({ status: "closed", profit: 3.05 });
  });
  it("marks a filled pending order open, and leaves running trades alone", async () => {
    metaApi({ "/positions": [{ id: "9" }, { id: "10" }], "/orders": [] });
    const { db, tables } = fakeDb({}, [
      trade({ status: "pending" }),
      trade({ id: "t2", ticket: "10", setup_key: "k2" }),
    ]);
    expect(await followAutoTrades(db)).toBe(1);
    expect(tables.mt5_trades.map((t) => t.status)).toEqual(["open", "open"]);
  });
  it("judges nothing when MetaApi can't be read", async () => {
    metaApi({ "/positions": [], "/orders": [] }, 500);
    const { db, tables } = fakeDb({}, [trade({})]);
    expect(await followAutoTrades(db)).toBe(0);
    expect(tables.mt5_trades[0].status).toBe("open");
  });
});

describe("copy bot posts", () => {
  it("open and close messages", () => {
    expect(announceText(trade({}), "opened")).toBe(
      "🟢 I have placed a buy on XAUUSD @ 0.01 lot\n⚖️ Now: $0.00",
    );
    expect(announceText(trade({}), "opened", 1.2)).toContain("📈 Now: +$1.20 in profit");
    expect(announceText(trade({}), "opened", -0.8)).toContain("📉 Now: −$0.80 in loss");
    const closed = announceText(trade({ status: "closed", profit: 3.05 }), "closed");
    expect(closed).toContain("✅ CLOSED IN PROFIT");
    expect(closed).toContain("+$3.05");
    expect(announceText(trade({ profit: -5 }), "closed")).toContain("−$5.00");
  });
  it("adds up profit, swap and commission", () => {
    expect(dealResult([{ profit: 10 }, { swap: -1.255, commission: -0.5 }])).toBe(8.25);
  });
  it("takes the opened time from the entry deal", () => {
    expect(
      openedFromDeals([
        { entryType: "DEAL_ENTRY_OUT", time: "2026-12-21T07:04:00Z" },
        { entryType: "DEAL_ENTRY_IN", time: "2026-12-21T07:03:00Z" },
      ]),
    ).toBe("2026-12-21T07:03:00.000Z");
    expect(openedFromDeals([{ profit: 1 }])).toBeNull();
  });
});

describe("the hidden stop (no stop loss at Vantage)", () => {
  const sig = {
    market: "XAUUSD",
    label: "Gold",
    direction: "BUY" as const,
    entry: 2400,
    stop: 2395,
    tp1: 2403,
    tp2: 2406,
    tp3: 2410,
    pip: 0.1,
    decimals: 2,
  };
  const KEY = "XAUUSD|BUY|2400.00|2395.00";

  it("a buy is stopped on the bid, a sell on the ask", () => {
    expect(hiddenStopHit({ direction: "BUY", stop_loss: 2395 }, { bid: 2395, ask: 2395.3 })).toBe(
      true,
    );
    expect(hiddenStopHit({ direction: "BUY", stop_loss: 2395 }, { bid: 2395.1, ask: 2395.3 })).toBe(
      false,
    );
    expect(hiddenStopHit({ direction: "SELL", stop_loss: 2405 }, { bid: 2404.8, ask: 2405 })).toBe(
      true,
    );
    expect(
      hiddenStopHit({ direction: "SELL", stop_loss: 2405 }, { bid: 2404.5, ask: 2404.9 }),
    ).toBe(false);
    expect(hiddenStopHit({ direction: "BUY", stop_loss: null }, { bid: 1, ask: 2 })).toBe(false);
  });

  it("a trailing stop moves only our record; a take profit move sends only the TP", async () => {
    metaApi({ "/trade": { stringCode: "TRADE_RETCODE_DONE" } });
    const { db, tables } = fakeDb({}, [trade({ setup_key: KEY, ticket: "71" })]);
    expect(await moveStopToEntry(db, sig, 2401)).toBe("hidden stop moved to 2401");
    expect(calls).toHaveLength(0);
    expect(tables.mt5_trades[0]).toMatchObject({ stop_loss: 2401 });
    expect(await moveTakeProfit(db, sig, 2404.5)).toBe("take profit moved to 2404.5");
    expect(calls[0].body).toEqual({
      actionType: "POSITION_MODIFY",
      positionId: "71",
      takeProfit: 2404.5,
    });
  });

  it("closes at market when Vantage's bid reaches the hidden stop", async () => {
    metaApi({
      "/symbols/XAUUSD/current-price": { bid: 2394.9, ask: 2395.2 },
      "/trade": { stringCode: "TRADE_RETCODE_DONE" },
    });
    const { db } = fakeDb({}, [trade({ setup_key: KEY, ticket: "81" })]);
    expect(await guardHiddenStops(db)).toBe(1);
    expect(calls.find((c) => c.url.endsWith("/trade"))?.body).toEqual({
      actionType: "POSITION_CLOSE_ID",
      positionId: "81",
    });
  });

  it("leaves it alone above the stop, and closes it when its signal has ended", async () => {
    metaApi({
      "/symbols/BTCUSD/current-price": { bid: 90_500, ask: 90_520 },
      "/trade": { stringCode: "TRADE_RETCODE_DONE" },
    });
    const btcKey = "BTCUSD|BUY|90000.00|89500.00";
    const btcTrade = trade({
      market: "BTCUSD",
      setup_key: btcKey,
      ticket: "91",
      stop_loss: 89_500,
    });
    const live = fakeDb({}, [btcTrade]);
    expect(await guardHiddenStops(live.db)).toBe(0);
    expect(calls.some((c) => c.url.endsWith("/trade"))).toBe(false);
    // The signal ran out of time (expired): the position closes at market.
    const ended = fakeDb({}, [{ ...btcTrade, ticket: "92" }]);
    ended.tables.trade_signals = [
      {
        ...sig,
        market: "BTCUSD",
        entry: 90_000,
        stop: 89_500,
        sender_worker: "trade",
        status: "expired",
      },
    ];
    expect(await guardHiddenStops(ended.db)).toBe(1);
  });
});

describe("MetaApi's clientId format", () => {
  it("strategy_position_order, alphanumeric, short enough with the comment", () => {
    const id = clientIdFor(`ogb${Date.now().toString(36)}`);
    expect(id).toMatch(/^OG_[A-Za-z0-9]{1,10}_1$/);
    // With the "OG B0T" comment: 30 characters at most.
    expect(id.length + "OG B0T".length).toBeLessThanOrEqual(30);
    expect(clientIdFor("--")).toBe("OG_0_1");
  });
});

describe("the Boss's one-off test trade", () => {
  it("a buy enters on the ask, TP above, hidden stop the same distance below", async () => {
    const { testTradeLevels } = await import("./mt5-autotrade.server");
    expect(testTradeLevels("BUY", { bid: 90_000, ask: 90_020 }, 100)).toEqual({
      entry: 90_020,
      takeProfit: 90_120,
      stop: 89_920,
    });
    expect(testTradeLevels("SELL", { bid: 90_000, ask: 90_020 }, 100)).toEqual({
      entry: 90_000,
      takeProfit: 89_900,
      stop: 90_100,
    });
  });

  it("places once from a fresh request, never from a stale one, with the broker stop", async () => {
    const { maybeTestTrade } = await import("./mt5-autotrade.server");
    metaApi({
      "/symbols/BTCUSD/current-price": { bid: 90_000, ask: 90_020 },
      "/trade": { stringCode: "TRADE_RETCODE_DONE", positionId: "777" },
    });
    const now = Date.now();
    const fresh = fakeDb({
      "mt5.testTrade": JSON.stringify({ market: "BTCUSD", at: new Date(now).toISOString() }),
    });
    expect(await maybeTestTrade(fresh.db, now)).toMatch(/^opened BUY BTCUSD 0\.01/);
    // The request is gone: it can't place twice.
    expect(fresh.tables.site_content).toHaveLength(0);
    expect(await maybeTestTrade(fresh.db, now)).toBe("none");
    const order = calls.find((c) => c.url.endsWith("/trade"))!.body!;
    expect(order).toMatchObject({ actionType: "ORDER_TYPE_BUY", volume: 0.01 });
    expect(typeof order.stopLoss).toBe("number");
    // (The price may come from an earlier test's cached quote: check the distances.)
    const row = fresh.tables.mt5_trades[0] as Record<string, number | string>;
    expect(row).toMatchObject({ status: "open", ticket: "777", label: "TEST" });
    expect(Number(order.takeProfit) - Number(row.entry)).toBeCloseTo(100, 6);
    expect(Number(row.entry) - Number(row.stop_loss)).toBeCloseTo(100, 6);

    const stale = fakeDb({
      "mt5.testTrade": JSON.stringify({ at: new Date(now - 11 * 60_000).toISOString() }),
    });
    expect(await maybeTestTrade(stale.db, now)).toBe("stale request");
    expect(await maybeTestTrade(fakeDb({}).db, now)).toBe("none");
  });
});

describe("realForm: the tally from the Boss's real closed trades (2026-12-01)", () => {
  it("won when it made money, lost when it lost, flat and test trades left out", async () => {
    const { realForm } = await import("./mt5-autotrade.server");
    expect(
      realForm([
        { profit: "-18.3", label: "XAG/USD" },
        { profit: "0.76", label: "XAU/USD" },
        { profit: 0, label: "XAU/USD" },
        { profit: "5", label: "TEST" },
      ]),
    ).toEqual(["lost", "won"]);
  });
});
