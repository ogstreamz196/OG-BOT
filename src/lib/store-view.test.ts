import { describe, expect, it } from "vitest";
import { isPhoneApp, isStoreView, storeViewAllows, storeViewFor } from "./store-view";

describe("the store inside OG BOT Messenger's app", () => {
  it("is on for ?app=android and stays on inside that frame", () => {
    expect(storeViewFor({ search: "?app=android", framed: true, kept: false })).toBe(true);
    expect(storeViewFor({ search: "", framed: true, kept: true })).toBe(true);
  });

  it("never sticks to an ordinary tab, and the website is unchanged", () => {
    expect(storeViewFor({ search: "", framed: false, kept: true })).toBe(false);
    expect(storeViewFor({ search: "?app=web", framed: true, kept: false })).toBe(false);
    expect(isStoreView()).toBe(false);
    expect(isPhoneApp()).toBe(false);
  });

  it("opens the store and what it sells, never a page with card sales or trading", () => {
    expect(storeViewAllows("/store")).toBe(true);
    expect(storeViewAllows("/sports")).toBe(true);
    for (const p of ["/", "/library", "/signals", "/copier", "/settings", "/buy-coins/return"])
      expect(storeViewAllows(p)).toBe(false);
  });
});
