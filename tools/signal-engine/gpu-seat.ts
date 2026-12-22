// From anywhere (2026-12-13): it's looked for on the Boss's own Tailscale network first, so it can help from any
// network; the home network is the fallback.
// The Boss's graphics-card PC joins the AI desk whenever it's on (the Boss, 2026-12-13: "Can I use my gpu and and pc
// and my free online ai all in synch, when ever turned on they join in to help?", then "Yes"). It runs Ollama on the
// home network (set up once with the website's POCKET installer: OLLAMA_HOST 0.0.0.0, firewall open to the local
// network only, GPU_MODEL pulled). This engine looks for it on its own home network: every 2 minutes while it's
// missing, every 30 seconds once found. When it answers a test fast enough it gets the desk's first local seat
// (setGpuAi); switched off, asleep or slow, the seat goes back to this PC's own model and the online keys, so nothing
// waits on it. Read-only to the Boss's PC: it only asks the model questions.
// The Boss, 2026-12-22 ("use the 5080 for all analysts when free"): the engine also runs on the graphics-card PC itself,
// so this PC is looked at first (it only looked at other PCs, and never found its own card). The OFFLINE FORGE writes
// which cards it knows and whether the Boss is using them (%ProgramData%\OG-BOT\gpu.json): while he renders, chats or
// games, the card gets no questions and no tests.
import {
  GPU_DATA_CHARS,
  GPU_FAST_MS,
  GPU_MODEL,
  GPU_PORT,
  GPU_TIMEOUT_MS,
  lanNeighbours,
  parseForgeCards,
  setGpuAi,
  tailnetPeers,
} from "../../src/lib/local-ai";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** The online machines on the Boss's Tailscale network, if Tailscale is on this PC (else none). */
function tailnet(): Promise<string[]> {
  const exe = ["C:\\Program Files\\Tailscale\\tailscale.exe", "/usr/bin/tailscale"].find((p) => existsSync(p));
  if (!exe) return Promise.resolve([]);
  return new Promise((done) =>
    execFile(exe, ["status", "--json"], { timeout: 8_000, windowsHide: true }, (err, out) =>
      done(err ? [] : tailnetPeers(String(out))),
    ),
  );
}

export const CARDS_FILE = path.join(
  process.env.ProgramData || path.join(process.env.SystemDrive || "C:", path.sep, "ProgramData"),
  "OG-BOT",
  "gpu.json",
);
const forgeCards = () => {
  try {
    return parseForgeCards(readFileSync(CARDS_FILE, "utf8"));
  } catch {
    return []; // no Forge on this PC
  }
};
/** A working seat is only timed again this often (each test uses the card). */
const TEST_EVERY_MS = 5 * 60_000;
/** A PC that turned out too slow (no graphics card) is left out of the search this long. */
const SLOW_MS = 10 * 60_000;
const hasGpuModel = (models: string[]) => models.some((m) => m === GPU_MODEL || m === `${GPU_MODEL}:latest`);

type State = { ok: boolean; note: string; host?: string; model?: string; ms?: number; at: string };

