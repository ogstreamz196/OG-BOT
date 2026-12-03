import { describe, expect, it } from "vitest";
import { MAIN_STEPS, SUB_APP_STEPS } from "@/components/library/CreateNowWizard";
import { SUB_APP_CARDS } from "./SubAppTheme";

const ALL = ["who", "styles", "voice", "language", "rating", "length", "beat", "recipe"].sort();

describe("track wizard steps", () => {
  it("OG B0T keeps three steps", () => {
    expect(MAIN_STEPS).toHaveLength(3);
  });
  it("the track app shows one thing per screen over five steps", () => {
    expect(SUB_APP_STEPS).toHaveLength(5);
    for (const step of SUB_APP_STEPS) expect(step.length).toBeLessThanOrEqual(2);
  });
  it("both layouts show every setting exactly once (no toggle lost)", () => {
    expect(MAIN_STEPS.flat().sort()).toEqual(ALL);
    expect(SUB_APP_STEPS.flat().sort()).toEqual(ALL);
  });
  it("the name and story come first and the review comes last", () => {
    expect(SUB_APP_STEPS[0]).toEqual(["who"]);
    expect(SUB_APP_STEPS.at(-1)).toContain("recipe");
  });
});

describe("track app wallpaper", () => {
  it("only music, cuss battle and coin art at the sides", () => {
    expect(SUB_APP_CARDS.length).toBeGreaterThan(0);
    for (const c of SUB_APP_CARDS) expect(c.src).toMatch(/track|battle|store/);
  });
});
