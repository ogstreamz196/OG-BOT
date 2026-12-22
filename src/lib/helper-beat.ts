// The Boss's laptop says it's online (the Boss, 2026-12-13: "So can I give you any kind of access so you know if my
// laptop is online or not", then "Do 1"). A tiny task the helper setup adds to the laptop (POCKET_PS1) tells the
// website once a minute while it's on, from any network: one site_content row, `signals.helper`. The PC engine panel
// shows "Laptop: online" or when it was last seen, and a Claude can read it too. The first laptop to check in
// keeps its place (its random token, hashed); another token is only taken once that one has been quiet for 10
// minutes (a reinstall). Pure.
export const HELPER_KEY = "signals.helper";
export const HELPER_STALE_MS = 3 * 60_000;

export type HelperBeat = {
  at: string;
  host: string;
  /** The graphics card it sees right now (nvidia-smi), or null without the dock. */
  gpu: string | null;
  /** Whether its Ollama answers on the laptop itself. */
  ai: boolean;
  /** Whether Tailscale is up on it (for the engine PC to reach it from anywhere). */
  tailscale: boolean;
  tokenHash: string;
};

/** What a check-in may say, cleaned; null if it isn't one. Pure. */
export function cleanHelperBeat(b: unknown): Omit<HelperBeat, "at" | "tokenHash"> & { token: string } | null {
  const o = (b ?? {}) as Record<string, unknown>;
  const token = typeof o.token === "string" && /^[A-Za-z0-9]{32,80}$/.test(o.token) ? o.token : null;
  if (!token) return null;
  const txt = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[^\w .()\-]/g, "").slice(0, n) : "");
  return {
    token,
    host: txt(o.host, 40) || "laptop",
    gpu: txt(o.gpu, 60) || null,
    ai: o.ai === true,
    tailscale: o.tailscale === true,
  };
}

/** Whether the laptop is online now (checked in within 3 minutes). Pure. */
export function helperOnline(b: Pick<HelperBeat, "at"> | null | undefined, now = Date.now()): boolean {
  const t = Date.parse(b?.at ?? "");
  return Number.isFinite(t) && now - t < HELPER_STALE_MS;
}

/** Whether a check-in with this token hash may replace the stored one. Pure. */
export function helperMayWrite(stored: Pick<HelperBeat, "at" | "tokenHash"> | null, tokenHash: string, now = Date.now()): boolean {
  if (!stored?.tokenHash || stored.tokenHash === tokenHash) return true;
  const t = Date.parse(stored.at);
  return !Number.isFinite(t) || now - t > 10 * 60_000;
}

/**
 * Whether this PC is the graphics-card helper (the Boss, 2026-12-22: "Signal engine lives on Intel, but powered by
 * beast mode ai"). The engine is installed on the helper too and used to run there as well, a second engine beside the
 * real one. On the helper it stands by: it lends its AI and never runs the signals. Pure.
 */
export function isHelperPc(raw: string | null | undefined, hostname: string): boolean {
  try {
    const helper = (JSON.parse(raw ?? "null") as { host?: unknown } | null)?.host;
    const clean = (v: string) => v.replace(/[^\w .()\-]/g, "").slice(0, 40).toLowerCase();
    return typeof helper === "string" && !!helper && helper !== "laptop" && clean(helper) === clean(hostname);
  } catch {
    return false;
  }
}
