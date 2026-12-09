import { describe, expect, it } from "vitest";
import {
  ENGINE_STALE_MS,
  ORDER_MAX_AGE_MS,
  cleanLinkCode,
  engineHolds,
  engineSummary,
  linkCode,
  orderToRun,
} from "./signal-engine";
import { isPcAsk, pairCodeIn } from "./pc-engine-bot.server";
import { isSecretKey, toCsv } from "../../tools/signal-engine/explorer";
import { BOOTSTRAP_JS, INSTALL_BAT, RUN_BAT, SETUP_PS1 } from "./signal-engine-files";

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
    for (const f of [BOOTSTRAP_JS, INSTALL_BAT, RUN_BAT, SETUP_PS1])
      expect(f).not.toMatch(/eyJ|sk_live|service_role|bot\d+:/i);
  });

  it("runs each order once, and never an old one", () => {
    const o = { id: "a1", cmd: "restart" as const, at: new Date(now - 1000).toISOString() };
    expect(orderToRun(o, undefined, now)?.id).toBe("a1");
    expect(orderToRun(o, "a1", now)).toBeNull();
    expect(
      orderToRun({ ...o, at: new Date(now - ORDER_MAX_AGE_MS - 1).toISOString() }, undefined, now),
    ).toBeNull();
    expect(orderToRun({ ...o, cmd: "format" as never }, undefined, now)).toBeNull();
  });
  it("says where the signals run", () => {
    expect(
      engineSummary({ at: new Date(now).toISOString(), host: "OG-PC" }, false, true, now),
    ).toMatch(/OG-PC/);
    expect(engineSummary(null, true, true, now)).toMatch(/Connection off/);
    expect(engineSummary(null, false, false, now)).toMatch(/No PC/);
  });
  it("asks where things go and makes every data folder", () => {
    expect(SETUP_PS1).toMatch(/Where should the program go/);
    expect(SETUP_PS1).toMatch(/Where should the data and backups go/);
    for (const f of [
      "Database",
      "Cloud-Copy",
      "Backups\\Daily",
      "Backups\\Weekly",
      "Backups\\Cloud-Nightly",
      "Exports",
      "Logs",
    ])
      expect(SETUP_PS1).toContain(`'${f}'`);
    // Plain ASCII, so Windows PowerShell reads it right; RUN.bat works from any folder.
    expect([...(SETUP_PS1 + INSTALL_BAT + RUN_BAT)].every((c) => c.charCodeAt(0) < 127)).toBe(true);
    expect(RUN_BAT).toContain('cd /d "%~dp0"');
    // No limit on how long the engine's task runs (Windows' default stops it after 3 days).
    expect(SETUP_PS1).toContain("-ExecutionTimeLimit ([TimeSpan]::Zero)");
  });
  it("knows the /pc command", () => {
    expect(isPcAsk("/pc")).toBe(true);
    expect(isPcAsk("/pc@OGCopyBot")).toBe(true);
    expect(isPcAsk("/pcx")).toBe(false);
    expect(isPcAsk("/pc 72PL-7AYT")).toBe(true);
    expect(pairCodeIn("/pc 72pl-7ayt")).toBe("72PL-7AYT");
    expect(pairCodeIn("/pc@OGCopyBot 72PL7AYT")).toBe("72PL-7AYT");
    expect(pairCodeIn("/pc")).toBeNull();
    expect(pairCodeIn("/pc 10OI-ABCD")).toBeNull();
  });
  it("hides secrets and exports CSV in the desktop app", () => {
    expect(isSecretKey("signals.engine.auth")).toBe(true);
    expect(isSecretKey("copy.feedToken")).toBe(true);
    expect(isSecretKey("signals.scanlog")).toBe(false);
    expect(
      toCsv([
        { a: 1, b: 'x,"y"' },
        { a: 2, c: { d: 1 } },
      ]),
    ).toBe('a,b,c\n1,"x,""y""",\n2,,"{""d"":1}"');
  });

  // One install for every future build: a change that stops the PC engine building, or breaks its starter,
  // fails here before it can be merged.
  it("the PC engine and its starter still build", async () => {
    const { buildEngine } = await import("../../tools/signal-engine/build.mjs");
    const code = await buildEngine();
    expect(code.length).toBeGreaterThan(200_000);
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { execFileSync } = await import("node:child_process");
    const dir = mkdtempSync(join(tmpdir(), "og-engine-"));
    writeFileSync(join(dir, "bootstrap.mjs"), BOOTSTRAP_JS);
    writeFileSync(join(dir, "engine.mjs"), code);
    execFileSync(process.execPath, ["--check", join(dir, "bootstrap.mjs")]);
    execFileSync(process.execPath, ["--check", join(dir, "engine.mjs")]);
  }, 120_000);
});
