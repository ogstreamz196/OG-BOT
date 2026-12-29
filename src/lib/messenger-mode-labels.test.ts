import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MessengerMode } from "@/hooks/use-messenger-mode";
import { isCommunityMode, modeHeading, toggleAriaLabel, nextMode } from "./messenger-mode-labels";

const MODES: MessengerMode[] = ["loner", "community"];

describe("messenger mode labels", () => {
  it("isCommunityMode matches the stored value", () => {
    expect(isCommunityMode("community")).toBe(true);
    expect(isCommunityMode("loner")).toBe(false);
  });

  it("the heading always matches the underlying mode", () => {
    for (const mode of MODES) {
      const isCommunity = mode === "community";
      expect(modeHeading(mode)).toBe(isCommunity ? "0G F0RUM" : "Ask OG B0T");
    }
  });

  it("the switch says where it goes: the other side", () => {
    expect(toggleAriaLabel("community")).toMatch(/^Go to Ask OG B0T/);
    expect(toggleAriaLabel("loner")).toMatch(/^Go to 0G F0RUM/);
  });

  it("nextMode flips loner ↔ community and is its own inverse", () => {
    for (const mode of MODES) {
      expect(nextMode(mode)).not.toBe(mode);
      expect(nextMode(nextMode(mode))).toBe(mode);
    }
  });

  it("messenger route uses the shared label helpers (no inline drift)", () => {
    const src = readFileSync(
      join(__dirname, "..", "routes", "_authenticated", "messenger.tsx"),
      "utf8",
    );
    // Either imports the helpers, or keeps the exact strings the helpers own.
    const usesHelpers = /from\s+["']@\/lib\/messenger-mode-labels["']/.test(src);
    const keepsStrings = src.includes("0G F0RUM") && src.includes("Ask OG B0T");
    expect(usesHelpers || keepsStrings).toBe(true);
  });
});
