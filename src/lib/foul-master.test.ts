import { describe, expect, it } from "vitest";
import * as F from "./foul-master.server";
import { buildLexicon, buildSystemPrompt } from "./og-persona.server";
import { POOLS } from "./library-utils";

const english = [F.ENGLISH, F.ACCENTS, F.LINES].flatMap((g) => Object.values(g).flat() as string[]);

describe("the Foul Mouth master script", () => {
  it("has nothing over the line, in any language", () => {
    const bad = english.filter((t) => F.OFF_LIMITS.test(t));
    for (const l of F.FOUL_LANGUAGES)
      for (const w of F.wordsIn(l))
        if (F.OFF_LIMITS.test(`${w.word} ${w.means}`)) bad.push(`${l}: ${w.word}`);
    expect(bad).toEqual([]);
  });
  it("still stops slurs, threats and self-harm", () => {
    for (const t of ["kys", "go kill yourself", "you retard", "paki", "maricón", "faggot"])
      expect(F.OFF_LIMITS.test(t)).toBe(true);
    expect(F.OFF_LIMITS.test("top work, you fucking spanner")).toBe(false);
  });
  it("has real words, at every level, for every language, with none twice", () => {
    for (const l of F.FOUL_LANGUAGES) {
      const w = F.wordsIn(l);
      expect(w.length, l).toBeGreaterThanOrEqual(9);
      expect(w.some((x) => x.level === 1) && w.some((x) => x.level === 4), l).toBe(true);
      expect(new Set(w.map((x) => x.word)).size, l).toBe(w.length);
    }
  });
  it("covers every language a song can be made in", () => {
    const missing = POOLS.language.filter((l) => l !== "English" && !F.wordsIn(l).length);
    expect(missing).toEqual([]);
  });
  it("reads every line it's given", () => {
    expect(F.parseWords("\n4 a b = c d\nrubbish\n9 x = y")).toEqual([
      { level: 4, word: "a b", means: "c d" },
    ]);
    expect(F.wordsIn(" tagalog ")).toEqual(F.wordsIn("Filipino"));
    expect(F.wordsIn("Klingon")).toEqual([]);
  });
  it("keeps to the level a song asked for", () => {
    const mild = F.languageBlock("Turkish", 50, 1);
    expect(mild).toContain("dangalak");
    expect(mild).not.toContain("siktir");
  });
  it("gives a chat its own language's swearing, and English when there's none", () => {
    expect(buildLexicon("Urdu")).toContain("REAL URDU SWEARING");
    expect(buildLexicon("Klingon")).toContain("Core:");
    expect(buildLexicon()).toContain("BANNED overused phrases");
  });
  it("never swears in a prompt with Foul Mouth off", () => {
    const base = { bossScript: null, bossVoice: null, bossDictionary: null, language: "Urdu" };
    const user = {
      display_name: null,
      email: null,
      coin_balance: 0,
      is_admin: false,
      is_vip: false,
    };
    const off = buildSystemPrompt({ ...base, mode: "og", foulMouth: false, user });
    const on = buildSystemPrompt({ ...base, mode: "og", foulMouth: true, user });
    expect(off).not.toContain("SWEARING (");
    expect(on).toContain("REAL URDU SWEARING");
  });
  it("arms the 0G F0RUM without ever saying the banned word", () => {
    for (let i = 0; i < 30; i++) expect(F.forumBlock()).not.toMatch(/roast|undefined/i);
  });
});
