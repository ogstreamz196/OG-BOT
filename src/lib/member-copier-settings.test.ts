import { describe, expect, it } from "vitest";
import { isMyCommand, memberSettings, MY_BUTTON, myPanel, newKey, parseMyTap } from "./copier-keys";

const NOW = Date.parse("2026-11-22T12:00:00Z");
const key = () => newKey("a".repeat(64), "Sam", 30, NOW);
const datas = (p: ReturnType<typeof myPanel>) =>
  p.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);

describe("members' copier: one copy switch of their own (the Boss, 2026-11-28)", () => {
  it("the card has only the copy switch, no lot size or pairs", () => {
    const p = myPanel({ ...key(), lotBand: "medium", markets: ["BTCUSD"] }, NOW);
    expect(p.text).toMatch(/COPY: ON/);
    expect(p.text).not.toMatch(/Lot size|Pairs/);
    expect(datas(p)).toEqual(["ck:me:pause", "ck:me:refresh"]);
    const off = myPanel({ ...key(), paused: true }, NOW);
    expect(off.text).toMatch(/COPY: OFF/);
    expect(datas(off)).toContain("ck:me:resume");
    expect(p.text).toMatch(/manual trades .* private/i);
  });

  it("old lot and pair buttons just refresh", () => {
    expect(parseMyTap("ck:me:band:large")).toBe("refresh");
    expect(parseMyTap("ck:me:mk:XAUUSD")).toBe("refresh");
    expect(parseMyTap("ck:me:pause")).toBe("pause");
    expect(parseMyTap("ck:nope")).toBeNull();
  });

  it("a member gets the Boss's lots and pairs, but never the Boss's own copy switch", () => {
    const shared = { paused: true, lotBand: "large", markets: ["XAUUSD"], hft: true };
    // The Boss's own copier (no member key) follows his switch.
    expect(memberSettings(shared, null)).toEqual(shared);
    const mine = memberSettings(shared, { lotBand: "small", markets: ["BTCUSD"] });
    expect(mine).toEqual({ ...shared, paused: false });
  });

  it("the 📟 button opens their card", () => {
    expect(isMyCommand(MY_BUTTON)).toBe(true);
    expect(isMyCommand("/copier")).toBe(true);
  });
});
