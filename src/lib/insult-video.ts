// Insult videos: a one-minute cartoon music video of a member's own diss track, made on the Boss's own engine
// (OFFLINE FORGE). 18+ on the website, PRO only, paid with O.G CA$H. Private to the member. Pure helpers.
export const VIDEO_COST = 25;
export const VIDEO_SECONDS = 60;
/** Not made in this long: the O.G CA$H goes back by itself. */
export const VIDEO_WAIT_DAYS = 7;

export const VIDEO_LOOKS = [
  { id: "cartoon", label: "Bold cartoon" },
  { id: "clay", label: "Clay puppets" },
  { id: "comic", label: "Comic book" },
] as const;
export type VideoLook = (typeof VIDEO_LOOKS)[number]["id"];

export type VideoState = "queued" | "making" | "done" | "failed" | "cancelled";
/** Kept in the private file store, which only the server can write. Never trust the song row for this. */
export type VideoJob = {
  song: string;
  user: string;
  /** Which attempt this is: each has its own payment. */
  n: number;
  ref: string;
  look: VideoLook;
  state: VideoState;
  at: number;
  pct: number;
  note: string;
  refunded: boolean;
  /** The member offered it for the community section of our YouTube channel, and what the Boss said. */
  share?: "asked" | "posted" | "no";
};

/**
 * The server-only file store. Not the songs' one: members can edit the file path on their own song row, and that store's
 * links are made from it, so a film kept there could be reached without paying.
 */
export const VIDEO_BUCKET = "og-bot-tokens";

/** Every attempt has its own files, so something late from an old attempt can't touch a newer one. */
export type Attempt = Pick<VideoJob, "user" | "song" | "n">;
export const jobPath = (a: Attempt) => `insult-videos/${a.user}/${a.song}_${a.n}.json`;
export const filmPath = (a: Attempt) => `insult-videos/${a.user}/${a.song}_${a.n}.mp4`;
export const attemptId = (a: Attempt) => `${a.user}_${a.song}_${a.n}`;
export const QUEUE = "insult-videos/queue";
/** The queue's marker names the attempt, so the queue is read with one listing. */
export const markPath = (a: Attempt) => `${QUEUE}/${attemptId(a)}.json`;

/** One empty file per deleted account whose videos still have to go, named by the account's id. */
export const FORGET = "insult-videos/forget";

export const OFFERS = "insult-videos/offers";
export const offerPath = (a: Attempt) => `${OFFERS}/${attemptId(a)}.json`;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export function readMark(name: string): Attempt | null {
  const m = new RegExp(`^(${UUID})_(${UUID})_([1-9][0-9]{0,5})\\.json$`).exec(name);
  return m ? { user: m[1], song: m[2], n: Number(m[3]) } : null;
}

export const waiting = (s: VideoState | undefined) => s === "queued" || s === "making";
export const overdue = (j: VideoJob, now = Date.now()) =>
  waiting(j.state) && now - j.at > VIDEO_WAIT_DAYS * 86_400_000;

const NEVER =
  /(nigg|\bfag|retard|tranny|\bpaki|\bchinks?\b|\bspics?\b|\bkikes?\b|\bgooks?\b|wetback|\bcoons?\b|raghead|towelhead|\bspastic|\bspaz|\bkys\b|kill (your|ya|ur)\s?sel(f|ves)|\brap(e|ed|ist|ing)\b|p(a)?edo|nonce|molest|\bunderage\b|school ?(girl|boy|kid)s?\b|\bsuicid)/i;

/** Songs that never become a video: hate, threats of that kind, or anything about children. Pure. */
export function videoRefusal(s: { title?: string | null; lyrics?: string | null }): string | null {
  if (!s.lyrics?.trim()) return "This track has no lyrics to make a video from.";
  return NEVER.test(`${s.title ?? ""}\n${s.lyrics}`)
    ? "This track can't be made into a video: it has words we don't put on screen."
    : null;
}
