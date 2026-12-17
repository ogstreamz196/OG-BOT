// The free AI on the Boss's PC (the Boss, 2026-12-09: "U can add a local free ai to help ease of usuage on online
// usuage", then chose the automatic install). Once, the engine fetches Ollama from its official GitHub release into
// <data>\Local-AI, runs it on this PC only (127.0.0.1:11435), pulls a small free model and times one answer every
// hour. Only when it answers in time is it registered (src/lib/local-ai.ts) for one AI desk seat per wave; anything
// missing or slow just leaves the desk on the online keys as before, and never stops the engine.
import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { LOCAL_MODEL, setLocalAi } from "../../src/lib/local-ai";

export type LocalAiState = {
  ok: boolean;
  note: string;
  model?: string;
  /** How long the last test answer took. */
  ms?: number;
  /** "forge": the OFFLINE FORGE's AI on this PC (shared); "own": the engine's own runner. */
  source?: "forge" | "own";
  at: string;
};

/** The OFFLINE FORGE's AI runner on this PC (the Boss, 2026-12-17: "have the signal engine share the Forge's AI"). */
export const FORGE_BASE = "http://127.0.0.1:11434";

/** True when a runner's model list already has the engine's model. */
export function hasModel(tags: { models?: { name?: string }[] } | null | undefined, model = LOCAL_MODEL): boolean {
  return !!tags?.models?.some((m) => m.name === model || m.name === `${model}:latest`);
}

const PORT = 11435;
const OWN_BASE = `http://127.0.0.1:${PORT}`;
const ZIP_URL =
  "https://github.com/ollama/ollama/releases/latest/download/ollama-windows-amd64.zip";
/** A test answer slower than this means the PC is too busy: the desk stays online. */
const FAST_ENOUGH_MS = 8_000;
const TIMEOUT_MS = 12_000;

