import { describe, expect, it } from "vitest";
import { APP_CUSS_CARD, perksForApp } from "./app-cuss-copy";

const PERKS = ["🤬 Foul Mouth OG B0T", "⚡ Priority AI", "👑 Stand out in Battle Zone"];

describe("what the phone app says about cussing", () => {
  it("never promises the Battle Zone, Foul Mouth or O.G CA$H for insults", () => {
    const { image: _image, ...words } = APP_CUSS_CARD;
    expect(Object.values(words).join(" ")).not.toMatch(/battle|live now|bank|CA\$H|foul|savage/i);
  });

  it("drops website-only PRO perks in the app and keeps them on the website", () => {
    expect(perksForApp(PERKS, true)).toEqual(["⚡ Priority AI"]);
    expect(perksForApp(PERKS, false)).toEqual(PERKS);
  });

  it("reads rows with several parts", () => {
    const rows = [
      ["Foul-mouth OG B0T", "🔒", "✓"],
      ["Priority replies", "🔒", "✓"],
    ] as const;
    expect(perksForApp(rows, true)).toEqual([rows[1]]);
  });
});
