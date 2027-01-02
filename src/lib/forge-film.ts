// The Boss's own tracks as full-length OG B0T films (the Boss, 2027-01-02: "make a video button next to all library tracks
// which sends it to forge then youtube automatically"). Dev and Boss only for now. The order waits in a folder on the Intel
// beside the site server; OG Messenger on that PC hands it to the Pocket's film maker and writes back how far it is.
// No database, no key. Pure helpers.
export type FilmOrder = {
  song: string;
  user: string;
  title: string;
  lyrics: string;
  seconds: number;
  /** When it was sent. A status only counts for the order it names, so an old one never shows on a new try. */
  at: number;
  /** "track": the song itself is still being made. "ready": the film maker may take it. */
  state: "track" | "ready" | "failed";
  note: string;
  url: string;
  urlAt: number;
};

export type FilmStep = "making" | "made" | "booked" | "failed";
/** What OG Messenger writes beside the order. */
export type FilmStatus = {
  at: number;
  state: FilmStep;
  pct: number;
  note: string;
  youtube: string;
};

export type FilmView = {
  state: "none" | "track" | "ready" | FilmStep;
  pct: number;
  note: string;
  youtube: string;
};

export const NO_FILM: FilmView = { state: "none", pct: 0, note: "", youtube: "" };
export const LINK_S = 24 * 3600;
/** A new link well before the old one ends. */
export const LINK_AGAIN_MS = 12 * 3_600_000;
/** A song that never finished isn't waited for after this. */
export const TRACK_WAIT_MS = 24 * 3_600_000;
export const MIN_SECONDS = 40;
export const MAX_SECONDS = 600;
const STEPS: FilmStep[] = ["making", "made", "booked", "failed"];

/** What was written by OG Messenger, or null when it isn't a real status. */
export function readStatus(raw: unknown): FilmStatus | null {
  const s = raw as Partial<FilmStatus> | null;
  if (!s || typeof s !== "object" || !Number.isFinite(s.at) || !STEPS.includes(s.state as FilmStep))
    return null;
  return {
    at: Number(s.at),
    state: s.state as FilmStep,
    pct: Math.max(0, Math.min(100, Math.round(Number(s.pct) || 0))),
    note: String(s.note ?? "").slice(0, 200),
    youtube: /^[\w-]{11}$/.test(String(s.youtube ?? "")) ? String(s.youtube) : "",
  };
}

export function filmView(o: FilmOrder | null, s: FilmStatus | null): FilmView {
  if (!o) return NO_FILM;
  if (o.state === "failed") return { state: "failed", pct: 0, note: o.note, youtube: "" };
  if (s && s.at === o.at) return { state: s.state, pct: s.pct, note: s.note, youtube: s.youtube };
  return { state: o.state, pct: 0, note: "", youtube: "" };
}

/** May it be sent (again)? Only when there's none, or the last one failed: one track is one film. */
export const canSend = (v: FilmView) => v.state === "none" || v.state === "failed";
export const underWay = (v: FilmView | undefined) =>
  !!v && ["track", "ready", "making", "made"].includes(v.state);

export function filmWords(v: FilmView): string {
  switch (v.state) {
    case "track":
      return "Waiting for the track to finish, then it goes to your Forge.";
    case "ready":
      return "Sent. Waiting for your Forge to start.";
    case "making":
      return `Your Forge is making the video: ${v.pct}%.`;
    case "made":
      return "The video is made. OG Messenger is putting it on YouTube.";
    case "booked":
      return v.note || "It's on the OG B0T YouTube channel.";
    case "failed":
      return v.note || "The video wasn't made. You can send it again.";
    default:
      return "";
  }
}