export function startLocalAi(opts: { log: (line: string) => void; dir: string }): {
  state: () => LocalAiState;
  stop: () => void;
} {
  const { log, dir } = opts;
  const bin = path.join(dir, "ollama", "ollama.exe");
  let state: LocalAiState = { ok: false, note: "starting", at: new Date().toISOString() };
  let child: ChildProcess | null = null;
  let busy = false;
  let stopped = false;
  const set = (s: Omit<LocalAiState, "at">) => {
    state = { ...s, at: new Date().toISOString() };
  };

  async function up(base = OWN_BASE): Promise<boolean> {
    try {
      const r = await fetch(`${base}/api/version`, { signal: AbortSignal.timeout(3_000) });
      return r.ok;
    } catch {
      return false;
    }
  }

  /** The Forge's runner, when it is up and already has the model (the Forge downloads it, never the engine). */
  async function forgeReady(): Promise<boolean> {
    try {
      const r = await fetch(`${FORGE_BASE}/api/tags`, { signal: AbortSignal.timeout(3_000) });
      return r.ok && hasModel((await r.json()) as { models?: { name?: string }[] });
    } catch {
      return false;
    }
  }

  async function install() {
    mkdirSync(dir, { recursive: true });
    const zip = path.join(dir, "ollama.zip");
    log("local ai: downloading the free AI runner (one time)");
    const res = await fetch(ZIP_URL, { redirect: "follow" });
    if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
    await pipeline(
      Readable.fromWeb(res.body as import("node:stream/web").ReadableStream),
      createWriteStream(`${zip}.part`),
    );
    renameSync(`${zip}.part`, zip);
    const out = path.join(dir, "ollama");
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    await new Promise<void>((ok, bad) =>
      execFile("tar", ["-xf", zip, "-C", out], { windowsHide: true, timeout: 600_000 }, (e) =>
        e ? bad(e) : ok(),
      ),
    );
    rmSync(zip, { force: true });
    if (!existsSync(bin)) throw new Error("runner missing after unpacking");
    log("local ai: runner installed");
  }

  function serve() {
    child = spawn(bin, ["serve"], {
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...process.env,
        OLLAMA_HOST: `127.0.0.1:${PORT}`,
        OLLAMA_MODELS: path.join(dir, "models"),
        OLLAMA_KEEP_ALIVE: "30m",
        OLLAMA_NUM_PARALLEL: "1",
      },
    });
    child.on("exit", () => {
      child = null;
    });
  }

  async function check() {
    if (busy || stopped) return;
    busy = true;
    try {
      if (process.platform !== "win32") return set({ ok: false, note: "Windows only" });
      const forge = await forgeReady();
      const BASE = forge ? FORGE_BASE : OWN_BASE;
      const source = forge ? ("forge" as const) : ("own" as const);
      if (forge && child) {
        // Sharing the Forge's AI: free the memory our own runner was using.
        child.kill();
        child = null;
        log("local ai: sharing the Forge's AI");
      }
      if (!forge && !(await up())) {
        if (!existsSync(bin)) {
          set({ ok: false, note: "installing" });
          await install();
        }
        if (!child) serve();
        for (let i = 0; i < 20 && !(await up()); i++)
          await new Promise((r) => setTimeout(r, 1_500));
        if (!(await up())) {
          setLocalAi(null);
          return set({ ok: false, note: "runner didn't start" });
        }
      }
      const tags = (await (await fetch(`${BASE}/api/tags`)).json()) as {
        models?: { name?: string }[];
      };
      if (!hasModel(tags)) {
        set({ ok: false, note: "fetching the model" });
        log(`local ai: fetching ${LOCAL_MODEL}`);
        const r = await fetch(`${BASE}/api/pull`, {
          method: "POST",
          body: JSON.stringify({ model: LOCAL_MODEL, stream: false }),
          signal: AbortSignal.timeout(60 * 60_000),
        });
        if (!r.ok) throw new Error(`model fetch ${r.status}`);
      }
      const t0 = Date.now();
      const r = await fetch(`${BASE}/v1/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: LOCAL_MODEL,
          max_tokens: 40,
          messages: [{ role: "user", content: 'Reply with JSON only: {"ok":true}' }],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      // The first answer also loads the model into memory, so time a second one.
      if (r.ok) await r.text();
      const t1 = Date.now();
      const r2 = await fetch(`${BASE}/v1/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: LOCAL_MODEL,
          max_tokens: 60,
          messages: [
            { role: "user", content: 'Reply with JSON only: {"bias":"buy","why":"test"}' },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      const ms = Date.now() - t1;
      if (!r.ok || !r2.ok) {
        setLocalAi(null);
        return set({ ok: false, note: `test answer failed (${r2.status})`, model: LOCAL_MODEL, source });
      }
      await r2.text();
      if (ms > FAST_ENOUGH_MS) {
        setLocalAi(null);
        return set({ ok: false, note: "too slow right now", model: LOCAL_MODEL, ms, source });
      }
      setLocalAi({ url: `${BASE}/v1/chat/completions`, model: LOCAL_MODEL, timeoutMs: TIMEOUT_MS });
      if (!state.ok || state.source !== source)
        log(`local ai: ready on ${source === "forge" ? "the Forge's AI" : "its own runner"} (${ms} ms, warm-up ${t1 - t0} ms)`);
      set({ ok: true, note: "ready", model: LOCAL_MODEL, ms, source });
    } catch (e) {
      setLocalAi(null);
      set({ ok: false, note: (e as Error).message.slice(0, 120) });
      log(`local ai: ${(e as Error).message}`);
    } finally {
      busy = false;
    }
  }

  void check();
  const timer = setInterval(() => void check(), 60 * 60_000);
  timer.unref();
  return {
    state: () => state,
    stop: () => {
      stopped = true;
      clearInterval(timer);
      setLocalAi(null);
      child?.kill();
    },
  };
}
