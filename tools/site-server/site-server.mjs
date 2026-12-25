// OG B0T SITE SERVER (the Boss, 2026-12-25: "Yes build it on my Intel, change the rule"). Runs ogbot.co.uk's server on
// the Intel PC instead of Lovable or paid Cloudflare Workers. Cloudflare Tunnel (a Windows service, set up by setup.ps1)
// carries visitors to it; nothing is opened on the router. Plain Node, no packages.
//
//   node site-server.mjs          run it (the scheduled task "OG B0T site" does this at start-up)
//
// Every 5 minutes it asks GitHub for the newest build (release `intel-site` on ogstreamz196/OG-BOT, made by
// .github/workflows/intel-site.yml from every code merge), installs it beside the running one, switches over and checks
// /welcome answers. A version that won't start, or crashes three times in three minutes, is rolled back and never tried
// again. Secrets live only in site.env next to this file (the Boss types them in once; never in git or chat).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = "ogstreamz196/OG-BOT";
export const TAG = "intel-site";
export const CHECK_EVERY_MS = 5 * 60_000;
export const KEEP = 3; // versions kept on disk
const CRASHES = 3;
const CRASH_WINDOW_MS = 3 * 60_000;

/** KEY=VALUE lines (# comments, optional quotes). Pure + tested. */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && val !== "") out[key] = val;
  }
  return out;
}

/** The build's zip and its version from a GitHub release. Pure + tested. */
export function pickBuild(release) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const zip = assets.find((a) => a?.name === "intel-site.zip");
  const info = assets.find((a) => a?.name === "intel-site.json");
  if (!zip || !info) return null;
  return { zip: zip.browser_download_url, info: info.browser_download_url };
}

/** A safe version name (the commit it was built from). Pure + tested. */
export const cleanVersion = (v) => (/^[0-9a-f]{7,40}$/.test(String(v ?? "")) ? String(v) : null);

/** Which version folders to delete: everything but the newest `keep` and the ones in use. Pure + tested. */
export function toPrune(folders, inUse, keep = KEEP, mtime = () => 0) {
  const sorted = [...folders].sort((a, b) => mtime(b) - mtime(a));
  return sorted.filter((v, i) => i >= keep && !inUse.includes(v));
}

/** Should the running version be rolled back? Pure + tested. */
export function crashedOut(crashTimes, now, previous) {
  const recent = crashTimes.filter((t) => now - t < CRASH_WINDOW_MS);
  return Boolean(previous) && recent.length >= CRASHES;
}

