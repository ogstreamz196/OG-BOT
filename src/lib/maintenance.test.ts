import { describe, expect, it, vi } from "vitest";
import { partOf, switches } from "./maintenance";

const PAGES: Record<string, string[]> = {
  "music": [
    "/library",
    "/library/1",
    "/admin/music",
    "/track/1",
    "/styles/rap"
  ],
  "videos": [
    "/videos"
  ],
  "chat": [
    "/messenger",
    "/community",
    "/admin/og-persona"
  ],
  "sports": [
    "/sports",
    "/sports-guide"
  ],
  "cash": [
    "/store",
    "/buy-coins",
    "/purchase-history",
    "/admin/coins",
    "/admin/coin-audit",
    "/admin/store"
  ],
  "referrals": [
    "/referrals",
    "/admin/referrals-audit"
  ],
  "admin": [
    "/admin",
    "/admin/users",
    "/admin/users/1",
    "/admin/users-pro",
    "/admin/webhooks",
    "/developer",
    "/portals",
    "/portal/x"
  ],
  "profile": [
    "/profile",
    "/settings"
  ]
};
const OPEN = ["/", "/welcome", "/home", "/dashboard", "/auth", "/login", "/signals", "/admin/signals", "/admin/bot", "/results", "/copy", "/copier", "/live", "/cash-pay", "/buy-coins/return", "/app-return", "/change-password", "/delete-account", "/reset-password", "/policy", "/terms", "/tg", "/r/abc", "/bots"];
const answer = (d: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => d }) as Response);

describe("maintenance switches", () => {
  it("every page belongs to its own part, and the ones that must stay open to none", () => {
    for (const [part, pages] of Object.entries(PAGES)) for (const p of pages) expect(partOf(p), p).toBe(part);
    for (const p of OPEN) expect(partOf(p), p).toBeUndefined();
  });
  it("asks once a minute", async () => {
    let t = 0;
    const get = answer(["x"]);
    const read = switches(get, () => t);
    expect(await read()).toEqual(["x"]);
    t = 59_000;
    await read();
    expect(get).toHaveBeenCalledTimes(1);
    t = 61_000;
    await read();
    expect(get).toHaveBeenCalledTimes(2);
  });
  it("runs everything when the answer is missing or odd", async () => {
    const down = vi.fn(async () => {
      throw new Error("offline");
    });
    for (const get of [answer(["x"], false), answer({ message: "no" }), answer([1, null]), down]) expect(await switches(get as typeof fetch)()).toEqual([]);
  });
});
