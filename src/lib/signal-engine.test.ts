import { describe, expect, it } from "vitest";
import {
  ENGINE_STALE_MS,
  ORDER_MAX_AGE_MS,
  cleanLinkCode,
  engineHolds,
  engineSummary,
  linkCode,
  orderToRun,
  parseEngineKeys,
  withEngineKey,
} from "./signal-engine";
import { isPcAsk, pairCodeIn } from "./pc-engine-bot.server";
import { isSecretKey, toCsv } from "../../tools/signal-engine/explorer";
import {
  BOOTSTRAP_JS,
  INSTALL_BAT,
  RECONNECT_BAT,
  RECONNECT_PS1,
  RUN_BAT,
  SETUP_PS1,
} from "./signal-engine-files";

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
    for (const f of [BOOTSTRAP_JS, INSTALL_BAT, RUN_BAT, SETUP_PS1, RECONNECT_BAT, RECONNECT_PS1])
      expect(f).not.toMatch(/eyJ|sk_live|service_role|bot\d+:/i);
  });

  // Pairing the laptop on 13 Dec 2026 locked the engine PC out of updates for nine days: one key for all PCs.
  it("keeps every PC's key when another PC is paired", async () => {
    const h = (c: string) => c.repeat(64);
    const old = parseEngineKeys(JSON.stringify({ hash: h("a"), at: "x" }));
    expect(old.map((k) => k.hash)).toEqual([h("a")]);
    const two = withEngineKey(old, { hash: h("b"), at: "x", host: "MINI-INTEL" });
    expect(two).toHaveLength(2);
    const again = withEngineKey(two, { hash: h("c"), at: "x", host: "MINI-INTEL" });
    expect(again.map((k) => k.hash)).toEqual([h("a"), h("c")]);
    expect(parseEngineKeys("null")).toEqual([]);
    expect(parseEngineKeys('{"keys":[{"hash":""}]}')).toEqual([]);

    const eng = await import("./signal-engine.server");
    const rows = new Map<string, string>();
    const admin = {
      from: () => ({
        select: () => ({
          eq: (_: string, k: string) => ({
            maybeSingle: async () => ({ data: rows.has(k) ? { value: rows.get(k) } : null }),
          }),
        }),
        upsert: async (r: { key: string; value: string }) => {
          rows.set(r.key, r.value);
          return { error: null };
        },
      }),
    };
    const pair = async (host: string) => {
      const { code, poll } = await eng.startLink(admin, host);
      expect((await eng.pollLink(admin, code, poll)).status).toBe("waiting");
      expect(await eng.approveLink(admin, code)).toBe(true);
      const r = await eng.pollLink(admin, code, poll);
      if (r.status !== "ok") throw new Error(r.status);
      expect((await eng.pollLink(admin, code, poll)).status).toBe("expired");
      return r.engineKey;
    };
    const intel = await pair("MINI-INTEL");
    const pocket = await pair("GPD4");
    expect(await eng.engineKeyOk(admin, intel)).toBe(true);
    expect(await eng.engineKeyOk(admin, pocket)).toBe(true);
    expect(await eng.engineKeyOk(admin, "oge_wrong")).toBe(false);
    const intel2 = await pair("MINI-INTEL");
    expect(await eng.engineKeyOk(admin, intel)).toBe(false);
    expect(await eng.engineKeyOk(admin, intel2)).toBe(true);
    expect([...rows.values()].join()).not.toContain(intel2);
    await eng.unpairEngine(admin);
    expect(await eng.engineKeyOk(admin, pocket)).toBe(false);
    expect(await eng.enginePaired(admin)).toBe(false);
  });
  it("says when the engine PC's key is refused, not another PC's", async () => {
    const { engineKeyRefused } = await import("./signal-engine.server");
    expect(engineKeyRefused('{"keyOk":false}', "MINI-INTEL")).toBe(true);
    expect(engineKeyRefused('{"keyOk":false,"host":"GPD4"}', "MINI-INTEL")).toBe(false);
    expect(engineKeyRefused('{"keyOk":true}', "MINI-INTEL")).toBe(false);
    expect(engineKeyRefused(null)).toBe(false);
  });
  it("reconnects a PC whose key is refused, keeping its old settings until approved", async () => {
    const { createServer } = await import("node:http");
    const { mkdtempSync, writeFileSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { spawn } = await import("node:child_process");
    let approved = false;
    const srv = createServer((req, res) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => {
        const { action } = JSON.parse(b);
        const say = (s: number, j: unknown) => res.writeHead(s).end(JSON.stringify(j));
        if (action === "link-start") return say(200, { code: "ABCD-2345", poll: "p" });
        if (action === "link-poll")
          return say(
            200,
            approved ? { status: "ok", engineKey: "new", env: {} } : { status: "expired" },
          );
        say(req.headers["x-og-engine-key"] === "new" ? 200 : 401, { version: "v" });
      });
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const site = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
    const dir = mkdtempSync(join(tmpdir(), "og-pair-"));
    const cfg = join(dir, "config.json");
    writeFileSync(
      join(dir, "bootstrap.mjs"),
      BOOTSTRAP_JS.replace("https://ogbot.co.uk", site).replace("sleep(5000)", "sleep(10)"),
    );
    writeFileSync(cfg, '{"engineKey":"old"}');
    const run = (arg: string) =>
      new Promise<number | null>((r) =>
        spawn(process.execPath, [join(dir, "bootstrap.mjs"), arg], { stdio: "ignore" }).on(
          "exit",
          r,
        ),
      );
    expect(await run("--check")).toBe(2);
    expect(await run("--pair")).not.toBe(0);
    expect(readFileSync(cfg, "utf8")).toContain("old");
    approved = true;
    expect(await run("--pair")).toBe(0);
    expect(await run("--check")).toBe(0);
    srv.close();
    srv.closeAllConnections();
    expect(await run("--check")).toBe(3);
  }, 30_000);
  it("the reconnect file fetches its own setup and only fits the engine PC", () => {
    expect(RECONNECT_BAT).toContain("?file=reconnect-setup");
    expect(RECONNECT_BAT).not.toContain("?file=setup");
    expect([...(RECONNECT_BAT + RECONNECT_PS1)].every((c) => c.charCodeAt(0) < 127)).toBe(true);
    expect(RECONNECT_PS1).toContain("Run this file on the Intel PC");
    // The engine is only stopped once the PC has its new key.
    expect(RECONNECT_PS1.indexOf("--pair")).toBeLessThan(
      RECONNECT_PS1.indexOf("Stop-ScheduledTask"),
    );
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
