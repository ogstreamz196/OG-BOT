import { beforeEach, describe, expect, it, vi } from "vitest";
import { ASK_IDEAS, noteTap, pickIdeas, readTaps } from "./ask-ideas";

const kept = new Map<string, string>();
vi.stubGlobal("window", {
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    clear: () => kept.clear(),
  },
});

describe("ideas on the Ask me anything screen", () => {
  beforeEach(() => window.localStorage.clear());
  it("gives five different kinds, whatever the luck", () => {
    for (const luck of [0, 0.3, 0.5, 0.999]) {
      const got = pickIdeas({}, 5, () => luck);
      expect(got).toHaveLength(5);
      expect(new Set(got.map((i) => i.kind)).size).toBe(5);
    }
  });
  it("puts what someone likes first, and keeps one spot for something new", () => {
    const got = pickIdeas({ music: 9, food: 6, fun: 5, words: 4, learn: 4 }, 5, () => 0.5);
    expect(got[0]!.kind).toBe("music");
    expect(["everyday", "plans"]).toContain(got[4]!.kind);
  });
  it("remembers taps on this device, and survives nonsense in storage", () => {
    noteTap("food");
    noteTap("food");
    expect(readTaps()).toEqual({ food: 2 });
    window.localStorage.setItem("og:ask-ideas", "[oops");
    expect(readTaps()).toEqual({});
    expect(pickIdeas({ food: Number.NaN }, 5)).toHaveLength(5);
  });
  it("stays friendly: nothing hints at an insult or a battle", () => {
    for (const i of ASK_IDEAS)
      expect(i.text).not.toMatch(/insult|roast|diss|battle|cuss|savage|swear/i);
  });
});
