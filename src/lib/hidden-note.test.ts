import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hiddenNote } from "./hidden-note";

const fine = { said: "ai" as const, ms: 2000, trace: ["groq/x: answered"], problems: [] };
describe("the Boss's Hidden note", () => {
  it("says nothing when the reply went fine", () => expect(hiddenNote(fine)).toBeNull());
  it("says when nobody was asked, when a ready line stood in and when it was slow", () => {
    expect(hiddenNote({ ...fine, said: "none", trace: [] })).toContain("No AI was even asked");
    expect(hiddenNote({ ...fine, said: "house", trace: ["groq/x: error 429"] })).toContain(
      "error 429",
    );
    expect(hiddenNote({ ...fine, ms: 20_000 })).toContain("slowly");
  });
  it("never shows a key or an address", () => {
    const n = hiddenNote({
      ...fine,
      problems: ["fetch https://a.b/c?key=abc failed", `bad key ${"made-up-1".repeat(5)}`],
    });
    expect(n).not.toMatch(/a\.b|made-up/);
  });
  it("goes to the Boss only", () => {
    const src = readFileSync("src/lib/community.functions.ts", "utf8");
    expect(src.replace(/\s+/g, " ")).toMatch(
      /hidden: note && \(await .*?\.isTheBoss\(supabaseAdmin, context\.userId\)\) \? note : null/,
    );
  });
});
