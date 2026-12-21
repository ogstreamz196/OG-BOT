import { describe, expect, it } from "vitest";
import {
  awardWithStreak,
  calibrateAward,
  estimateRoastFloor,
  nextStreak,
  settleScore,
  streakBonus,
} from "./community.functions";

describe("settleScore", () => {
  const generic = "Ok go fuck ur mum";
  it("keeps the judge's zero instead of paying the keyword floor", () => {
    expect(estimateRoastFloor(generic)).toBeGreaterThanOrEqual(3);
    expect(settleScore(0, generic)).toBe(0);
    expect(settleScore(1, generic)).toBe(1);
    expect(settleScore(7, "whatever")).toBe(7);
  });
  it("falls back to the floor only when the judge never answered", () => {
    expect(settleScore(null, generic)).toBe(estimateRoastFloor(generic));
  });
});

describe("awardWithStreak", () => {
  it("never pays the streak bonus for a line that won nothing", () => {
    expect(awardWithStreak(0, 3, 0)).toBe(0);
    expect(awardWithStreak(0, 3, 5)).toBe(0);
  });
  it("adds the bonus to a winning line", () => {
    expect(awardWithStreak(5, 2, 0)).toBe(7);
  });
});

describe("estimateRoastFloor", () => {
  it("recognises clear insults when the judge is out", () => {
    expect(estimateRoastFloor("Ok go fuck ur mum")).toBeGreaterThanOrEqual(3);
    expect(estimateRoastFloor("Suck her left testical")).toBeGreaterThanOrEqual(3);
    expect(estimateRoastFloor("Dese nuts on ur mums chin")).toBeGreaterThanOrEqual(3);
    expect(
      estimateRoastFloor("I will put two O and a big 1 in ur mums bum"),
    ).toBeGreaterThanOrEqual(3);
  });

  it("does not reward normal messages, diagnostics, or profanity without a target", () => {
    expect(estimateRoastFloor("hello everyone")).toBe(0);
    expect(estimateRoastFloor("why did you run out of room again")).toBe(0);
    expect(estimateRoastFloor("this is fucking brilliant")).toBe(0);
  });
});

describe("calibrateAward", () => {
  it("gives nothing for empty or repeated messages", () => {
    expect(calibrateAward(8, "   ", 0, false)).toBe(0);
    expect(calibrateAward(8, "same line", 0, true)).toBe(0);
  });

  it("does not award random chat", () => {
    expect(calibrateAward(0, "how is everyone doing today?", 0, false, () => 0)).toBe(0);
  });

  it("pays nothing for generic insults the judge rates 1-2", () => {
    expect(calibrateAward(1, "you are rubbish", 0, false, () => 0.9)).toBe(0);
    expect(calibrateAward(2, "you are rubbish", 0, false, () => 0)).toBe(0);
    expect(calibrateAward(2, "you are rubbish", 0, false, () => 0.99)).toBe(0);
  });

  it("keeps one-word grunts at zero", () => {
    expect(calibrateAward(0, "lol", 0, false)).toBe(0);
  });

  it("randomises drops inside quality bands", () => {
    expect(calibrateAward(3, "a decent original roast line", 0, false, () => 0)).toBe(1);
    expect(calibrateAward(3, "a decent original roast line", 0, false, () => 0.99)).toBe(2);
    expect(calibrateAward(7, "a strong original roast line", 0, false, () => 0)).toBe(4);
    expect(calibrateAward(7, "a strong original roast line", 0, false, () => 0.99)).toBe(7);
  });

  it("reserves the biggest drops for exceptional insults", () => {
    expect(calibrateAward(10, "an elite devastating original punchline", 8, false, () => 0)).toBe(
      7,
    );
    expect(
      calibrateAward(10, "an elite devastating original punchline", 8, false, () => 0.99),
    ).toBe(10);
  });
});

describe("daily streaks", () => {
  it("starts a streak on the first battle", () => {
    expect(nextStreak(0, null, "2026-09-29").days).toBe(1);
  });
  it("extends on consecutive days", () => {
    expect(nextStreak(2, "2026-09-28", "2026-09-29").days).toBe(3);
  });
  it("keeps the streak within the same day", () => {
    expect(nextStreak(3, "2026-09-29", "2026-09-29").days).toBe(3);
  });
  it("resets after a missed day", () => {
    expect(nextStreak(5, "2026-09-26", "2026-09-29").days).toBe(1);
  });
  it("pays bonuses at 3 and 7 days only", () => {
    expect(streakBonus(2)).toBe(0);
    expect(streakBonus(3)).toBe(2);
    expect(streakBonus(7)).toBe(3);
  });
});

import { shapeDailyReward, BATTLE_DAILY_CAP_TENTHS } from "./community.functions";
describe("hidden daily battle ceiling", () => {
  it("caps the day at 2 coins", () => {
    expect(BATTLE_DAILY_CAP_TENTHS).toBe(20);
    expect(shapeDailyReward(10, 19)).toBe(1);
    expect(shapeDailyReward(10, 20)).toBe(0);
  });
  it("always pays the first insult at least 0.5 coin", () => {
    expect(shapeDailyReward(1, 0)).toBe(5);
    expect(shapeDailyReward(9, 0)).toBe(9);
  });
  it("pays small increments after the first", () => {
    expect(shapeDailyReward(10, 5)).toBe(2);
    expect(shapeDailyReward(1, 5)).toBe(1);
  });
  it("pays nothing for non-scoring lines", () => {
    expect(shapeDailyReward(0, 0)).toBe(0);
  });
});
