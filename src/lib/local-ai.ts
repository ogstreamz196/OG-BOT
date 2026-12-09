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
};

const KEY = "__ogLocalAi";
const BUSY = "__ogLocalAiBusy";
type G = { [KEY]?: LocalAi | null; [BUSY]?: boolean };

export function setLocalAi(ai: LocalAi | null): void {
  (globalThis as G)[KEY] = ai;
}
export function localAi(): LocalAi | null {
  return (globalThis as G)[KEY] ?? null;
}

/** The local AI for one answer, if it's there and free (one at a time: it runs on the PC's processor). */
export function leaseLocalAi(): { ai: LocalAi; release: () => void } | null {
  const ai = localAi();
  const g = globalThis as G;
  if (!ai || g[BUSY]) return null;
  g[BUSY] = true;
  let done = false;
  return {
    ai,
    release: () => {
      if (!done) g[BUSY] = false;
      done = true;
    },
  };
}

/** The desk's chart data cut down for the local model (it reads slowly on a processor). Pure. */
export const LOCAL_DATA_CHARS = 2500;
export function trimForLocal(text: string): string {
  return text.length <= LOCAL_DATA_CHARS ? text : `${text.slice(0, LOCAL_DATA_CHARS)}\n…`;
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
