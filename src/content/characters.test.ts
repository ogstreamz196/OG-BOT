import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHARACTERS, GROUPS } from "./characters";

const all = (pick: (c: (typeof CHARACTERS)[number]) => string) => CHARACTERS.map(pick);
const words = (c: (typeof CHARACTERS)[number]) =>
  [
    c.name,
    c.hook,
    c.persona,
    c.catchphrase,
    c.cta,
    c.story,
    c.alt,
    ...c.facts.map((f) => f.text),
  ].join(" ");

describe("characters gallery", () => {
  it("gives everyone something of their own", () => {
    for (const pick of [
      (c) => c.id,
      (c) => c.name,
      (c) => c.hook,
      (c) => c.persona,
      (c) => c.catchphrase,
      (c) => c.color,
      (c) => c.cta,
      (c) => c.story,
    ] as ((c: (typeof CHARACTERS)[number]) => string)[]) {
      const list = all(pick);
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it("has a small picture for everyone, and every filter shows someone", () => {
    for (const c of CHARACTERS) {
      const file = `src/assets/characters/${c.id}.webp`;
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThan(90_000);
    }
    for (const g of GROUPS)
      if (g.id !== "all") expect(CHARACTERS.some((c) => c.group === g.id)).toBe(true);
  });

  it("stays clean: under-18s see this page too", () => {
    for (const c of CHARACTERS)
      expect(words(c)).not.toMatch(
        /\b(shit|arse|bollocks|bastard|piss|fuck|bloody|damn|crap|sex)/i,
      );
  });
});
