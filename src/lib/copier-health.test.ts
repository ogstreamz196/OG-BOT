import { describe, expect, it } from "vitest";
import { checkAccess, copierProblems, helloFrom, myCopier, type CopierKey } from "./copier-keys";

const now = Date.parse("2026-12-05T12:00:00Z");
const key: CopierKey = {
  id: "abcdef0123",
  name: "Sam",
  createdAt: "2026-12-01T00:00:00Z",
  expiresAt: "2026-12-30T00:00:00Z",
  stick: "pc1",
  account: "123456",
  instance: "run1",
  lastSeen: new Date(now - 5_000).toISOString(),
  health: { autoUpdate: true },
};
const headers = (h: Record<string, string>) => ({ get: (n: string) => h[n] ?? null });

describe("live bot health on the Bot page (the Boss's to-do, 2026-12-05)", () => {
  it("reads the bot's health headers; an old bot sends none", () => {
    const base = { "x-copy-stick": "pc1", "x-copy-account": "123456", "x-copy-instance": "run1" };
    expect(helloFrom(headers(base)).health).toBeUndefined();
    expect(
      helloFrom(headers({ ...base, "x-copy-trade-allowed": "0", "x-copy-logged-in": "1", "x-copy-error": "feed down" })).health,
    ).toEqual({ tradeAllowed: false, loggedIn: true, error: "feed down" });
  });
  it("saves a change of health straight away", () => {
    const hello = helloFrom(
      headers({ "x-copy-stick": "pc1", "x-copy-account": "123456", "x-copy-instance": "run1", "x-copy-trade-allowed": "0", "x-copy-logged-in": "1" }),
    );
    const a = checkAccess(key, hello, now);
    expect(a.status).toBe("ok");
    if (a.status === "ok") {
      expect(a.save).toBe(true);
      expect(a.key.health).toEqual({ tradeAllowed: false, loggedIn: true });
      // The same report again (within the check-in window) needs no save.
      const again = checkAccess(a.key, hello, now + 1_000);
      expect(again.status === "ok" && again.save).toBe(false);
    }
  });
  it("lists each problem with its fix", () => {
    expect(copierProblems(key, now)).toEqual([]);
    const algoOff = copierProblems({ ...key, health: { tradeAllowed: false, loggedIn: true, autoUpdate: true } }, now);
    expect(algoOff[0].problem).toMatch(/Algo Trading is off/);
    expect(algoOff[0].fix).toMatch(/Algo Trading button/);
    expect(copierProblems({ ...key, health: { loggedIn: false, autoUpdate: true } }, now)[0].problem).toMatch(/isn't logged in/);
    expect(copierProblems({ ...key, lastSeen: new Date(now - 600_000).toISOString() }, now)[0].problem).toMatch(
      /isn't checking in/,
    );
    // A stopped bot's old health report isn't shown.
    expect(
      copierProblems({ ...key, lastSeen: new Date(now - 600_000).toISOString(), health: { tradeAllowed: false } }, now),
    ).toHaveLength(1);
    expect(copierProblems({ ...key, lastSeen: undefined }, now)[0].problem).toMatch(/hasn't connected/);
    expect(copierProblems({ ...key, expiresAt: "2026-12-07T00:00:00Z" }, now).at(-1)!.problem).toMatch(/2 days/);
    expect(copierProblems({ ...key, expiresAt: "2026-12-01T00:00:00Z" }, now)[0].problem).toMatch(/run out/);
    expect(myCopier(key, now).problems).toEqual([]);
  });
});

describe("bots that update themselves (2026-12-06)", () => {
  it("reads x-copy-updates and asks old bots for one more download", () => {
    const base = { "x-copy-stick": "pc1", "x-copy-account": "123456", "x-copy-instance": "run1" };
    expect(helloFrom(headers({ ...base, "x-copy-updates": "1" })).health).toEqual({ autoUpdate: true });
    expect(helloFrom(headers({ ...base, "x-copy-updates": "0" })).health).toEqual({ autoUpdate: false });
    const old = copierProblems({ ...key, health: undefined }, now);
    expect(old.map((p) => p.problem)).toContain("Your bot is an older version that can't update itself.");
    // Switched off on purpose in config.ini: no nagging.
    expect(copierProblems({ ...key, health: { autoUpdate: false } }, now)).toEqual([]);
  });
});
