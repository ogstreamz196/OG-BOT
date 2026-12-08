import { describe, expect, it } from "vitest";
import {
  applySettingTap,
  checkAccess,
  copiesEveryMarket,
  isMyCommand,
  memberSettings,
  MY_BUTTON,
  myPanel,
  mySettingsPanel,
  newKey,
  parseKey,
  parseMyTap,
  pickUserKey,
  setPaused,
  statusCore,
  statusSignature,
  type CopierKey,
} from "./copier-keys";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const key = () => newKey("a".repeat(64), "Sam", 30, NOW);
const datas = (p: ReturnType<typeof myPanel>) =>
  p.reply_markup.inline_keyboard
    .flat()
    .map((b) => b.callback_data)
    .filter(Boolean);
const hello = {
  stick: "disk-1",
  account: "123456",
  instance: "run-1",
  balance: 812.5,
  health: { autoUpdate: true },
};
const seenKey = (k: CopierKey, at: number) => {
  const a = checkAccess(k, hello, at);
  if (a.status === "refused") throw new Error("refused");
  return a.key;
};

describe("members' status card (the Boss, 2026-12-06: confirmation the bot is connected)", () => {
  it("says plainly whether the bot is connected", () => {
    expect(myPanel(key(), NOW).text).toMatch(/NOT CONNECTED YET/);
    const seen = seenKey(key(), NOW);
    const live = myPanel(seen, NOW + 5_000).text;
    expect(live).toMatch(/🟢 CONNECTED/);
    expect(live).toMatch(/MT5 account 123456/);
    expect(live).toMatch(/Balance: 812.50/);
    expect(live).toMatch(/All good/);
    expect(myPanel(seen, NOW + 10 * 60_000).text).toMatch(
      /🔴 NOT CONNECTED: last check-in 10 min ago/,
    );
  });

  it("lists what to fix, and stays pinned", () => {
    const sick = { ...seenKey(key(), NOW), health: { tradeAllowed: false } };
    const t = myPanel(sick, NOW + 1000).text;
    expect(t).toMatch(/TO FIX/);
    expect(t).toMatch(/Algo Trading/);
    expect(t).toMatch(/stays pinned/);
  });

  it("has the copy switch, settings and refresh", () => {
    expect(datas(myPanel(key(), NOW))).toEqual(["ck:me:pause", "ck:me:set", "ck:me:refresh"]);
    const off = myPanel(setPaused(key(), true), NOW);
    expect(off.text).toMatch(/COPY: OFF/);
    expect(datas(off)).toContain("ck:me:resume");
  });

  it("its signature: connection and settings at every check-in, balance and the clock by the minute", () => {
    const a = seenKey(key(), NOW);
    const b = { ...a, balance: 900 };
    // The part checked at every check-in ignores the balance and the time…
    expect(statusCore(statusSignature(a, NOW + 1000))).toBe(
      statusCore(statusSignature(b, NOW + 20_000)),
    );
    // …but not the connection or the settings.
    expect(statusCore(statusSignature(a, NOW + 1000))).not.toBe(
      statusCore(statusSignature(a, NOW + 10 * 60_000)),
    );
    expect(statusCore(statusSignature(a, NOW))).not.toBe(
      statusCore(statusSignature({ ...a, lotSize: "small" }, NOW)),
    );
    // The whole signature (the minute sweep) moves with the balance to the dollar and every 5 minutes.
    expect(statusSignature(a, NOW + 1000)).not.toBe(statusSignature(b, NOW + 1000));
    expect(statusSignature(a, NOW + 1000)).toBe(
      statusSignature({ ...a, balance: 812.9 }, NOW + 2000),
    );
    expect(statusSignature(a, NOW + 1000)).not.toBe(statusSignature(a, NOW + 301_000));
    expect(parseKey(JSON.stringify({ ...a, statusOffered: true }))?.statusOffered).toBe(true);
  });
});

describe("members' own settings (the Boss, 2026-12-06: give them some settings)", () => {
  it("every settings button parses, and fits Telegram's 64 bytes", () => {
    for (const d of datas(mySettingsPanel(key()))) {
      expect(parseMyTap(d!)).not.toBeNull();
      expect(new TextEncoder().encode(d!).length).toBeLessThanOrEqual(64);
    }
    expect(parseMyTap("ck:me:size:auto")).toEqual({ lotSize: null });
    expect(parseMyTap("ck:me:pairs:core")).toEqual({ pairs: "core" });
    expect(parseMyTap("ck:me:max:10")).toEqual({ maxOpen: 10 });
    expect(parseMyTap("ck:me:max:99")).toBeNull();
    // Old cards' buttons just refresh.
    expect(parseMyTap("ck:me:band:large")).toBe("refresh");
    expect(parseMyTap("ck:nope")).toBeNull();
  });

  it("settings are applied, survive being stored, and go back to the bot's", () => {
    let k = applySettingTap(key(), { lotSize: "medium" }).key;
    k = applySettingTap(k, { pairs: "core" }).key;
    k = applySettingTap(k, { maxOpen: 3 }).key;
    const stored = parseKey(JSON.stringify(k))!;
    expect([stored.lotSize, stored.pairs, stored.maxOpen]).toEqual(["medium", "core", 3]);
    const back = applySettingTap(applySettingTap(stored, { lotSize: null }).key, {
      pairs: "all",
    }).key;
    expect(back.lotSize).toBeUndefined();
    expect(back.pairs).toBeUndefined();
  });

  it("the feed gives a member their own settings, with the Boss's copy switch as the master", () => {
    const shared = { paused: true, lotBand: "large", markets: ["XAUUSD"], maxOpen: 6, hft: true };
    expect(memberSettings(shared, null)).toEqual(shared);
    expect(memberSettings(shared, {})).toEqual({ ...shared, paused: true });
    expect(memberSettings({ ...shared, paused: false }, {}).paused).toBe(false);
    expect(memberSettings(shared, { lotSize: "small", pairs: "core", maxOpen: 10 })).toEqual({
      ...shared,
      paused: true,
      lotBand: "small",
      markets: ["XAUUSD", "BTCUSD"],
      maxOpen: 10,
    });
    // An old lot range or pair choice is ignored.
    expect(memberSettings(shared, { lotBand: "small", markets: ["BTCUSD"] } as never)).toEqual({
      ...shared,
      paused: true,
    });
    expect(copiesEveryMarket({})).toBe(true);
    expect(copiesEveryMarket({ pairs: "core" })).toBe(false);
  });

  it("the 📟 button opens their card", () => {
    expect(isMyCommand(MY_BUTTON)).toBe(true);
    expect(isMyCommand("/copier")).toBe(true);
  });
});

describe("a member with two keys (ogbot004, 2026-12-06)", () => {
  it("the one their bot checks in with is shown, not the unused one", () => {
    const unused = { hash: "b", key: { ...key(), userId: "u1" } };
    const used = { hash: "a", key: { ...seenKey(key(), NOW), userId: "u1" } };
    expect(pickUserKey([unused, used], "u1")?.hash).toBe("a");
    expect(pickUserKey([used, unused], "u1")?.hash).toBe("a");
    expect(pickUserKey([unused], "u2")).toBeNull();
    const off = { hash: "c", key: { ...used.key, revoked: true } };
    expect(pickUserKey([off, unused], "u1")?.hash).toBe("b");
  });
});
