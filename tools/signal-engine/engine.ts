// OG SIGNAL ENGINE: runs on the Boss's PC (Windows, 24/7). It runs the website's own signal scan and trade watch
// (the same code as ogbot.co.uk, built fresh from each deploy), with no 50-second limit, and writes a heartbeat so
// the cloud's timed runs stand aside. Started by bootstrap.mjs, which pairs the PC once and keeps this file up to
// date. Exit code 75 asks bootstrap for the new version.
import {
  readFileSync,
  appendFileSync,
  statSync,
  renameSync,
  writeFileSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { hostname, networkInterfaces, cpus, totalmem } from "node:os";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";

const DIR = process.env.OG_ENGINE_DIR ?? process.cwd();
// The data folder the Boss chose in the installer (settings.json); <program>\Data if none.
const { dataPaths, readSettings } = await import("../../src/lib/signal-engine-layout");
const SETTINGS = path.join(DIR, "settings.json");
const PATHS = dataPaths(
  readSettings(existsSync(SETTINGS) ? readFileSync(SETTINGS, "utf8") : null).dataDir ??
    path.join(DIR, "Data"),
  path.join,
);
for (const d of Object.values(PATHS)) mkdirSync(d, { recursive: true });
const LOG = path.join(PATHS.logs, "engine.log");
const SCAN_EVERY_MS = 60_000;
const WATCH_EVERY_MS = 20_000;
const BEAT_EVERY_MS = 30_000;
const UPDATE_EVERY_MS = 5 * 60_000;

function log(line: string) {
  try {
    if ((statSync(LOG, { throwIfNoEntry: false })?.size ?? 0) > 5_000_000)
      renameSync(LOG, `${LOG}.old`);
    appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`);
  } catch {
    /* the disk is the PC's own business */
  }
}

// Settings from pairing (config.json, readable only by this PC's administrators).
const config = JSON.parse(readFileSync(path.join(DIR, "config.json"), "utf8")) as {
  engineKey: string;
  env: Record<string, string>;
  site?: string;
};
for (const [k, v] of Object.entries(config.env)) process.env[k] = v;
const SITE = config.site ?? "https://ogbot.co.uk";
// This process's own secret: the handlers accept calls carrying it instead of the cloud timer's token.
const LOCAL = randomBytes(32).toString("hex");
process.env.OG_ENGINE_LOCAL_SECRET = LOCAL;
const VERSION = process.env.OG_ENGINE_VERSION ?? "dev";

const { Route: scanRoute } = await import("../../src/routes/api/public/signal-scan");
const { Route: watchRoute } = await import("../../src/routes/api/public/trade-signal-watch");
const { supabaseAdmin } = await import("../../src/integrations/supabase/client.server");
const eng = await import("../../src/lib/signal-engine.server");
const { signalsAreQuiet, pricesAreQuiet } = await import("../../src/lib/signals-off.server");
const { SupabaseClient } = await import("@supabase/supabase-js");

type Handler = (ctx: { request: Request }) => Promise<Response>;
const handler = (r: unknown, url: string): Handler => {
  const post = (r as { options: { server: { handlers: { POST: Handler } } } }).options.server
    .handlers.POST;
  return () =>
    post({
      request: new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-og-engine-local": LOCAL },
        body: "{}",
      }),
    });
};
const runScan = handler(scanRoute, `${SITE}/api/public/signal-scan`);
const runWatch = handler(watchRoute, `${SITE}/api/public/trade-signal-watch`);

type Last = { at: string; ok: boolean; ms: number; note?: string };
let lastScan: Last | undefined;
let lastWatch: Last | undefined;
let paused = false;

async function timed(name: string, fn: Handler): Promise<Last> {
  const t = Date.now();
  try {
    const res = await fn({ request: new Request(SITE) });
    const text = (await res.text()).slice(0, 300);
    if (!res.ok) log(`${name} ${res.status} ${text}`);
    return {
      at: new Date().toISOString(),
      ok: res.ok,
      ms: Date.now() - t,
      note: text.slice(0, 120),
    };
  } catch (e) {
    log(`${name} failed: ${(e as Error).message}`);
    return { at: new Date().toISOString(), ok: false, ms: Date.now() - t, note: "error" };
  }
}

/** This PC's network card (for Wake-on-LAN) and its address on the home network. */
function nic(): { mac?: string; lanIp?: string } {
  for (const list of Object.values(networkInterfaces()))
    for (const n of list ?? [])
      if (!n.internal && n.family === "IPv4" && n.mac && n.mac !== "00:00:00:00:00:00")
        return { mac: n.mac.toUpperCase(), lanIp: n.address };
  return {};
}

let stopped = false;
/** The PC's own learning database (local-db.ts); null until it's open, or if this Node can't open one. */
let store: import("./local-db").LocalStore | null = null;
let cloudCopy: import("./cloud-copy").CloudCopy | null = null;
/** A shutdown or restart this PC has scheduled: the cloud takes the signals straight away. */
let powerAt: string | undefined;
let cmdDone: string | undefined;
let cmdNote: string | undefined;
/** What this PC has (MT5, graphics card, Python), checked at start and every hour (pc-check.ts). */
let pcCheck: import("../../src/lib/pc-check").PcCheck | undefined;
/** The read-only MT5 price helper (mt5-bridge.ts): Vantage prices from this PC. */
let mt5Bridge: ReturnType<typeof import("./mt5-bridge").startMt5Bridge> | null = null;
/** The free AI on this PC (local-ai.ts): takes one AI desk seat per wave when it's quick enough. */
let localAiRunner: ReturnType<typeof import("./local-ai").startLocalAi> | null = null;
let gpuSeat: ReturnType<typeof import("./gpu-seat").startGpuSeat> | null = null;
let codubWorker: ReturnType<typeof import("./codub-worker").startCodubWorker> | null = null;
/** Practice (signal plan step 3): every other Vantage market, read nonstop for its record, never posted. */
/** Step 5: how many market-sessions are proven / held back (market-record.ts), refreshed every 15 minutes. */
let records: { good: number; bad: number; learning: number; at: string } | undefined;
/** The busy state kept on this PC (held-state.ts) and how to write it to the cloud. */
const held = await import("../../src/lib/held-state");
const heldStore = held.newHeldStore();
let heldCloud: (() => unknown) | null = null;
async function flushHeldNow() {
  if (!heldCloud) return;
  const n = await held.flushHeld(heldStore, heldCloud as () => never).catch(() => 0);
  if (n) log(`held state: ${n} keys written to the cloud`);
}
// The engine lives on the Intel PC; the graphics-card PC only lends its AI (the Boss, 2026-12-22, isHelperPc). Here,
// before anything starts: no scans, heartbeat, orders or saved state from the helper. It keeps itself up to date and
// starts working if another PC becomes the helper.
{
  const { HELPER_KEY, isHelperPc } = await import("../../src/lib/helper-beat");
  let said = false;
  for (;;) {
    const { data, error } = await supabaseAdmin
      .from("site_content")
      .select("value")
      .eq("key", HELPER_KEY)
      .maybeSingle()
      .then((r) => r, (e: Error) => ({ data: null, error: e }));
    if (!error && !isHelperPc((data as { value?: string } | null)?.value, hostname())) break;
    if (!error && !said) log(`OG SIGNAL ENGINE ${VERSION}: standing by. This PC lends its graphics card; the engine PC runs the signals`);
    said ||= !error;
    await new Promise((r) => setTimeout(r, error ? 30_000 : UPDATE_EVERY_MS));
    await checkUpdate();
  }
}
/** The last fix this PC made by itself (self-fix.ts), sent in the heartbeat. */
let lastFix: { at: string; issue: string; action: string; ok: boolean; note?: string } | undefined;
let practice: { markets: number; round: number; read: number; setups: number; at?: string } = {
  markets: 0,
  round: 0,
  read: 0,
  setups: 0,
};

/** Where the OFFLINE FORGE on this PC reads how the engine is doing. Only these safe fields, never keys. */
const FORGE_STATUS = path.join(
  process.env.ProgramData || path.join(process.env.SystemDrive || "C:", path.sep, "ProgramData"),
  "OG-SIGNAL-ENGINE",
  "status.json",
);
function writeForgeStatus() {
  if (process.platform !== "win32") return;
  try {
    mkdirSync(path.dirname(FORGE_STATUS), { recursive: true });
    const ai = localAiRunner?.state();
    const gpu = gpuSeat?.state();
    const body = {
      at: new Date().toISOString(),
      host: hostname(),
      version: VERSION,
      paused,
      scan: lastScan,
      watch: lastWatch,
      ai: ai ? { ok: ai.ok, note: ai.note, model: ai.model, ms: ai.ms, source: ai.source } : null,
      gpu: gpu ? { ok: gpu.ok, model: gpu.model } : null,
    };
    writeFileSync(`${FORGE_STATUS}.part`, JSON.stringify(body));
    renameSync(`${FORGE_STATUS}.part`, FORGE_STATUS);
  } catch {
    /* the Forge just doesn't see it */
  }
}

async function beat() {
  writeForgeStatus();
  try {
    stopped = await eng.engineStopped(supabaseAdmin);
    paused = stopped || !!powerAt;
    await eng.writeBeat(supabaseAdmin, {
      at: new Date().toISOString(),
      host: hostname(),
      version: VERSION,
      paused,
      ...nic(),
      cmdDone,
      cmdNote,
      powerAt,
      scan: lastScan,
      watch: lastWatch,
      store: store?.stats(),
      pc: pcCheck,
      mt5: mt5Bridge?.state(),
      ai: localAiRunner?.state(),
      gpu: gpuSeat?.state(),
      codub: codubWorker?.state(),
      practice: practice.markets ? practice : undefined,
      records,
      fix: lastFix,
    });
  } catch (e) {
    log(`heartbeat failed: ${(e as Error).message}`);
  }
}

async function loop(every: number, fn: () => Promise<void>, quietEvery = every) {
  for (;;) {
    const t = Date.now();
    if (!paused) await fn();
    if (quietEvery !== every && (await pricesAreQuiet())) {
      await new Promise((r) => setTimeout(r, Math.max(1_000, quietEvery - (Date.now() - t))));
      continue;
    }
    await new Promise((r) => setTimeout(r, Math.max(1_000, every - (Date.now() - t))));
  }
}

async function checkUpdate() {
  try {
    const r = await fetch(`${SITE}/api/public/signal-engine`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-og-engine-key": config.engineKey },
      body: JSON.stringify({ action: "version" }),
    });
    const j = (await r.json().catch(() => null)) as { version?: string } | null;
    const bad = existsSync(path.join(DIR, "bad-version.txt"))
      ? readFileSync(path.join(DIR, "bad-version.txt"), "utf8").trim()
      : "";
    if (j?.version && VERSION !== "dev" && j.version !== VERSION && j.version !== bad) {
      log(`new version ${j.version} (running ${VERSION}): restarting to update`);
      await flushHeldNow();
      process.exit(75);
    }
  } catch {
    /* offline: keep running what we have */
  }
}

/** The PC check-up: PowerShell reads the hardware and MetaTrader 5 installs; never stops the engine. */
async function checkPc() {
  const { PC_CHECK_PS, parsePcCheck } = await import("../../src/lib/pc-check");
  const extra = { cores: cpus().length, ramBytes: totalmem() };
  if (process.platform !== "win32") {
    pcCheck = parsePcCheck("{}", extra);
    return;
  }
  const enc = Buffer.from(PC_CHECK_PS, "utf16le").toString("base64");
  const out = await new Promise<string>((r) =>
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
      { windowsHide: true, timeout: 120_000, maxBuffer: 1_000_000 },
      (_e, stdout) => r(String(stdout ?? "")),
    ),
  );
  pcCheck = parsePcCheck(out, extra);
  log(`pc check: ${JSON.stringify(pcCheck)}`);
}

/* ── Orders (website, Telegram /pc, the desktop app) ─────────────────────────── */

const run = (file: string, args: string[]) =>
  new Promise<boolean>((r) => execFile(file, args, { windowsHide: true }, (e) => r(!e)));

/** Runs one order on this PC and says what happened. */
async function runOrder(cmd: string): Promise<string> {
  const win = process.platform === "win32";
  if (cmd === "scan") {
    lastScan = await timed("scan", runScan);
    return lastScan.ok ? "scan done" : "scan failed";
  }
  if (cmd === "update") {
    void flushHeldNow().finally(() => setTimeout(() => process.exit(75), 1_500));
    return "updating: back in a few seconds";
  }
  if (cmd === "shutdown" || cmd === "restart") {
    if (!win) return "power orders only work on Windows";
    const ok = await run("shutdown", [
      cmd === "shutdown" ? "/s" : "/r",
      "/t",
      "60",
      "/c",
      `OG B0T: ${cmd === "shutdown" ? "shutting down" : "restarting"} in 60 seconds (Cancel shutdown to stop it).`,
    ]);
    if (!ok) return `${cmd} refused by Windows`;
    powerAt = new Date(Date.now() + 60_000).toISOString();
    await beat(); // paused at once: the cloud takes the signals
    return `${cmd} in 60 seconds`;
  }
  if (cmd === "cancel") {
    const ok = win ? await run("shutdown", ["/a"]) : false;
    powerAt = undefined;
    await beat();
    return ok ? "shutdown cancelled" : "nothing to cancel";
  }
  return "unknown order";
}

async function checkOrders() {
  try {
    const { orderToRun } = await import("../../src/lib/signal-engine");
    const order = orderToRun(await eng.readEngineOrder(supabaseAdmin), cmdDone);
    if (!order) return;
    cmdDone = order.id;
    writeFileSync(path.join(DIR, "last-order.txt"), order.id);
    cmdNote = `${order.cmd} (${order.by ?? "?"}): ${await runOrder(order.cmd)}`;
    log(`order ${cmdNote}`);
    await beat();
  } catch (e) {
    log(`orders failed: ${(e as Error).message}`);
  }
}

// Orders already there when this starts (e.g. the restart that just happened) are never run again.
cmdDone = existsSync(path.join(DIR, "last-order.txt"))
  ? readFileSync(path.join(DIR, "last-order.txt"), "utf8").trim()
  : undefined;
{
  const o = await eng.readEngineOrder(supabaseAdmin).catch(() => null);
  if (o) cmdDone = o.id;
}

/* ── The desktop app (OG B0T Control) ──────────────────────────────────────── */

const started = Date.now();
const TOKEN_FILE = path.join(DIR, "control-key.txt");
const uiToken = existsSync(TOKEN_FILE)
  ? readFileSync(TOKEN_FILE, "utf8").trim()
  : randomBytes(24).toString("hex");
if (!existsSync(TOKEN_FILE)) writeFileSync(TOKEN_FILE, uiToken);
const { startExplorer, EXPLORER_PORT } = await import("./explorer");
startExplorer(uiToken, {
  admin: supabaseAdmin,
  // The desktop app reads the PC's own copies (shadows: signals.db; the rest: Cloud-Copy), the cloud only
  // for a table not copied yet.
  read: { from: (rel: string) => cloudCopy?.from(rel) ?? supabaseAdmin.from(rel as never) },
  paths: PATHS,
  storage: () => ({ store: store?.stats() ?? null, cloud: cloudCopy?.stats() ?? null }),
  dir: DIR,
  logFile: LOG,
  local: () => ({
    version: VERSION,
    paused,
    uptime: `${Math.round((Date.now() - started) / 60_000)} min`,
    store: store?.stats() ?? null,
  }),
  order: async (cmd) => {
    const note = await runOrder(cmd);
    cmdNote = `${cmd} (desktop): ${note}`;
    void beat();
    return note;
  },
  setConnection: async (on) => {
    await eng.setEngineStopped(supabaseAdmin, !on);
    await beat();
  },
});

/** The desktop icon: an app window (Edge) on the shared desktop, so it's there whoever signs in. */
async function desktopIcon() {
  if (process.platform !== "win32") return;
  const url = `http://127.0.0.1:${EXPLORER_PORT}/?k=${uiToken}`;
  const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
  const lnk = "C:\\Users\\Public\\Desktop\\OG B0T Control.lnk";
  const ps = existsSync(edge)
    ? `$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${lnk}');$s.TargetPath='${edge}';$s.Arguments='--app=${url}';$s.Description='OG B0T Control';$s.Save()`
    : "";
  const ok = ps ? await run("powershell.exe", ["-NoProfile", "-Command", ps]) : false;
  if (!ok)
    writeFileSync(
      "C:\\Users\\Public\\Desktop\\OG B0T Control.url",
      `[InternetShortcut]\r\nURL=${url}\r\n`,
    );
}

log(`OG SIGNAL ENGINE ${VERSION} started on ${hostname()}`);
// Stage 2: the learning data (shadow trades) lives on this PC from here on; the cloud keeps its old rows.
const { startLocalStore } = await import("./local-db");
const { RETIRED_MARKETS } = await import("../../src/lib/signal-markets");
store = await startLocalStore({
  paths: PATHS,
  log,
  SupabaseClient,
  admin: supabaseAdmin,
  periods: [7, 30, 90],
  retired: [...RETIRED_MARKETS],
  quiet: pricesAreQuiet,
}).catch((e) => {
  log(`local database failed: ${(e as Error).message}`);
  return null;
});
// The engine's busy state stays on this PC (the Boss, 2026-12-10, held-state.ts): lab stats, the scan log,
// spreads and the strategies' lastTry times are kept here and written to the cloud every 5 minutes, not
// every minute. The heartbeat, settings and everything the website reads still go straight to the cloud.
try {
  const proto = SupabaseClient.prototype as unknown as { from: (rel: string) => unknown };
  const before = proto.from;
  // Every other setting is read from the PC too (settings-mirror.ts): one small check every 15 seconds (30 while the
  // signals are off) picks up what the website or Telegram changed.
  const settings = (await import("../../src/lib/settings-mirror")).newMirror(
    () => before.call(supabaseAdmin, "site_content") as never,
  );
  await settings.refresh();
  let looks = 0;
  setInterval(() => {
    void pricesAreQuiet().then((q) => (looks++ % 2 && q ? false : settings.refresh()));
  }, 15_000).unref();
  setInterval(() => log(`settings: ${JSON.stringify(settings.stats())}`), 60 * 60_000).unref();
  proto.from = function (this: unknown, rel: string) {
    if (rel !== "site_content") return before.call(this, rel);
    return held.heldTable(heldStore, () => settings.table(() => before.call(this, rel)));
  };
  heldCloud = () => before.call(supabaseAdmin, "site_content");
  setInterval(() => void flushHeldNow(), held.FLUSH_MS).unref();
  log("held state: busy engine state kept on this PC, written to the cloud every 5 minutes");
} catch (e) {
  log(`held state: ${(e as Error).message}`);
}
// The PC's copy of the cloud: live signal tables for the desktop app, and every table each night.
const { startCloudCopy } = await import("./cloud-copy");
const { isSecretKey } = await import("./explorer");
cloudCopy = await startCloudCopy({
  paths: PATHS,
  log,
  cloud: (rel) => (SupabaseClient.prototype as any).from.call(supabaseAdmin, rel),
  isSecretKey,
  quiet: pricesAreQuiet,
}).catch((e) => {
  log(`cloud copy failed: ${(e as Error).message}`);
  return null;
});
await desktopIcon().catch((e) => log(`desktop icon: ${(e as Error).message}`));
setInterval(() => void checkOrders(), 10_000);
await checkPc().catch((e) => log(`pc check: ${(e as Error).message}`));
setInterval(() => void checkPc().catch(() => {}), 60 * 60_000).unref();
// Step 2 of the signal plan: Vantage prices straight from this PC's MT5 (falls back to MetaApi by itself).
try {
  const { startMt5Bridge } = await import("./mt5-bridge");
  mt5Bridge = startMt5Bridge({ log, python: () => pcCheck?.python });
} catch (e) {
  log(`mt5 bridge: ${(e as Error).message}`);
}
// The free AI on this PC (the Boss, 2026-12-09): eases the desk's online AI use; the online keys stay the backup.
try {
  const { startLocalAi } = await import("./local-ai");
  localAiRunner = startLocalAi({ log, dir: PATHS.localAi });
} catch (e) {
  log(`local ai: ${(e as Error).message}`);
}
// The Boss's graphics-card PC joins the desk whenever it's switched on (the Boss, 2026-12-13, gpu-seat.ts).
try {
  const { startGpuSeat } = await import("./gpu-seat");
  gpuSeat = startGpuSeat({ log, lanIp: () => nic().lanIp });
} catch (e) {
  log(`gpu seat: ${(e as Error).message}`);
}
let hubKeyAskedAt = 0;
// CoDUB ideas the Boss sends from Telegram, built by Claude Code on this PC (the Boss, 2026-12-23, codub-worker.ts).
try {
  const { startCodubWorker } = await import("./codub-worker");
  codubWorker = startCodubWorker({
    log,
    dir: DIR,
    logs: PATHS.logs,
    version: VERSION,
    // From pairing, or (paired before the hub key was in ENGINE_ENV) asked once from the website.
    hubKey: async () => {
      if (process.env.OG_HUB_SERVICE_KEY) return process.env.OG_HUB_SERVICE_KEY;
      if (Date.now() - hubKeyAskedAt < 10 * 60_000) return "";
      hubKeyAskedAt = Date.now();
      const r = await fetch(`${SITE}/api/public/signal-engine`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-og-engine-key": config.engineKey },
        body: JSON.stringify({ action: "hub-key" }),
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      const j = r?.ok ? ((await r.json().catch(() => null)) as { key?: string | null } | null) : null;
      if (j?.key) process.env.OG_HUB_SERVICE_KEY = j.key;
      return j?.key ?? "";
    },
  });
} catch (e) {
  log(`codub worker: ${(e as Error).message}`);
}
await beat();
// Every 30 seconds; every 60 while the signals are off (it counts as gone after 150).
let beats = 0;
setInterval(() => {
  void pricesAreQuiet().then((q) => (beats++ % 2 && q ? undefined : beat()));
}, BEAT_EVERY_MS);
setInterval(() => void checkUpdate(), UPDATE_EVERY_MS);
// Self-fixing counters (self-fix.ts, below).
let scanFails = 0;
let watchFails = 0;
let mt5WasOk = false;
let mt5DownSince = 0;
let lastFixAt = 0;
let lastRestartAt = Date.now();
void loop(WATCH_EVERY_MS, async () => {
  lastWatch = await timed("watch", runWatch);
  watchFails = lastWatch.ok ? 0 : watchFails + 1;
}, 60_000);
void loop(SCAN_EVERY_MS, async () => {
  if (await signalsAreQuiet()) {
    lastScan = { at: new Date().toISOString(), ok: true, ms: 0, note: "signals off" };
    scanFails = 0;
    return;
  }
  lastScan = await timed("scan", runScan);
  scanFails = lastScan.ok ? 0 : scanFails + 1;
});
// Self-fixing (the Boss, 2026-12-09, self-fix.ts): when something keeps failing, the PC's free AI picks one safe
// action from a fixed list (or a simple rule does). The cloud tells the Boss what it did.
async function selfFix() {
  const sf = await import("./self-fix");
  const m = mt5Bridge?.state();
  if (m?.ok) {
    mt5WasOk = true;
    mt5DownSince = 0;
  } else if (m && mt5WasOk && !mt5DownSince) mt5DownSince = Date.now();
  const sym = {
    scanFails,
    watchFails,
    mt5DownMin: mt5DownSince ? Math.floor((Date.now() - mt5DownSince) / 60_000) : 0,
    aiDown: !localAiRunner?.state().ok,
  };
  const issue = sf.issueOf(sym);
  if (!issue || paused || Date.now() - lastFixAt < sf.FIX_GAP_MS) return;
  lastFixAt = Date.now();
  const answer = await sf.askLocalAi(issue, sf.recentLog(LOG));
  const action = sf.pickFix(answer, sym, lastRestartAt);
  const by = answer ? "the PC's AI" : "the built-in rule";
  log(`self-fix: ${issue} -> ${action} (${by})`);
  lastFix = {
    at: new Date().toISOString(),
    issue,
    action: sf.FIX_ACTIONS[action],
    ok: action !== "wait",
    note: `Chosen by ${by}.`,
  };
  if (action === "restart-mt5-bridge" && mt5Bridge) {
    mt5Bridge.stop();
    const { startMt5Bridge } = await import("./mt5-bridge");
    mt5Bridge = startMt5Bridge({ log, python: () => pcCheck?.python });
    mt5DownSince = Date.now();
  } else if (action === "restart-local-ai" && localAiRunner) {
    localAiRunner.stop();
    const { startLocalAi } = await import("./local-ai");
    localAiRunner = startLocalAi({ log, dir: PATHS.localAi });
  } else if (action === "restart-engine") {
    lastRestartAt = Date.now();
    await beat(); // tell the cloud first, so the Boss hears why
    void flushHeldNow().finally(() => setTimeout(() => process.exit(75), 1_500));
  }
}
setInterval(
  () => void selfFix().catch((e) => log(`self-fix: ${(e as Error).message}`)),
  60_000,
).unref();
// Step 5: each market's record in each session, from this PC's shadow trades, every 15 minutes.
async function refreshRecords() {
  const mr = await import("../../src/lib/market-record");
  const { saveRecords } = await import("../../src/lib/market-record.server");
  const since = new Date(Date.now() - mr.RECORD_DAYS * 86_400_000).toISOString();
  const rows: import("../../src/lib/market-record").RecRow[] = [];
  for (let from = 0; from < 1_000_000; from += 20_000) {
    const { data, error } = await (supabaseAdmin as any)
      .from("signal_shadows")
      .select("market, outcome, entry, stop, tp, created_at")
      .gte("created_at", since)
      .in("reason", mr.RECORD_REASONS)
      .in("outcome", ["win", "loss", "flat"])
      .order("created_at", { ascending: true })
      .range(from, from + 19_999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as typeof rows));
    if (!data || data.length < 20_000) break;
  }
  const recs = mr.marketRecords(rows);
  await saveRecords(supabaseAdmin, recs);
  records = {
    good: recs.rows.filter((r) => r.v === "good").length,
    bad: recs.rows.filter((r) => r.v === "bad").length,
    learning: recs.rows.filter((r) => r.v === "learning").length,
    at: recs.at,
  };
  log(`records: ${rows.length} trades, ${records.good} proven, ${records.bad} held back`);
  // Step 8: the morning report to the Boss (once a day from 08:00 UK).
  const { maybeSendDailyRecords } = await import("../../src/lib/market-record.server");
  const sent = await maybeSendDailyRecords(supabaseAdmin);
  if (sent.startsWith("sent") || sent.startsWith("failed")) log(`daily records: ${sent}`);
}
const recordsTick = () =>
  void refreshRecords().catch((e) => log(`records: ${(e as Error).message}`));
setTimeout(recordsTick, 60_000).unref();
setInterval(recordsTick, 15 * 60_000).unref();

// Backtest calibration (the Boss, 2026-12-11, "Perform back test and improve self learning on pc"): the engine
// replays itself over recent Binance history on this PC every 6 hours and saves how its signals actually did, so
// every live signal card can show an honest "signals like this hit TP1 x%" line (trade-signal-backtest.ts,
// calibrationLine) instead of nothing. A read-only learning job on the PC, not the cloud; it never changes which
// trades are taken or their lots. Crypto only: always open, free public data (gold is retired).
type BtFrame = import("../../src/lib/trade-signal-backtest").BacktestFrame;
const BACKTEST_PLAN: { ticker: string; frames: BtFrame[] }[] = [
  { ticker: "BTC", frames: ["1H", "15M"] },
  { ticker: "ETH", frames: ["1H", "15M"] },
  { ticker: "SOL", frames: ["1H", "15M"] },
];
async function backtestTick() {
  // Signals off with nothing live: no practice, no back test (the Boss, 2026-12-27, signals-off.ts).
  if (await signalsAreQuiet()) return;
  const { parseInstrument } = await import("../../src/lib/trade-signal");
  const { backtestMarket } = await import("../../src/lib/trade-signal-backtest");
  const { saveBacktest } = await import("../../src/lib/trade-signal-tracker.server");
  let done = 0;
  for (const m of BACKTEST_PLAN) {
    const inst = parseInstrument(m.ticker);
    if (!inst?.code || !(inst.binance || inst.futures)) continue;
    for (const frame of m.frames) {
      const saved = await backtestMarket({
        market: inst.code,
        binance: inst.binance,
        futures: inst.futures,
        frame,
        days: frame === "1H" ? 45 : 20,
      }).catch(() => null);
      if (saved) {
        await saveBacktest(inst.code, frame, saved);
        done++;
      }
    }
  }
  if (done) log(`backtest: refreshed ${done} market/timeframe results`);
}
const backtestTickSafe = () =>
  void backtestTick().catch((e) => log(`backtest: ${(e as Error).message}`));
setTimeout(backtestTickSafe, 3 * 60_000).unref();
setInterval(backtestTickSafe, 6 * 60 * 60_000).unref();

// Google Play listing news (the Boss, 2026-12-26: "link it so i get updates on my telegram about my listings"): the
// public store pages, once an hour, on this PC. Nothing here touches the signals or the trades.
const LISTINGS_FILE = path.join(DIR, "play-listings.json");
async function listingsTick() {
  const { checkListings } = await import("../../src/lib/play-listings");
  let book = {};
  try {
    book = JSON.parse(readFileSync(LISTINGS_FILE, "utf8"));
  } catch {
    /* first run */
  }
  const r = await checkListings(
    book,
    async (url) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      return { status: res.status, html: await res.text() };
    },
    async (text) => {
      const res = await fetch(`${SITE}/api/public/boss-alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-og-engine-key": config.engineKey },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(20_000),
      });
      return res.ok;
    },
  );
  writeFileSync(LISTINGS_FILE, JSON.stringify(r.book));
  if (r.told) log(`listings: told the Boss ${r.told} thing(s)`);
}
const listingsTickSafe = () =>
  void listingsTick().catch((e) => log(`listings: ${(e as Error).message}`));
setTimeout(listingsTickSafe, 2 * 60_000).unref();
setInterval(listingsTickSafe, 60 * 60_000).unref();

// Practice: nonstop, a few markets at a time, while this PC's MT5 is giving prices.
void (async () => {
  const { localMt5, setLocalNames } = await import("../../src/lib/local-mt5");
  const ws = await import("../../src/lib/wide-scan");
  const { SIGNAL_MARKETS, RETIRED_MARKETS } = await import("../../src/lib/signal-markets");
  const { BROKER_SYMBOLS, parseInstrument } = await import("../../src/lib/trade-signal");
  const { buildTradeSignal } = await import("../../src/lib/trade-signal-context.server");
  const { recordShadow } = await import("../../src/lib/signal-shadows.server");
  const { practiceScan } = await import("../../src/lib/signal-broadcast.server");
  const { engineConfig } = await import("../../src/lib/engine-config.server");
  let list: string[] = [];
  let listAt = 0;
  let cursor = 0;
  for (;;) {
    try {
      const local = localMt5();
      if (paused || !local || (await signalsAreQuiet())) {
        await new Promise((r) => setTimeout(r, 30_000));
        continue;
      }
      if (!list.length || Date.now() - listAt > 60 * 60_000) {
        const symbols = await local.symbols();
        const names = new Map<string, string>();
        for (const s of symbols) {
          const code = ws.codeForVantage(s.name, BROKER_SYMBOLS);
          if (code && !names.has(code)) names.set(code, s.name);
        }
        setLocalNames(names);
        const pairsOn = Boolean((await engineConfig()).group.pairs);
        // The main scan posts gold and bitcoin, and the other signal markets while "pairs" is on.
        const posted = new Set<string>(["XAUUSD", "BTCUSD", ...(pairsOn ? SIGNAL_MARKETS : [])]);
        const skip = new Set<string>([...posted, ...RETIRED_MARKETS]);
        list = ws.practiceMarkets(symbols, {
          brokerSymbols: BROKER_SYMBOLS,
          skip,
          understood: (code) => parseInstrument(`${code} signal`)?.code === code,
        });
        // The signal markets not being posted are practised too, even if MT5 lists them under another path.
        for (const m of SIGNAL_MARKETS) if (!skip.has(m) && !list.includes(m)) list.push(m);
        listAt = Date.now();
        practice.markets = list.length;
        log(`practice: ${list.length} markets`);
      }
      const { batch, cursor: next } = ws.nextBatch(list, cursor, 4);
      if (next <= cursor) practice.round++;
      cursor = next;
      const r = await practiceScan({
        build: buildTradeSignal as never,
        shadow: (s, why) => recordShadow(supabaseAdmin, (s as { summary?: never }).summary, why),
        markets: batch,
        frames: ws.PRACTICE_FRAMES,
      });
      practice = {
        ...practice,
        read: practice.read + r.read,
        setups: practice.setups + r.setups,
        at: new Date().toISOString(),
      };
    } catch (e) {
      log(`practice: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 30_000));
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
})();
process.on("unhandledRejection", (e) => log(`unhandled: ${(e as Error)?.message ?? e}`));
