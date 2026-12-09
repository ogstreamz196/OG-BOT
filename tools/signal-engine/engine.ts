// OG SIGNAL ENGINE: runs on the Boss's PC (Windows, 24/7). It runs the website's own signal scan and trade watch
// (the same code as ogbot.co.uk, built fresh from each deploy), with no 50-second limit, and writes a heartbeat so
// the cloud's timed runs stand aside. Started by bootstrap.mjs, which pairs the PC once and keeps this file up to
// date. Exit code 75 asks bootstrap for the new version.
import { readFileSync, appendFileSync, statSync, renameSync } from "node:fs";
import { hostname } from "node:os";
import { randomBytes } from "node:crypto";
import path from "node:path";

const DIR = process.env.OG_ENGINE_DIR ?? process.cwd();
const LOG = path.join(DIR, "engine.log");
const SCAN_EVERY_MS = 60_000;
const WATCH_EVERY_MS = 20_000;
const BEAT_EVERY_MS = 30_000;
const UPDATE_EVERY_MS = 30 * 60_000;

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

async function beat() {
  try {
    paused = await eng.engineStopped(supabaseAdmin);
    await eng.writeBeat(supabaseAdmin, {
      at: new Date().toISOString(),
      host: hostname(),
      version: VERSION,
      paused,
      scan: lastScan,
      watch: lastWatch,
    });
  } catch (e) {
    log(`heartbeat failed: ${(e as Error).message}`);
  }
}

async function loop(every: number, fn: () => Promise<void>) {
  for (;;) {
    const t = Date.now();
    if (!paused) await fn();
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
    if (j?.version && VERSION !== "dev" && j.version !== VERSION) {
      log(`new version ${j.version} (running ${VERSION}): restarting to update`);
      process.exit(75);
    }
  } catch {
    /* offline: keep running what we have */
  }
}

log(`OG SIGNAL ENGINE ${VERSION} started on ${hostname()}`);
await beat();
setInterval(() => void beat(), BEAT_EVERY_MS);
setInterval(() => void checkUpdate(), UPDATE_EVERY_MS);
void loop(WATCH_EVERY_MS, async () => {
  lastWatch = await timed("watch", runWatch);
});
void loop(SCAN_EVERY_MS, async () => {
  lastScan = await timed("scan", runScan);
});
process.on("unhandledRejection", (e) => log(`unhandled: ${(e as Error)?.message ?? e}`));
