import { describe, expect, it } from "vitest";
import { parseResult, repoOk, SETUP_PS1 } from "../../tools/signal-engine/codub-worker";
import { readFileSync } from "node:fs";

describe("CoDUB worker on the Intel (the Boss, 2026-12-23)", () => {
  it("reads Claude's last RESULT line", () => {
    const pr = "https://github.com/ogstreamz196/CoDUB-Launchpad/pull/371";
    expect(parseResult(`working...\nOpened ${pr}\nRESULT: ok ${pr}`)).toEqual({ ok: true, note: "", pr });
    expect(parseResult("RESULT: failed the live site never showed 3.7.0")).toMatchObject({ ok: false, note: "the live site never showed 3.7.0", pr: null });
    expect(parseResult("**RESULT:** ok")).toMatchObject({ ok: true });
    expect(parseResult("just stopped")).toMatchObject({ ok: false, note: "Claude stopped without saying how it went." });
  });
  it("only builds CoDUB's own repository", () => {
    expect(repoOk("ogstreamz196/CoDUB-Launchpad")).toBe(true);
    expect(repoOk("someone/else")).toBe(false);
    expect(repoOk(null)).toBe(false);
  });
  it("the double-click setup matches the engine's own setup script", () => {
    const bat = readFileSync("tools/signal-engine/CoDUB-Claude-setup.bat", "utf8").replace(/\r\n/g, "\n");
    expect(bat.slice(bat.indexOf("#PSSTART\n") + 9)).toBe(SETUP_PS1);
    expect(SETUP_PS1).toContain("C:\\ProgramData\\CoDUB\\codub-worker.json");
  });
});
