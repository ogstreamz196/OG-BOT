import { beforeEach, expect, it, vi } from "vitest";
import {
  byDay,
  forgetChat,
  keepChat,
  openChatId,
  readHistory,
  setOpenChat,
  titleOf,
} from "./og-history";

const kept = new Map<string, string>();
let room = Infinity;
vi.stubGlobal("window", {
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > room) throw new Error("full");
      kept.set(k, v);
    },
  },
});
const ask = (content: string) => [{ role: "user" as const, content }];
beforeEach(() => {
  kept.clear();
  room = Infinity;
});

it("keeps each person's chats apart, newest first, and only once something was asked", () => {
  keepChat("a", "1", [{ role: "assistant", content: "hi" }]);
  expect(readHistory("a")).toEqual([]);
  keepChat("a", "1", ask("What's for dinner?"), 10);
  keepChat("a", "2", ask("Second"), 20);
  keepChat("a", "1", ask("What's for dinner?"), 30); // only looked at: stays where it was
  expect(readHistory("a").map((c) => c.id)).toEqual(["2", "1"]);
  keepChat("a", "1", [...ask("What's for dinner?"), { role: "assistant", content: "Beans" }], 40);
  expect(readHistory("a").map((c) => c.title)).toEqual(["What's for dinner?", "Second"]);
  expect(readHistory("b")).toEqual([]);
  forgetChat("a", "1");
  expect(readHistory("a").map((c) => c.id)).toEqual(["2"]);
});
it("makes room when the browser is full, dropping the oldest, and survives nonsense", () => {
  for (let i = 0; i < 60; i++) keepChat("a", String(i), ask(`q${i} ${"x".repeat(200)}`), i);
  expect(readHistory("a")).toHaveLength(50);
  room = 5000;
  keepChat("a", "new", ask("newest"), 99);
  expect(readHistory("a")[0]!.id).toBe("new");
  expect(readHistory("a").length).toBeGreaterThan(5);
  for (const bad of ["{", "null", '[1,{"id":2}]']) {
    kept.set("og-ask-history-v1:a", bad);
    expect(readHistory("a")).toEqual([]);
  }
});
it("names chats briefly and groups them by day", () => {
  expect([...titleOf(ask("word ".repeat(40)))].length).toBeLessThanOrEqual(60);
  expect(titleOf([])).toBe("New chat");
  const now = new Date(2026, 11, 28, 9).getTime();
  const at = (days: number) => ({
    id: `${days}`,
    title: "t",
    at: now - days * 86_400_000,
    messages: [],
  });
  expect(byDay([at(0), at(1), at(3), at(30)], now).map((g) => g.name)).toEqual([
    "Today",
    "Yesterday",
    "Last 7 days",
    "Older",
  ]);
});
it("remembers which chat is open", () => {
  const id = openChatId("a");
  expect(openChatId("a")).toBe(id);
  setOpenChat("a", "z");
  expect(openChatId("a")).toBe("z");
});
