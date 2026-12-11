import { describe, expect, it } from "vitest";
import { accountLines, strategyLines, strategyPnl } from "./copy-settings-bot.server";
import { LIVE_CARD_FOR_MS, liveCardDue } from "./copy-card-live.server";

const T = Date.UTC(2026, 11, 11, 12);
const iso = (ms: number) => new Date(ms).toISOString();

describe("per-strategy counter on the copy card", () => {
  it("adds closed and live open profit per strategy and lists every strategy", () => {
    const rows = strategyPnl(
      [
        { strategy: "ea", label: "", profit: 4.5, closed_at: iso(T - 60_000) },
        { strategy: "ea", label: "", profit: -2, closed_at: iso(T - 60_000) },
        { strategy: "flood", label: "", profit: -1.25, closed_at: iso(T - 60_000) },
        { strategy: "flood", label: "TEST", profit: 50, closed_at: iso(T - 60_000) },
        { strategy: "reversal", label: "", profit: 9, closed_at: iso(T - 10 * 86_400_000) },
        { strategy: null, label: "", profit: 3, closed_at: iso(T - 60_000) },
      ],
      [
        { strategy: "ea", profit: 1.1 },
        { strategy: "hedge", profit: null },
      ],
      T - 86_400_000,
    );
    const by = Object.fromEntries(rows.map((r) => [r.strategy, r]));
    expect(by.ea).toMatchObject({ usd: 3.6, trades: 2, open: 1 });
    expect(by.flood.usd).toBe(-1.25);
    expect(by.reversal.usd).toBe(0);
    expect(by.hedge).toMatchObject({ usd: 0, open: 1 });
    expect(by.other.usd).toBe(3);
    expect(rows.map((r) => r.strategy)).toContain("signal");
    const lines = strategyLines(rows);
    expect(lines).toContain("🤖 EA +$3.60 (1 open)");
    expect(lines).toContain("⚡ HFT −$1.25");
    expect(lines).toContain("🔄 Reversal +$0.00");
  });

  it("sits below the rebate and month lines and above the open trades", () => {
    const lines = accountLines({
      balance: 100,
      open: 0,
      wins: 0,
      losses: 0,
      form: [],
      rebate: { gbp: 1, lots: 2 },
      month: { pnlUsd: 1, rebateUsd: 1, hostingUsd: 1, netUsd: 1 },
      strategies: strategyPnl([], [], 0),
    });
    const at = (p: string) => lines.findIndex((l) => l.startsWith(p));
    expect(at("📊 Per strategy")).toBeGreaterThan(at("📊 Month after costs"));
    expect(at("📊 Per strategy")).toBeGreaterThan(at("💸 Rebate"));
    expect(at("📂 Open trades")).toBeGreaterThan(at("📡 Signals"));
  });
});

describe("live card refresh", () => {
  const ref = (agoMs: number) => ({ bot: "b", chat: 1, msg: 2, at: iso(T - agoMs) });
  it("re-draws about once a minute for a day after the card was used", () => {
    expect(liveCardDue(null, 0, T)).toBe("no card");
    expect(liveCardDue(ref(5_000), 0, T)).toBe("just used");
    expect(liveCardDue(ref(120_000), T - 10_000, T)).toBe("not yet");
    expect(liveCardDue(ref(120_000), T - 70_000, T)).toBeNull();
    expect(liveCardDue(ref(LIVE_CARD_FOR_MS + 1), 0, T)).toMatch(/day/);
  });
});
