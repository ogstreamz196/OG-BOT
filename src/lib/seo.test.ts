import { describe, expect, it } from "vitest";
import { canonicalFor, WELCOME_HEAD } from "./seo";

describe("canonical addresses", () => {
  it("counts the bare address for /welcome", () => {
    expect(canonicalFor("/")).toBe("https://ogbot.co.uk/welcome");
    expect(canonicalFor("/welcome/")).toBe("https://ogbot.co.uk/welcome");
    expect(canonicalFor("/library")).toBeNull();
  });

  it("gives Di55 TRACKZ its own front page and leaves the shared pages with ogbot.co.uk", () => {
    expect(canonicalFor("/", true)).toBe("https://music.ogbot.co.uk/welcome");
    expect(canonicalFor("/welcome", true)).toBe("https://music.ogbot.co.uk/welcome");
    expect(canonicalFor("/terms", true)).toBe("https://ogbot.co.uk/terms");
  });

  it("keeps titles and descriptions to a length Google shows", () => {
    for (const h of Object.values(WELCOME_HEAD)) {
      expect(h.title.length).toBeLessThanOrEqual(60);
      expect(h.description.length).toBeLessThanOrEqual(175);
    }
  });
});
