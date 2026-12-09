import { describe, expect, it } from "vitest";
import { ENGINE_STALE_MS, cleanLinkCode, engineHolds, linkCode } from "./signal-engine";
import { BOOTSTRAP_JS, INSTALL_BAT, RUN_BAT } from "./signal-engine-files";

describe("OG SIGNAL ENGINE on the Boss's PC", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  it("holds the signals only while its heartbeat is fresh and it isn't stopped", () => {
    const at = (ms: number) => new Date(now - ms).toISOString();
    expect(engineHolds({ at: at(10_000) }, now)).toBe(true);
    expect(engineHolds({ at: at(ENGINE_STALE_MS + 1) }, now)).toBe(false);
    expect(engineHolds({ at: at(10_000), paused: true }, now)).toBe(false);
    expect(engineHolds(null, now)).toBe(false);
  });
  it("makes and reads pairing codes", () => {
    const c = linkCode(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(cleanLinkCode(c.toLowerCase().replace("-", " "))).toBe(c);
    expect(cleanLinkCode("ABCD-123")).toBeNull();
  });
  it("ships no secrets in the PC's files", () => {
    for (const f of [BOOTSTRAP_JS, INSTALL_BAT, RUN_BAT])
      expect(f).not.toMatch(/eyJ|sk_live|service_role|bot\d+:/i);
  });
});
