// CoDUB worker: Claude Code on this PC builds CoDUB ideas the Boss sends from Telegram (the Boss, 2026-12-23: "switch
// over to my Intel. Like u said earlier it works like my signal engine. If its powered off then the send to claude
// button on telegram responds with status message asking me to do it manually or turn on Intel").
//
// Every 10 minutes (the Boss, 2026-12-27: "do codub checks every 10mins"; was 20 seconds) and straight after each
// build, it checks in with CoDUB (codub-api `pc_poll`, signed with the hub key the engine already holds):
// that check-in is how the Telegram bot knows the Intel is on. When a job is waiting it gets the full Claude prompt,
// clones the repository into its own folder, runs Claude Code headless there (one job at a time, with a time limit),
// and reports how it went (`pc_report`). Claude itself marks the idea in review, builds, merges and marks it complete.
//
// Set up once on this PC with CoDUB-Claude-setup.bat (in this folder; the engine also puts a "CoDUB Claude setup" icon
// on the desktop until it's done): it puts Git and Claude Code on the PC and saves two tokens in
// C:\ProgramData\CoDUB\codub-worker.json (administrators and this PC only). The tokens never leave the PC: they're only handed to Claude Code and Git when a job runs.
import { execFile, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import { hostname } from "node:os";
import path from "node:path";

export const POLL_MS = 10 * 60_000;
const RETRY_MS = 2 * 60_000;
const HUB = "https://zqwngcndkxgxuwqyxihi.supabase.co";
const KEEP_DAYS = 2;
export const SETTINGS_FILE = "C:\\ProgramData\\CoDUB\\codub-worker.json";

export type WorkerSettings = { claude_token?: string; github_token?: string; claude_path?: string };
export type Job = {
  id: string;
  request_id: string;
  title: string;
  repo: string | null;
  prompt: string;
  max_minutes: number;
};

/** Claude's last `RESULT:` line: ok with the pull request link, or failed with a reason. */
export function parseResult(out: string): { ok: boolean; note: string; pr: string | null } {
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const last = [...lines].reverse().find((l) => /^\**RESULT:?\**/i.test(l));
  const prs = out.match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g);
  const pr = prs ? prs[prs.length - 1] : null;
  if (!last) return { ok: false, note: "Claude stopped without saying how it went.", pr };
  const body = last.replace(/^\**RESULT:?\**\s*/i, "");
  const ok = /^ok\b/i.test(body);
  const note = body.replace(/^(ok|failed)\b[:\s-]*/i, "").replace(/https:\/\/github\.com\/\S+/g, "").trim();
  return { ok, note: note.slice(0, 500) || (ok ? "" : "no reason given"), pr };
}

/** Only CoDUB's own repository is ever cloned. */
export function repoOk(repo: string | null): repo is string {
  return repo === "ogstreamz196/CoDUB-Launchpad";
}

/** Where Claude Code is on this PC: the setup's saved path, else the usual install places of any user on the PC. */
export function findClaude(s: WorkerSettings, users = "C:\\Users"): string | null {
  if (s.claude_path && existsSync(s.claude_path)) return s.claude_path;
  const tries: string[] = [];
  try {
    for (const u of readdirSync(users)) {
      tries.push(path.join(users, u, ".local", "bin", "claude.exe"));
      tries.push(path.join(users, u, "AppData", "Roaming", "npm", "claude.cmd"));
    }
  } catch {
    /* not Windows */
  }
  tries.push("/usr/local/bin/claude", "/usr/bin/claude");
  return tries.find((p) => existsSync(p)) ?? null;
}

function findGit(): string | null {
  const tries = ["C:\\Program Files\\Git\\cmd\\git.exe", "C:\\Program Files (x86)\\Git\\cmd\\git.exe", "/usr/bin/git"];
  return tries.find((p) => existsSync(p)) ?? null;
}

