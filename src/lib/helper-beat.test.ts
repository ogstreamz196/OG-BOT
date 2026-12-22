import { describe, expect, it } from "vitest";
import { cleanHelperBeat, helperOnline, isHelperPc } from "./helper-beat";

describe("the laptop's online check (the Boss, 2026-12-13)", () => {
  it("takes a check-in only with a proper token, and cleans what it says", () => {
    expect(cleanHelperBeat({ token: "short" })).toBeNull();
    const ok = cleanHelperBeat({ token: "a".repeat(40), host: "GPD<script>", gpu: "", ai: true });
    expect(ok?.host).toBe("GPDscript");
    expect(ok?.gpu).toBeNull();
    expect(ok?.ai).toBe(true);
    expect(ok?.tailscale).toBe(false);
  });
  it("knows the graphics-card PC, where the engine only stands by", () => {
    const row = JSON.stringify({ host: "GPD-POCKET4", at: "x" });
    expect(isHelperPc(row, "gpd-pocket4")).toBe(true);
    expect(isHelperPc(row, "INTEL-PC")).toBe(false);
    for (const bad of [null, undefined, "", "{", "[]", '{"host":""}', '{"host":"laptop"}']) expect(isHelperPc(bad, "laptop")).toBe(false);
  });
  it("counts the laptop online for 3 minutes after a check-in", () => {
    const now = Date.parse("2026-12-13T21:00:00Z");
    expect(helperOnline({ at: "2026-12-13T20:58:30Z" }, now)).toBe(true);
    expect(helperOnline({ at: "2026-12-13T20:56:00Z" }, now)).toBe(false);
    expect(helperOnline(null, now)).toBe(false);
  });
});