export function startGpuSeat(o: {
  log: (s: string) => void;
  lanIp: () => string | undefined;
  /** For tests. */
  cards?: typeof forgeCards;
  peers?: () => Promise<string[]>;
  every?: number;
}) {
  const cards = o.cards ?? forgeCards;
  const peers = o.peers ?? (async () => [...(await tailnet()), ...lanNeighbours(o.lanIp())]);
  const cardOf = (h: string | null) => cards().find((c) => c.ip === h);
  const slow = new Map<string, number>();
  let misses = 0;
  let testedAt = 0;
  let state: State = { ok: false, note: "looking for it on the home network", at: new Date().toISOString() };
  let host: string | null = null;
  let busy = false;
  let stopped = false;
  let lastScan = 0;
  const set = (p: Omit<State, "at">) => (state = { ...p, at: new Date().toISOString() });

  const ollamaAt = async (h: string, ms: number): Promise<string[] | null> => {
    try {
      const r = await fetch(`http://${h}:${GPU_PORT}/api/tags`, { signal: AbortSignal.timeout(ms) });
      if (!r.ok) return null;
      const j = (await r.json()) as { models?: { name?: string }[] };
      return Array.isArray(j.models) ? j.models.map((m) => String(m.name ?? "")) : null;
    } catch {
      return null;
    }
  };

  const scan = async (): Promise<string | null> => {
    // The cards the Forge knows, then this PC, then the Boss's own Tailscale network (works from any network), then
    // this PC's home network.
    const near = [...cards().map((c) => c.ip), "127.0.0.1"];
    const ok = (h: string) => Date.now() - (slow.get(h) ?? 0) > SLOW_MS;
    for (const h of [...new Set(near)].filter(ok)) if (hasGpuModel((await ollamaAt(h, 3_000)) ?? [])) return h;
    const all = (await peers()).filter((h) => !near.includes(h) && ok(h));
    for (let i = 0; i < all.length; i += 32) {
      const batch = all.slice(i, i + 32);
      const found = await Promise.all(
        batch.map(async (h) => ((await ollamaAt(h, h.startsWith("100.") ? 3_000 : 600)) ? h : null)),
      );
      const h = found.find(Boolean);
      if (h) return h;
    }
    return null;
  };

  async function check() {
    if (busy || stopped) return;
    busy = true;
    try {
      if (!host) {
        if (Date.now() - lastScan < 2 * 60_000) return;
        lastScan = Date.now();
        host = await scan();
        if (!host) {
          setGpuAi(null);
          return set({
            ok: false,
            note: "off, or not on Tailscale or this network yet (the desk uses this PC and the online AI)",
          });
        }
        o.log(`gpu seat: found Ollama at ${host}`);
      }
      const models = await ollamaAt(host, 3_000);
      if (!models && ++misses < 3 && state.ok) return; // one slow answer isn't "switched off"
      if (!models) {
        misses = 0;
        o.log(`gpu seat: ${host} went quiet`);
        host = null;
        setGpuAi(null);
        return set({ ok: false, note: "switched off" });
      }
      misses = 0;
      if (!hasGpuModel(models)) {
        setGpuAi(null);
        return set({ ok: false, note: `on, but ${GPU_MODEL} isn't downloaded yet`, host });
      }
      const card = cardOf(host);
      if (card && !card.free) {
        // Not a test either: it would load the model onto a card he's using.
        testedAt = 0;
        setGpuAi(null);
        return set({ ok: false, note: `on, but ${card.why || "in use"}: the online AI answers meanwhile`, host, model: GPU_MODEL });
      }
      if (state.ok && Date.now() - testedAt < TEST_EVERY_MS) return void set(state);
      // Time a short answer (the first one after a start also loads the model onto the card, so allow for it once).
      const url = `http://${host}:${GPU_PORT}/v1/chat/completions`;
      const ask = () =>
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            model: GPU_MODEL,
            max_tokens: 40,
            messages: [{ role: "user", content: 'Reply with JSON only: {"bias":"buy","why":"test"}' }],
          }),
          signal: AbortSignal.timeout(90_000),
        });
      if (!state.ok) await (await ask()).text().catch(() => "");
      const t = Date.now();
      const r = await ask();
      await r.text().catch(() => "");
      const ms = Date.now() - t;
      if (!r.ok || ms > GPU_FAST_MS) {
        setGpuAi(null);
        if (host === "127.0.0.1" && !card) {
          slow.set(host, Date.now()); // no graphics card here: look at the other PCs
          host = null;
          lastScan = 0;
        }
        return set({ ok: false, note: r.ok ? "too slow right now" : `test answer failed (${r.status})`, host: host ?? undefined, model: GPU_MODEL, ms });
      }
      testedAt = Date.now();
      const at = host;
      const free = () => cardOf(at)?.free ?? true;
      setGpuAi({ url, model: GPU_MODEL, timeoutMs: GPU_TIMEOUT_MS, chars: GPU_DATA_CHARS, free });
      if (!state.ok) o.log(`gpu seat: ready at ${host} (${ms} ms)`);
      set({ ok: true, note: "ready", host, model: GPU_MODEL, ms });
    } catch (e) {
      setGpuAi(null);
      set({ ok: false, note: (e as Error).message.slice(0, 120), host: host ?? undefined });
    } finally {
      busy = false;
    }
  }

  void check();
  const timer = setInterval(() => void check(), o.every ?? 30_000);
  timer.unref();
  return {
    state: () => state,
    stop: () => {
      stopped = true;
      clearInterval(timer);
      setGpuAi(null);
    },
  };
}