export const SETUP_PS1 = String.raw`# CoDUB Claude setup (OG SIGNAL ENGINE). Run once, as administrator, from the desktop icon.
$ErrorActionPreference = "Stop"
Write-Host "CoDUB Claude setup: Claude on this PC will build CoDUB ideas you send from Telegram." -ForegroundColor Cyan
if (-not (Test-Path "C:\Program Files\Git\cmd\git.exe")) {
  Write-Host "1/4 Installing Git..."
  winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements
} else { Write-Host "1/4 Git is already here." }
$claude = Get-ChildItem "C:\Users\*\.local\bin\claude.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $claude) {
  Write-Host "2/4 Installing Claude Code..."
  Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
  $claude = Get-ChildItem "C:\Users\*\.local\bin\claude.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
} else { Write-Host "2/4 Claude Code is already here." }
if (-not $claude) { Write-Host "Claude Code didn't install. Close this, restart the PC and try again." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
Write-Host ""
Write-Host "3/4 Claude sign-in. A browser opens: sign in with your Claude account, then come back here." -ForegroundColor Cyan
Write-Host "    When it shows a long token starting sk-ant-oat, copy it."
& $claude.FullName setup-token
$ct = Read-Host "Paste the Claude token here"
Write-Host ""
Write-Host "4/4 GitHub. A browser opens on GitHub's new-token page." -ForegroundColor Cyan
Write-Host "    Name: Intel CoDUB. Expiration: 1 year. Repository access: Only select repositories -> CoDUB-Launchpad."
Write-Host "    Permissions -> Repository: Contents = Read and write, Pull requests = Read and write. Then Generate token and copy it."
Start-Process "https://github.com/settings/personal-access-tokens/new"
$gt = Read-Host "Paste the GitHub token here"
New-Item -ItemType Directory -Force -Path "C:\ProgramData\CoDUB" | Out-Null
$file = "C:\ProgramData\CoDUB\codub-worker.json"
@{ claude_token = $ct.Trim(); github_token = $gt.Trim(); claude_path = $claude.FullName } | ConvertTo-Json | Set-Content -Path $file -Encoding UTF8
icacls $file /inheritance:r /grant:r "*S-1-5-32-544:F" "*S-1-5-18:F" | Out-Null
Write-Host ""
Write-Host "Done! Within a minute Telegram's /intel will say the Intel is ready for Claude." -ForegroundColor Green
Read-Host "Press Enter to close"
`;

