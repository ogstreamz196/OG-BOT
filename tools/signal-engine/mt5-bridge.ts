// Signal plan step 2 on the PC: starts the read-only MT5 price helper (MT5_BRIDGE_PY) in the Boss's own Windows
// session, where Vantage MetaTrader 5 runs (the engine itself runs as SYSTEM and can't reach MT5 from there), and
// registers it with local-mt5.ts so brokerQuote/brokerCandles read Vantage from this PC. If anything is missing
// (no Python, no MT5, nobody signed in) it says so in the heartbeat and the cloud's MetaApi carries on as before.
import { createHash, randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { MT5_BRIDGE_PORT, MT5_BRIDGE_PY } from "../../src/lib/mt5-bridge-py";
import {
  parseLocalCandles,
  parseLocalQuote,
  parseLocalSymbols,
  setLocalMt5,
  type LocalMt5,
  type LocalQuote,
} from "../../src/lib/local-mt5";

export type BridgeState = {
  ok: boolean;
  note: string;
  company?: string;
  server?: string | null;
  connected?: boolean;
  quotes?: number;
  at: string;
};

const TASK = "OG MT5 Bridge";
const DIR = path.join(process.env.ProgramData ?? "C:\\ProgramData", "OG-MT5-BRIDGE");
const BASE = `http://127.0.0.1:${MT5_BRIDGE_PORT}`;
const VERSION = createHash("sha256").update(MT5_BRIDGE_PY).digest("hex").slice(0, 12);

function ps(script: string): Promise<{ ok: boolean; out: string }> {
  const enc = Buffer.from(script, "utf16le").toString("base64");
  return new Promise((r) =>
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
      { windowsHide: true, timeout: 90_000 },
      (e, stdout, stderr) =>
        r({ ok: !e, out: `${stdout ?? ""}${stderr ?? ""}`.trim().slice(0, 400) }),
    ),
  );
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function startMt5Bridge(opts: {
  log: (line: string) => void;
  python: () => string | null | undefined;
}): { state: () => BridgeState; stop: () => void } {
  const { log } = opts;
  let state: BridgeState = { ok: false, note: "starting", at: new Date().toISOString() };
  let key = "";
  let lastStart = 0;

  async function get(p: string, ms = 4_000): Promise<{ status: number; json: unknown }> {
    const r = await fetch(`${BASE}${p}`, {
      headers: { "x-og-bridge": key },
      signal: AbortSignal.timeout(ms),
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  }

  const quotes = new Map<string, { exp: number; v: LocalQuote | null }>();
  const source: LocalMt5 = {
    async quote(symbol) {
      const hit = quotes.get(symbol);
      if (hit && hit.exp > Date.now()) return hit.v;
      const r = await get(`/quote?s=${encodeURIComponent(symbol)}`, 2_000).catch(() => null);
      const v = r?.status === 200 ? parseLocalQuote(r.json) : null;
      quotes.set(symbol, { exp: Date.now() + 1_000, v });
      return v;
    },
    async candles(symbol, timeframe, limit) {
      const r = await get(
        `/rates?s=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(timeframe)}&n=${Math.floor(limit)}`,
        8_000,
      ).catch(() => null);
      return r?.status === 200 ? parseLocalCandles(r.json) : [];
    },
    async symbols() {
      const r = await get("/symbols", 15_000).catch(() => null);
      return r?.status === 200 ? parseLocalSymbols(r.json) : [];
    },
  };

  /** Writes the helper and its key where the Boss's own account can read them, and (re)starts its task. */
  async function install(python: string): Promise<string> {
    mkdirSync(DIR, { recursive: true });
    const keyFile = path.join(DIR, "bridge-key.txt");
    key = existsSync(keyFile) ? readFileSync(keyFile, "utf8").trim() : "";
    if (!key) {
      key = randomBytes(24).toString("hex");
      writeFileSync(keyFile, key);
    }
    const script = path.join(DIR, "og_mt5_bridge.py");
    if (!existsSync(script) || readFileSync(script, "utf8") !== MT5_BRIDGE_PY)
      writeFileSync(script, MT5_BRIDGE_PY);
    const pyw = python.replace(/python\.exe$/i, "pythonw.exe");
    const exe = existsSync(pyw) ? pyw : python;
    const r = await ps(`
$ErrorActionPreference = 'Stop'
$users = (New-Object System.Security.Principal.SecurityIdentifier('S-1-5-32-545')).Translate([System.Security.Principal.NTAccount]).Value
& icacls ${q(DIR)} /grant '*S-1-5-32-545:(OI)(CI)RX' | Out-Null
$a = New-ScheduledTaskAction -Execute ${q(exe)} -Argument ${q(`"${script}"`)} -WorkingDirectory ${q(DIR)}
$t = New-ScheduledTaskTrigger -AtLogOn
$p = New-ScheduledTaskPrincipal -GroupId $users -RunLevel Limited
$s = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName ${q(TASK)} -Action $a -Trigger $t -Principal $p -Settings $s -Force | Out-Null
Start-ScheduledTask -TaskName ${q(TASK)}
'started'
`);
    return r.ok ? "helper started" : `couldn't start the helper: ${r.out}`;
  }

  async function check() {
    const at = new Date().toISOString();
    if (process.platform !== "win32") {
      state = { ok: false, note: "not Windows", at };
      return;
    }
    const h = key ? await get("/health").catch(() => null) : null;
    const j = (h?.json ?? null) as Record<string, unknown> | null;
    if (h?.status === 200 && j?.ok) {
      if (j.v !== VERSION) {
        // A newer helper came with this engine: stop the old one; the next check starts the new one.
        await get("/quit").catch(() => null);
        state = { ok: false, note: "updating the helper", at };
        setLocalMt5(null);
        return;
      }
      const connected = j.connected === true;
      state = {
        ok: connected,
        note: connected
          ? "Vantage prices from this PC's MT5"
          : "MT5 is open but not connected to Vantage",
        company: typeof j.company === "string" ? j.company : undefined,
        server: typeof j.server === "string" ? j.server : null,
        connected,
        quotes: typeof j.quotes === "number" ? j.quotes : undefined,
        at,
      };
      setLocalMt5(connected ? source : null);
      return;
    }
    setLocalMt5(null);
    if (h?.status === 503) {
      state = { ok: false, note: "MT5 isn't open (or not signed in) in your Windows session", at };
      return;
    }
    const python = opts.python();
    if (!python) {
      state = { ok: false, note: "Python not found on this PC", at };
      return;
    }
    if (Date.now() - lastStart < 3 * 60_000) {
      state = {
        ok: false,
        note: state.note.startsWith("couldn't") ? state.note : "waiting for the helper",
        at,
      };
      return;
    }
    lastStart = Date.now();
    const note = await install(python).catch(
      (e) => `couldn't start the helper: ${(e as Error).message}`,
    );
    log(`mt5 bridge: ${note}`);
    state = { ok: false, note, at };
  }

  // The key is read at once so a helper already running from before is used straight away.
  try {
    const keyFile = path.join(DIR, "bridge-key.txt");
    if (existsSync(keyFile)) key = readFileSync(keyFile, "utf8").trim();
  } catch {
    /* made on install */
  }
  const tick = () =>
    void check().catch((e) => {
      state = {
        ok: false,
        note: `check failed: ${(e as Error).message}`,
        at: new Date().toISOString(),
      };
    });
  tick();
  const timer = setInterval(tick, 30_000);
  timer.unref();
  return {
    state: () => state,
    stop: () => {
      clearInterval(timer);
      setLocalMt5(null);
    },
  };
}
