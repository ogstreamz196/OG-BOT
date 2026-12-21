import { describe, expect, it } from "vitest";
import { BATTLE_PAGE, insertInOrder, keepOlderPages } from "./battle-feed";

const line = (n: number) => ({
  id: `m${n}`,
  created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
});

describe("insertInOrder", () => {
  it("puts a late line above the reply that beat it", () => {
    expect(insertInOrder([line(1), line(3)], line(2)).map((l) => l.id)).toEqual(["m1", "m2", "m3"]);
  });
  it("appends the newest and ignores one already there", () => {
    const lines = [line(1), line(2)];
    expect(insertInOrder(lines, line(3)).map((l) => l.id)).toEqual(["m1", "m2", "m3"]);
    expect(insertInOrder(lines, line(2))).toBe(lines);
  });
});

describe("keepOlderPages", () => {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => line(from + i));
  it("keeps older pages when the newest page is refetched", () => {
    const merged = keepOlderPages(range(50, 50 + BATTLE_PAGE), range(0, 140));
    expect(merged.map((l) => l.id)).toEqual(range(0, 50 + BATTLE_PAGE).map((l) => l.id));
  });
  it("drops the cache once the history was cleared or fits on one page", () => {
    expect(keepOlderPages([], range(0, 20))).toEqual([]);
    expect(keepOlderPages([line(30)], range(0, 20))).toEqual([line(30)]);
  });
});
