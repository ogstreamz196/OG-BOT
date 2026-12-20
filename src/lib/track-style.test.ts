import { describe, expect, it } from "vitest";
import { oncePerTitle, shortStyle } from "./track-style";

describe("the public playlist's labels (2026-12-20)", () => {
  it("shows the first phrase of the style, not the whole prompt", () => {
    expect(shortStyle("high-energy drum and bass, rapid chopped breakbeats around 174 BPM, no fade before 3:00")).toBe(
      "High-energy drum and bass",
    );
    expect(shortStyle("R&B, vocals sung in English")).toBe("R&B");
    expect(shortStyle("")).toBeNull();
    expect(shortStyle(null)).toBeNull();
    expect((shortStyle("a".repeat(30) + " " + "b".repeat(30)) ?? "").length).toBeLessThanOrEqual(40);
  });
  it("lists each song once", () => {
    const t = [{ title: "Came India Meet" }, { title: "came india meet " }, { title: "Jungle Runs It" }];
    expect(oncePerTitle(t).map((x) => x.title)).toEqual(["Came India Meet", "Jungle Runs It"]);
  });
});