export function startCodubWorker(o: {
  log: (s: string) => void;
  dir: string;
  logs: string;
  version: string;
  hubKey: () => Promise<string>;
}) {
  const settingsFiles = [SETTINGS_FILE, path.join(o.dir, "codub-worker.json")];
  const work = path.join(o.dir, "codub-work");
  const icon = "C:\\Users\\Public\\Desktop\\CoDUB Claude setup.cmd";
  let busy: string | null = null;
  let last: { at: string; ok: boolean; note: string } | null = null;
  let state = "starting";
  let setupWritten = false;

  const read = (): WorkerSettings => {
    for (const f of settingsFiles) {
      try {
        return JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, "")) as WorkerSettings;
      } catch {
        /* try the next place */
      }
    }
    return {};
  };

  // The desktop icon that sets it all up, shown only until it's done.
  function setupIcon(ready: boolean) {
    if (process.platform !== "win32") return;
    try {
      if (ready) {
        if (existsSync(icon)) rmSync(icon, { force: true });
        return;
      }
      if (setupWritten && existsSync(icon)) return;
      const ps1 = path.join(o.dir, "codub-setup.ps1");
      writeFileSync(ps1, SETUP_PS1.replace(/\n/g, "\r\n"));
      writeFileSync(
        icon,
        `@echo off\r\npowershell -NoProfile -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \\"${ps1}\\"'"\r\n`,
      );
      setupWritten = true;
    } catch (e) {
      o.log(`codub worker: setup icon: ${(e as Error).message}`);
    }
  }

  async function call(action: string, body: Record<string, unknown>) {
    const key = await o.hubKey();
    if (!key) throw new Error("no hub key on this PC");
    const r = await fetch(`${HUB}/functions/v1/codub-api`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-hub-key": key, apikey: key },
      body: JSON.stringify({ action, ...body }),
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await r.json().catch(() => null)) as { data?: unknown; error?: string } | null;
    if (!r.ok) throw new Error(`${action} ${r.status} ${j?.error ?? ""}`.trim());
    return ((j && "data" in j ? j.data : j) ?? {}) as Record<string, unknown>;
  }

  const sh = (file: string, args: string[], cwd: string, env: NodeJS.ProcessEnv) =>
    new Promise<{ ok: boolean; out: string }>((done) =>
      execFile(file, args, { cwd, env, windowsHide: true, timeout: 10 * 60_000, maxBuffer: 20e6 }, (e, out, err) =>
        done({ ok: !e, out: `${out}${err}` }),
      ),
    );

  function tidy() {
    try {
      for (const d of readdirSync(work)) {
        const p = path.join(work, d);
        if (Date.now() - statSync(p).mtimeMs > KEEP_DAYS * 86_400_000) rmSync(p, { recursive: true, force: true });
      }
    } catch {
      /* nothing to tidy */
    }
  }

  async function runJob(job: Job, s: WorkerSettings, claude: string, git: string) {
    const jobLog = path.join(o.logs, `codub-${job.id}.log`);
    const note = (l: string) => {
      try {
        appendFileSync(jobLog, `${new Date().toISOString()} ${l}\n`);
      } catch {
        /* the log is a nice-to-have */
      }
    };
    o.log(`codub worker: job ${job.id} started (${job.title})`);
    const report = async (ok: boolean, text: string, pr: string | null) => {
      last = { at: new Date().toISOString(), ok, note: text };
      o.log(`codub worker: job ${job.id} ${ok ? "finished" : "failed"}: ${text}`);
      await call("pc_report", { job_id: job.id, ok, note: text, pr_url: pr }).catch((e) =>
        o.log(`codub worker: report failed: ${(e as Error).message}`),
      );
    };
    if (!repoOk(job.repo)) return report(false, "That idea isn't in CoDUB's repository, so the Intel won't build it.", null);
    mkdirSync(work, { recursive: true });
    tidy();
    const folder = path.join(work, `${new Date().toISOString().slice(0, 10)}-${job.id.slice(0, 8)}`);
    // Git and Claude get the GitHub token from the environment only: it's never written into the repository.
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      GH_TOKEN: s.github_token,
      GITHUB_TOKEN: s.github_token,
      CLAUDE_CODE_OAUTH_TOKEN: s.claude_token,
      DISABLE_AUTOUPDATER: "1",
      GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_COUNT: "3",
      GIT_CONFIG_KEY_0: "credential.helper",
      GIT_CONFIG_VALUE_0: '!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f',
      GIT_CONFIG_KEY_1: "user.name",
      GIT_CONFIG_VALUE_1: "CoDUB on Intel",
      GIT_CONFIG_KEY_2: "user.email",
      GIT_CONFIG_VALUE_2: "codub-intel@users.noreply.github.com",
      PATH: `${path.dirname(git)}${path.delimiter}${path.dirname(claude)}${path.delimiter}${process.env.PATH ?? ""}`,
    };
    const clone = await sh(git, ["clone", "--depth", "50", `https://github.com/${job.repo}.git`, folder], work, env);
    note(`clone: ${clone.out}`);
    if (!clone.ok) return report(false, "The Intel couldn't download the repository (GitHub sign-in?).", null);
    await sh(git, ["checkout", "-b", `intel/${job.id.slice(0, 8)}`], folder, env);
    // Claude Code, headless, in that folder: the prompt goes in on stdin; it may run anything it needs there.
    const out = await new Promise<string>((done) => {
      let text = "";
      const child = spawn(
        claude,
        ["-p", "--permission-mode", "bypassPermissions", "--output-format", "text"],
        { cwd: folder, env, windowsHide: true, shell: claude.endsWith(".cmd") },
      );
      const stop = setTimeout(() => {
        text += `\nRESULT: failed It took longer than ${job.max_minutes} minutes, so the Intel stopped it.`;
        child.kill();
      }, job.max_minutes * 60_000);
      const take = (b: Buffer) => {
        const t = b.toString();
        text += t;
        note(t.trimEnd());
      };
      child.stdout.on("data", take);
      child.stderr.on("data", take);
      child.on("error", (e) => {
        text += `\nRESULT: failed Claude Code didn't start (${e.message}).`;
      });
      child.on("close", () => {
        clearTimeout(stop);
        done(text);
      });
      child.stdin.end(job.prompt);
    });
    const r = parseResult(out);
    await report(r.ok, r.note, r.pr);
  }

  let retry: ReturnType<typeof setTimeout> | null = null;
  async function tick() {
    const s = read();
    const claude = findClaude(s);
    const git = findGit();
    const ready = { claude: !!(claude && s.claude_token), git: !!git, github: !!s.github_token };
    setupIcon(ready.claude && ready.git && ready.github);
    try {
      const d = await call("pc_poll", { host: hostname(), version: o.version, ready, busy });
      state = busy ? "building" : (d.missing as string[] | undefined)?.length ? "needs setup" : "ready";
      const job = d.job as Job | undefined;
      if (job && !busy && claude && git) {
        busy = job.id;
        state = "building";
        void runJob(job, s, claude, git)
          .catch((e) => o.log(`codub worker: job ${job.id}: ${(e as Error).message}`))
          .finally(() => {
            busy = null;
            void tick(); // the next idea straight away, not in 10 minutes
          });
      }
    } catch (e) {
      state = `offline: ${(e as Error).message}`.slice(0, 120);
      // Offline for a moment (or the hub key isn't here yet): again in 2 minutes, not 10.
      if (!retry)
        retry = setTimeout(() => {
          retry = null;
          void tick();
        }, RETRY_MS);
      retry.unref?.();
    }
  }

  void tick();
  const timer = setInterval(() => void tick(), POLL_MS);
  timer.unref?.();
  o.log("codub worker: started (Claude builds CoDUB ideas sent from Telegram)");
  return { state: () => ({ state, busy, last }) };
}
