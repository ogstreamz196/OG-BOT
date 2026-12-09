// The files the Boss's PC gets for the OG SIGNAL ENGINE (signal-engine.ts). No secrets in here: the PC gets its
// settings only by pairing, after the Boss approves its code on ogbot.co.uk.

export const ENGINE_DIR = "C:\\OG-SIGNAL-ENGINE";

/** bootstrap.mjs: pairs the PC once (--pair), then keeps engine.mjs up to date and runs it. */
export const BOOTSTRAP_JS = `// OG SIGNAL ENGINE starter. Pairs this PC with OG B0T once, then runs the engine and keeps it up to date.
import { existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE = "https://ogbot.co.uk";
const CONFIG = path.join(DIR, "config.json");
const ENGINE = path.join(DIR, "engine.mjs");
const api = async (body, key) => {
  const r = await fetch(SITE + "/api/public/signal-engine", {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "x-og-engine-key": key } : {}) },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("OG B0T answered " + r.status);
  return r;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pair() {
  const { code, poll } = await (await api({ action: "link-start" })).json();
  console.log("");
  console.log("  Your pairing code:   " + code);
  console.log("");
  console.log("  On ogbot.co.uk open Boss > Signals control room > PC engine,");
  console.log("  type this code and tap Approve. Waiting...");
  for (let i = 0; i < 180; i++) {
    await sleep(5000);
    const j = await (await api({ action: "link-poll", code, poll })).json();
    if (j.status === "ok") {
      writeFileSync(CONFIG, JSON.stringify({ engineKey: j.engineKey, env: j.env, site: SITE }));
      console.log("  Paired. The engine will now run on this PC.");
      return;
    }
    if (j.status === "expired") throw new Error("The code expired. Run the installer again.");
  }
  throw new Error("Not approved in time. Run the installer again.");
}

async function update(key) {
  const r = await api({ action: "bundle" }, key);
  const version = r.headers.get("x-og-engine-version") || "dev";
  writeFileSync(ENGINE + ".new", await r.text());
  renameSync(ENGINE + ".new", ENGINE);
  writeFileSync(path.join(DIR, "version.txt"), version);
  return version;
}

if (process.argv.includes("--pair")) {
  await pair();
  process.exit(0);
}
if (!existsSync(CONFIG)) {
  console.error("Not paired yet: run the installer.");
  process.exit(1);
}
const { engineKey } = JSON.parse(readFileSync(CONFIG, "utf8"));
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8").trim() : "");
const VER = path.join(DIR, "version.txt");
const PREV = path.join(DIR, "engine.prev.mjs");
const PREV_VER = path.join(DIR, "version.prev.txt");
// A version that crashed straight away is skipped until a newer one is published.
const BAD = path.join(DIR, "bad-version.txt");
const OUT = path.join(DIR, "engine-out.log");
try {
  if (existsSync(OUT) && statSync(OUT).size > 5000000) renameSync(OUT, OUT + ".old");
} catch {}
let version = read(VER);
try {
  const want = (await (await api({ action: "version" }, engineKey)).json()).version;
  if (want && (!existsSync(ENGINE) || (want !== version && want !== read(BAD)))) {
    if (existsSync(ENGINE) && version) {
      copyFileSync(ENGINE, PREV);
      writeFileSync(PREV_VER, version);
    }
    version = await update(engineKey);
  }
} catch (e) {
  console.error("Update check failed (" + e.message + "), running what's here.");
  if (!existsSync(ENGINE)) process.exit(1);
}
const started = Date.now();
const child = spawn(process.execPath, [ENGINE], {
  cwd: DIR,
  stdio: "inherit",
  env: { ...process.env, OG_ENGINE_DIR: DIR, OG_ENGINE_VERSION: version },
});
child.on("exit", (code) => {
  // A new version that stops within 2 minutes (not an update restart): go back to the last good one.
  const prev = read(PREV_VER);
  if (code !== 75 && Date.now() - started < 120000 && existsSync(PREV) && prev && prev !== version) {
    console.error("Version " + version + " stopped straight away: going back to " + prev);
    writeFileSync(BAD, version);
    copyFileSync(PREV, ENGINE);
    writeFileSync(VER, prev);
  }
  process.exit(code ?? 1);
});
`;

/** RUN.bat: started by Windows at boot; never changes. Each start it fetches the latest starter (so the starter
 * updates itself too), then runs it; it restarts the engine if it ever stops and after every update. */
export const RUN_BAT = `@echo off
cd /d ${ENGINE_DIR}
:loop
curl -fsSL -o bootstrap.new "https://ogbot.co.uk/api/public/signal-engine?file=bootstrap" && move /y bootstrap.new bootstrap.mjs >nul
"%ProgramFiles%\\nodejs\\node.exe" bootstrap.mjs >> engine-out.log 2>&1
timeout /t 10 /nobreak >nul
goto loop
`;

/** INSTALL-OG-SIGNAL-ENGINE.bat: right-click > Run as administrator, once. */
export const INSTALL_BAT = `@echo off
title OG SIGNAL ENGINE setup
net session >nul 2>&1
if errorlevel 1 (
  echo Right-click this file and choose "Run as administrator".
  pause
  exit /b 1
)
echo.
echo   OG SIGNAL ENGINE: the signals run on this PC from now on.
echo.
if not exist "%ProgramFiles%\\nodejs\\node.exe" (
  echo Installing Node.js LTS ...
  winget install -e --id OpenJS.NodeJS.LTS --scope machine --silent --accept-source-agreements --accept-package-agreements
)
if not exist "%ProgramFiles%\\nodejs\\node.exe" (
  echo Node.js didn't install. Install it from nodejs.org, then run this again.
  pause
  exit /b 1
)
mkdir ${ENGINE_DIR} 2>nul
icacls ${ENGINE_DIR} /inheritance:r /grant:r SYSTEM:(OI)(CI)F Administrators:(OI)(CI)F >nul
cd /d ${ENGINE_DIR}
curl -fsSL -o bootstrap.mjs "https://ogbot.co.uk/api/public/signal-engine?file=bootstrap" || goto failed
curl -fsSL -o RUN.bat "https://ogbot.co.uk/api/public/signal-engine?file=run" || goto failed
if not exist config.json (
  "%ProgramFiles%\\nodejs\\node.exe" bootstrap.mjs --pair || goto failed
)
schtasks /Create /F /TN "OG SIGNAL ENGINE" /TR "${ENGINE_DIR}\\RUN.bat" /SC ONSTART /RU SYSTEM /RL HIGHEST >nul || goto failed
schtasks /Run /TN "OG SIGNAL ENGINE" >nul
echo.
echo   Done. The engine is running and starts by itself whenever this PC boots.
echo   Its log: ${ENGINE_DIR}\\engine.log
pause
exit /b 0
:failed
echo Something went wrong. Check the internet connection and run this again.
pause
exit /b 1
`;
