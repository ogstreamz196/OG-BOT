// A free AI on the Boss's PC (the Boss, 2026-12-09: "U can add a local free ai to help ease of usuage on online
// usuage"). The OG SIGNAL ENGINE runs a small open model there (Ollama, tools/signal-engine/local-ai.ts) and
// registers it here once it has proven fast enough. The AI desk (signal-desk.server.ts) gives it one analyst seat
// per wave while it's free; when it's busy, slow or gone, that seat goes to the online keys as before, so a
// signal never waits on it. On the website nothing is registered and nothing changes.

export type LocalAi = {
  url: string;
  model: string;
  /** How long one answer may take before the seat goes online. */
  timeoutMs: number;
  /** "pc": the engine PC's own small model; "gpu": the Boss's graphics-card PC when it's on (gpu-seat.ts). */
  name?: "pc" | "gpu";
  /** How much chart data it reads (the graphics card reads far more, far faster). */
  chars?: number;
};

// Two seats (the Boss, 2026-12-13: "Can I use my gpu and and pc and my free online ai all in synch, when ever turned
// on they join in to help?"): the graphics-card PC first when it's on, then the engine PC's own model; each answers
// one question at a time, and anything they can't take goes to the online keys as before.
const KEY = "__ogLocalAi";
const BUSY = "__ogLocalAiBusy";
const GKEY = "__ogGpuAi";
const GBUSY = "__ogGpuAiBusy";
type G = {
  [KEY]?: LocalAi | null;
  [BUSY]?: boolean;
  [GKEY]?: LocalAi | null;
  [GBUSY]?: boolean;
};

export function setLocalAi(ai: LocalAi | null): void {
  (globalThis as G)[KEY] = ai;
}
export function localAi(): LocalAi | null {
  return (globalThis as G)[KEY] ?? null;
}
export function setGpuAi(ai: LocalAi | null): void {
  (globalThis as G)[GKEY] = ai ? { ...ai, name: "gpu" } : null;
}
export function gpuAi(): LocalAi | null {
  return (globalThis as G)[GKEY] ?? null;
}

/** A free local AI for one answer: the graphics-card PC if it's on and free, else the engine PC's model. */
export function leaseLocalAi(): { ai: LocalAi; release: () => void } | null {
  const g = globalThis as G;
  const pick = (ai: LocalAi | null | undefined, busy: typeof BUSY | typeof GBUSY) => {
    if (!ai || g[busy]) return null;
    g[busy] = true;
    let done = false;
    return {
      ai,
      release: () => {
        if (!done) g[busy] = false;
        done = true;
      },
    };
  };
  return pick(g[GKEY], GBUSY) ?? pick(g[KEY], BUSY);
}

/** The desk's chart data cut down for the local model (it reads slowly on a processor). Pure. */
export const LOCAL_DATA_CHARS = 2500;
export function trimForLocal(text: string, max = LOCAL_DATA_CHARS): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n…`;
}

/** The graphics-card PC's seat (gpu-seat.ts): a bigger model, Ollama's usual port on the home network. */
export const GPU_MODEL = "qwen2.5:14b";
export const GPU_PORT = 11434;
export const GPU_DATA_CHARS = 8000;
export const GPU_TIMEOUT_MS = 12_000;
/** A test answer must come back this fast for the seat to be used. */
export const GPU_FAST_MS = 6_000;

/** The other addresses on this PC's home network (a /24 like 192.168.50.x), to look for the GPU PC. Pure. */
export function lanNeighbours(lanIp: string | undefined): string[] {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(lanIp ?? "");
  if (!m) return [];
  const [a, b, c, me] = m.slice(1).map(Number);
  // Private ranges only: never scan anything on the internet.
  const priv = a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  if (!priv) return [];
  const out: string[] = [];
  for (let d = 1; d <= 254; d++) if (d !== me) out.push(`${a}.${b}.${c}.${d}`);
  return out;
}

/** The model: small and quick, because the desk has 22 seconds in all and the PC has no graphics card. */
export const LOCAL_MODEL = "qwen2.5:1.5b";
/** The rest of the desk needs this long after the local answer. */
export const DESK_SPARE_MS = 10_000;
/** Below this there's no point trying locally. */
export const LOCAL_MIN_MS = 4_000;

/** How long the local AI may take for this answer, or null to ask online (too little time left). Pure. */
export function localTimeLeft(
  timeoutMs: number,
  deadline: number,
  now = Date.now(),
): number | null {
  const ms = Math.min(timeoutMs, deadline - now - DESK_SPARE_MS);
  return ms >= LOCAL_MIN_MS ? ms : null;
}

/**
 * The machines on the Boss's own Tailscale network that are online now, from `tailscale status --json` (the Boss,
 * 2026-12-13: "Do it so theres remote access from anywhere dont worry about same network"). Their 100.x addresses
 * reach each other from anywhere and nobody else can reach them, so the graphics-card PC can help from any network
 * without opening it to the internet. Pure; anything unreadable gives none.
 */
export function tailnetPeers(statusJson: string): string[] {
  try {
    const j = JSON.parse(statusJson) as { Peer?: Record<string, { Online?: boolean; TailscaleIPs?: string[] }> };
    const out: string[] = [];
    for (const p of Object.values(j.Peer ?? {}))
      if (p?.Online)
        for (const ip of p.TailscaleIPs ?? []) if (/^100\.\d+\.\d+\.\d+$/.test(ip)) out.push(ip);
    return out;
  } catch {
    return [];
  }
}
