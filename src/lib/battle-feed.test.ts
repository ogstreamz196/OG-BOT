import { describe, expect, it } from "vitest";
import {
  addSending,
  BATTLE_PAGE,
  insertInOrder,
  keepOlderPages,
  keepSending,
  landLine,
  sendError,
  SENDING,
} from "./battle-feed";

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

describe("a line on its way", () => {
  const said = (n: number, content: string, user_id: string | null = "me") => ({
    ...line(n),
    content,
    user_id,
  });
  const mine = { ...said(0, "take that"), id: `${SENDING}1` };

  it("shows last at once and is swapped for the saved one, never doubled", () => {
    const shown = addSending([said(5, "hi", "them")], mine, Date.parse(line(3).created_at));
    expect(shown.map((l) => l.content)).toEqual(["hi", "take that"]);
    const landed = landLine(shown, said(6, "take that"));
    expect(landed.map((l) => l.id)).toEqual(["m5", "m6"]);
    expect(landLine(landed, said(6, "take that"))).toBe(landed);
  });
  it("isn't swapped for someone else saying the same", () => {
    const shown = addSending([], mine, Date.parse(line(3).created_at));
    expect(landLine(shown, said(4, "take that", "them"))).toHaveLength(2);
  });
  it("survives a refetch until it's in it", () => {
    const shown = addSending([said(1, "hi", "them")], mine, Date.parse(line(3).created_at));
    expect(keepSending([said(1, "hi", "them")], shown)).toHaveLength(2);
    expect(keepSending([said(1, "hi", "them"), said(4, "take that")], shown)).toHaveLength(2);
  });
});

describe("sendError", () => {
  it("says a dropped connection in plain words and keeps the server's own reasons", () => {
    expect(sendError(new TypeError("Failed to fetch"))).toMatch(/^No connection/);
    expect(sendError(new Error("Slow down"))).toBe("Slow down");
  });
});
