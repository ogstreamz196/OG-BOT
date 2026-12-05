import { describe, expect, it } from "vitest";
import { nextSignalText } from "./next-signal";
import { shareCardLines, signalsView } from "./results-page";

describe("nextSignalText", () => {
  const at = (ms: number) => new Date(ms).toISOString();
  const next = { lo: at(60_000), mid: at(750_000), hi: at(3_600_000) };
  it("counts down to the middle of the estimate", () => {
    expect(nextSignalText(next, 0)).toBe("Next signal likely in 12:30");
    expect(nextSignalText({ ...next, mid: at(2 * 3600_000 + 5_000), hi: at(3 * 3600_000) }, 0)).toBe(
      "Next signal likely in 2:00:05",
    );
  });
  it("says any minute once the middle passes, then nothing", () => {
    expect(nextSignalText(next, 800_000)).toBe("Next signal any minute now");
    expect(nextSignalText(next, 3_700_000)).toBeNull();
    expect(nextSignalText(null, 0)).toBeNull();
  });
});

describe("share cards", () => {
  it("keeps the latest wins, newest first, after the spread", () => {
    const base = { market: "BTCUSD", label: "Bitcoin", unit: "points", pipSize: 1 } as const;
    const v = signalsView(
      { since: null, signals: 3, wins: 2, losses: 1, running: 0, cancelled: 0 },
      [
        { ...base, pips: 50, result: "won", at: 1 },
        { ...base, pips: -20, result: "lost", at: 2 },
        { ...base, pips: 80, result: "won", at: 3 },
      ],
      () => 5,
    );
    expect(v.recentWins.map((w) => w.pips)).toEqual([75, 45]);
  });
  it("words the card", () => {
    expect(
      shareCardLines({ label: "Bitcoin", figure: "+75 points", at: "2026-12-05T12:00:00Z", kind: "signal" }),
    ).toEqual({
      title: "Bitcoin signal won",
      figure: "+75 points",
      sub: "5 Dec 2026 · OG B0T Signals · signals.ogbot.co.uk",
    });
  });
});
