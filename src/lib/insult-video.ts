// Track to music video: a one-minute music video of a member's own track with OG B0T in every scene, made on the Boss's own
// engine (OFFLINE FORGE). 18+ on the website, paid with O.G CA$H, and only with the member's saved consent. Private to the
// member; the YouTube channel is a separate yes. (Until 29 Dec 2026: "insult videos", PRO only, 25.) Pure helpers.
export const VIDEO_COST = 5;
/** What an order from before the price was kept on the job had cost. */
export const OLD_VIDEO_COST = 25;
export const VIDEO_SECONDS = 60;
/** Not made in this long: the O.G CA$H goes back by itself. */
export const VIDEO_WAIT_DAYS = 7;

/** Every new video stars OG B0T exactly like his logo. The other three are orders from before 29 Dec 2026. */
export type VideoLook = "ogbot" | "cartoon" | "clay" | "comic";

/**
 * What the member agrees to, word for word. The page shows these and the server saves the version and the words with the
 * order, so change CONSENT_VERSION whenever a word here changes.
 */
export const CONSENT_VERSION = "2026-12-29";
export const CONSENT = {
  video:
    "Make a music video from my track. OG B0T uses its sound, title and lyrics on our own computer to make it.",
  adult: "I'm 18 or over.",
  words: "The words are mine to share.",
  people:
    "Nobody real can be recognised from this track, unless they're an adult and have agreed to it.",
  youtube:
    "OG B0T may also put the video on its YouTube channel, where anyone could watch it. My name and account aren't shown. A person checks it first and may say no. I can take this back at any time.",
} as const;
export const MUST_AGREE = ["video", "adult", "words", "people"] as const;
export type ConsentAnswers = Record<(typeof MUST_AGREE)[number], boolean> & {
  youtube: boolean;
  version: string;
};
/** Kept beside the order in the private file store. `log` holds every change of mind about YouTube, with its date. */
export type ConsentRecord = {
  song: string;
  user: string;
  n: number;
  at: number;
  version: string;
  said: string[];
  youtube: boolean;
  log: { at: number; youtube: boolean; version: string; words: string }[];
};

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
  /** What it cost. Missing on orders from before 29 Dec 2026 (OLD_VIDEO_COST). */
  price?: number;
  /**
   * YouTube: waiting for the Boss, approved by them, on YouTube (`link`), turned down, or taken back by the member after it
   * was put up.
   */
  share?: "asked" | "approved" | "posted" | "no" | "withdrawn";
  link?: string;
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

/** Not a queue marker or a job (readMark refuses the name), and removed with the account like the rest of the folder. */
export const consentPath = (a: Attempt) =>
  `insult-videos/${a.user}/${a.song}_${a.n}.consent.json`;
export const priceOf = (j: Pick<VideoJob, "price">) => j.price ?? OLD_VIDEO_COST;

/** At this many waiting, no new orders are taken: they couldn't be made before the refund date. */
export const QUEUE_MAX = 80;
/** How many one member can have waiting at once. */
export const MINE_MAX = 3;
/** One video on the RTX 5080: 12 pictures and 12 clips. */
export const MINUTES_EACH = 35;
/** An honest wait, for `ahead` videos in front of this one. Pure. */
export function waitWords(ahead: number): string {
  const min = (ahead + 1) * MINUTES_EACH;
  return min < 90 ? `about ${min} minutes` : `about ${Math.round(min / 60)} hours`;
}

/** A YouTube address in any of its forms as one short link, or null. Pure. */
export function youtubeLink(text: string): string | null {
  const m =
    /^(?:https?:\/\/)?(?:(?:www|m)\.)?(?:youtu\.be\/|youtube\.com\/(?:shorts\/|watch\?(?:[^#\s]*&)?v=))([\w-]{11})(?:[?&#/]\S*)?$/i.exec(
      text.trim(),
    );
  return m ? `https://youtu.be/${m[1]}` : null;
}

/** One empty file per deleted account whose videos still have to go, named by the account's id. */
export const FORGET = "insult-videos/forget";

export const OFFERS = "insult-videos/offers";
/** Videos to take off YouTube: the member took their yes back, or deleted their account. Stays until the Boss says it's down. */
export const TAKEDOWN = "insult-videos/takedown";
export const takedownPath = (a: Attempt) => `${TAKEDOWN}/${attemptId(a)}.json`;
export type Takedown = { title: string; link: string; at: number; why: "withdrawn" | "deleted" };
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
