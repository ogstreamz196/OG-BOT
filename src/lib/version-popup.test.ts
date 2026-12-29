import { expect, it } from "vitest";
import { fromChildrensApp, versionPopupPage } from "./version-popup";

it("shows on landing pages only", () => {
  for (const p of ["/welcome", "/track/abc", "/sports-guide"])
    expect(versionPopupPage(p)).toBe(true);
  for (const p of ["/auth", "/terms", "/policy", "/cash-pay", "/live", "/", "/welcome-x"])
    expect(versionPopupPage(p)).toBe(false);
});

it("knows our children's sites, and nothing that only looks like them", () => {
  expect(fromChildrensApp("https://squishy.city/")).toBe(true);
  expect(fromChildrensApp("https://www.codub.download/x")).toBe(true);
  expect(fromChildrensApp("https://notsquishy.city/")).toBe(false);
  expect(fromChildrensApp("https://squishy.city.evil.com/")).toBe(false);
  expect(fromChildrensApp("https://www.google.com/")).toBe(false);
  expect(fromChildrensApp("")).toBe(false);
});
