import { describe, expect, it } from "vitest";
import { FLOOD_MAX_OPEN, copySettings } from "./copy-feed";
import { allowedAction } from "./trading-switches.functions";

describe("flood mode", () => {
  it("is off unless turned on, and capped at 10 open", () => {
    expect(copySettings(undefined).flood).toBeUndefined();
    expect(copySettings(JSON.stringify({ flood: true })).flood).toBe(true);
    expect(FLOOD_MAX_OPEN).toBe(10);
  });
  it("the website and Telegram accept only flood on or off", () => {
    expect(allowedAction("cs:flood:on")).toBe(true);
    expect(allowedAction("cs:flood:off")).toBe(true);
    expect(allowedAction("cs:flood:maybe")).toBe(false);
  });
});