// ── the running server ──
function main() {
  const DIR = path.dirname(fileURLToPath(import.meta.url));
  const VERSIONS = path.join(DIR, "versions");
  const LOGS = path.join(DIR, "logs");
  const STATE = path.join(DIR, "state.json");
  const API = process.env.OG_SITE_API || "https://api.github.com";
  fs.mkdirSync(VERSIONS, { recursive: true });
  fs.mkdirSync(LOGS, { recursive: true });

  const logFile = path.join(LOGS, "site-server.log");
  const log = (msg) => {
    const line = `${new Date().toISOString()} ${msg}\n`;
    process.stdout.write(line);
    try {
      if (fs.existsSync(logFile) && fs.statSync(logFile).size > 5_000_000) fs.renameSync(logFile, logFile + ".old");
      fs.appendFileSync(logFile, line);
    } catch {}
  };
  const readState = () => {
    try {
      return { current: null, previous: null, bad: [], ...JSON.parse(fs.readFileSync(STATE, "utf8")) };
    } catch {
      return { current: null, previous: null, bad: [] };
    }
  };
  const writeState = (s) => fs.writeFileSync(STATE, JSON.stringify(s, null, 1));
  const env = () => {
    try {
      return parseEnv(fs.readFileSync(path.join(DIR, "site.env"), "utf8"));
    } catch {
      return {};
    }
  };
  const PORT = Number(env().PORT || 8787);
  // A site left running by an earlier site server (killed, or Windows restarted the task) would hold the port.
  const PIDFILE = path.join(DIR, "site.pid");
  try {
    const old = Number(fs.readFileSync(PIDFILE, "utf8"));
    if (old > 0) process.kill(old, "SIGKILL");
  } catch {}

  let child = null;
  let running = null;
  let stopping = false;
  let crashes = [];
  let timer = null; // a pending restart
  let trial = null; // a new version being tried: no restarts, a crash fails the trial at once
  let trialDied = false;
  const later = (fn, ms) => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };

  function start(version) {
    const entry = path.join(VERSIONS, version, "server", "index.mjs");
    if (!fs.existsSync(entry)) throw new Error(`${version} isn't installed`);
    const out = fs.openSync(path.join(LOGS, "site.log"), "a");
    clearTimeout(timer);
    stopping = false;
    child = spawn(process.execPath, [entry], {
      cwd: path.join(VERSIONS, version),
      env: { ...process.env, ...env(), NODE_ENV: "production", PORT: String(PORT), NITRO_PORT: String(PORT), HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" },
      stdio: ["ignore", out, out],
      windowsHide: true,
    });
    running = version;
    try {
      fs.writeFileSync(PIDFILE, String(child.pid));
    } catch {}
    const mine = child;
    child.on("exit", (code) => {
      if (mine !== child || stopping) return;
      if (trial === version) {
        trialDied = true;
        log(`site ${version} stopped (code ${code}) while being tried`);
        return;
      }
      crashes.push(Date.now());
      const s = readState();
      log(`site ${version} stopped (code ${code}); restarting`);
      if (crashedOut(crashes, Date.now(), s.previous) && s.current === version) {
        log(`site ${version} keeps crashing: back to ${s.previous}`);
        writeState({ ...s, current: s.previous, previous: null, bad: [...new Set([...(s.bad || []), version])] });
        crashes = [];
        later(() => start(s.previous), 2000);
        return;
      }
      later(() => start(version), 3000);
    });
    log(`site ${version} started on 127.0.0.1:${PORT}`);
  }

  function stop() {
    return new Promise((resolve) => {
      clearTimeout(timer);
      if (!child) return resolve();
      stopping = true;
      const c = child;
      child = null;
      c.once("exit", () => resolve());
      c.kill();
      setTimeout(() => {
        try {
          c.kill("SIGKILL");
        } catch {}
        resolve();
      }, 10_000);
    });
  }

  async function healthy(timeoutMs = 90_000) {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until && !trialDied) {
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/welcome`, { signal: AbortSignal.timeout(10_000) });
        // It must still be running a few seconds later: an answer from anything else on the port doesn't count.
        if (r.status === 200) {
          await new Promise((res) => setTimeout(res, 5000));
          if (!trialDied && child && child.exitCode === null) return true;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 2000));
    }
    return false;
  }

  async function install(version, zipUrl) {
    const dest = path.join(VERSIONS, version);
    if (fs.existsSync(path.join(dest, "server", "index.mjs"))) return;
    const tmp = dest + ".part";
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    const zip = path.join(VERSIONS, version + ".zip");
    const res = await fetch(zipUrl, { headers: { "User-Agent": "og-site-server" }, redirect: "follow" });
    if (!res.ok) throw new Error(`download ${res.status}`);
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    // Windows 10+ has tar.exe, which reads zip; elsewhere unzip.
    let ok = spawnSync("tar", ["-xf", zip, "-C", tmp], { windowsHide: true }).status === 0;
    if (!ok) ok = spawnSync("unzip", ["-q", "-o", zip, "-d", tmp]).status === 0;
    fs.rmSync(zip, { force: true });
    const inner = fs.existsSync(path.join(tmp, ".output")) ? path.join(tmp, ".output") : tmp;
    if (!ok || !fs.existsSync(path.join(inner, "server", "index.mjs"))) throw new Error("the build didn't unpack");
    fs.renameSync(inner, dest);
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  function prune(s) {
    let folders = [];
    try {
      folders = fs.readdirSync(VERSIONS).filter((n) => cleanVersion(n));
    } catch {}
    const mtime = (v) => {
      try {
        return fs.statSync(path.join(VERSIONS, v)).mtimeMs;
      } catch {
        return 0;
      }
    };
    for (const v of toPrune(folders, [s.current, s.previous].filter(Boolean), KEEP, mtime)) {
      fs.rmSync(path.join(VERSIONS, v), { recursive: true, force: true });
      log(`removed old version ${v}`);
    }
  }

  async function check() {
    const res = await fetch(`${API}/repos/${REPO}/releases/tags/${TAG}`, {
      headers: { "User-Agent": "og-site-server", Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const build = pickBuild(await res.json());
    if (!build) throw new Error("no build in the release yet");
    const info = await (await fetch(build.info, { headers: { "User-Agent": "og-site-server" }, redirect: "follow" })).json();
    const version = cleanVersion(info?.version);
    const s = readState();
    if (!version || version === s.current || (s.bad || []).includes(version)) return;
    log(`new build ${version}: installing`);
    await install(version, build.zip);
    const was = running;
    await stop();
    trial = version;
    trialDied = false;
    start(version);
    const ok = await healthy();
    trial = null;
    if (ok) {
      writeState({ ...s, current: version, previous: was || s.previous });
      crashes = [];
      log(`now running ${version}`);
      prune(readState());
    } else {
      log(`${version} didn't answer: back to ${was ?? "nothing"}`);
      await stop();
      writeState({ ...s, bad: [...new Set([...(s.bad || []), version])] });
      if (was) start(was);
    }
  }

  const s = readState();
  if (s.current) {
    try {
      start(s.current);
    } catch (e) {
      log(`couldn't start ${s.current}: ${e.message}`);
    }
  }
  const loop = async () => {
    try {
      await check();
    } catch (e) {
      log(`update check: ${e.message}`);
    }
    setTimeout(loop, Number(process.env.OG_SITE_CHECK_MS || CHECK_EVERY_MS));
  };
  loop();
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => {
    await stop();
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
