import { describe, expect, it } from "vitest";
import { alertText, engineHealth, shouldAlert } from "./engine-watchdog";
import { issueOf, pickFix, ruleFix } from "../../tools/signal-engine/self-fix";

const now = Date.UTC(2026, 11, 9, 23, 0);
const iso = (ms: number) => new Date(now - ms).toISOString();
const ok = { at: iso(10_000), host: "MINI-INTEL", scan: { at: iso(30_000), ok: true, ms: 1 } };

describe("PC engine watchdog (the Boss, 2026-12-09)", () => {
  it("knows quiet, paused and fine", () => {
    expect(engineHealth({ ...ok, at: iso(200_000) }, now).state).toBe("quiet");
    expect(engineHealth(ok, now).state).toBe("ok");
    expect(engineHealth({ ...ok, paused: true }, now).state).toBe("paused");
    expect(engineHealth(null, now).state).toBe("ok");
  });
  it("lists the failing parts while the PC is on", () => {
    const h = engineHealth(
      { ...ok, scan: { at: iso(10_000), ok: false, ms: 1 }, mt5: { ok: false, note: "not logged in", at: iso(1) } },
      now,
    );
    expect(h.state === "trouble" && h.issues.map((i) => i.key)).toEqual(["scan", "mt5"]);
  });
  it("messages once per change, then hourly, and when it's back", () => {
    const q = engineHealth({ ...ok, at: iso(200_000) }, now);
    expect(shouldAlert(q, null, now)).toBe(true);
    expect(shouldAlert(q, { state: "quiet", keys: [], sentAt: now - 60_000, since: now }, now)).toBe(false);
    expect(shouldAlert(q, { state: "quiet", keys: [], sentAt: now - 3_700_000, since: 0 }, now)).toBe(true);
    expect(shouldAlert({ state: "ok" }, { state: "quiet", keys: [], sentAt: now, since: now }, now)).toBe(true);
    expect(shouldAlert({ state: "ok" }, null, now)).toBe(false);
    expect(alertText(q, { ...ok, at: iso(200_000) }, null, now)).toContain("the cloud took over");
  });
});

describe("self-fix picks only from its list", () => {
  const sym = { scanFails: 3, watchFails: 0, mt5DownMin: 0, aiDown: false };
  it("names the issue and has a rule without the AI", () => {
    expect(issueOf(sym)).toMatch(/scan failed 3 times/);
    expect(issueOf({ ...sym, scanFails: 0 })).toBeNull();
    expect(ruleFix({ ...sym, scanFails: 0, mt5DownMin: 12 })).toBe("restart-mt5-bridge");
  });
  it("ignores anything off the list and never restarts twice in an hour", () => {
    expect(pickFix("rm -rf everything", sym, 0, now)).toBe("restart-engine");
    expect(pickFix("restart-engine", sym, now - 10_000, now)).toBe("wait");
    expect(pickFix("restart-mt5-bridge", sym, now - 10_000, now)).toBe("wait");
  });
});
