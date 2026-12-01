import { describe, expect, it } from "vitest";
import { WALLPAPER_CARDS, wallpaperCards } from "@/components/layout/WelcomeBackdrop";

describe("the 3D wallpaper's app cards", () => {
  it("sit only at the left and right edges (never in the middle, where the text is)", () => {
    for (const c of WALLPAPER_CARDS) {
      expect(["left", "right"]).toContain(c.side);
      expect(c.top).toBeGreaterThanOrEqual(0);
      expect(c.top).toBeLessThanOrEqual(100);
    }
  });
  it("the phone apps leave out the website-only cards (Signals, Vault)", () => {
    expect(wallpaperCards(false)).toHaveLength(WALLPAPER_CARDS.length);
    const app = wallpaperCards(true);
    expect(app.length).toBe(WALLPAPER_CARDS.filter((c) => !c.webOnly).length);
    expect(app.some((c) => c.webOnly)).toBe(false);
  });
});
