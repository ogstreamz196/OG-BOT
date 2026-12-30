import { createHmac } from "crypto";
import {
  attemptId,
  CONSENT,
  CONSENT_VERSION,
  consentPath,
  filmPath,
  FORGET,
  jobPath,
  markPath,
  MINE_MAX,
  MUST_AGREE,
  offerPath,
  OFFERS,
  overdue,
  priceOf,
  QUEUE,
  QUEUE_MAX,
  readMark,
  TAKEDOWN,
  takedownPath,
  VIDEO_BUCKET,
  VIDEO_COST,
  videoRefusal,
  waiting,
  youtubeLink,
  type Attempt,
  type ConsentAnswers,
  type ConsentRecord,
  type Takedown,
  type VideoJob,
} from "./insult-video";

export const TOO_LONG = "It took too long to make.";
const STAFF = ["admin", "boss", "dev"];

/**
 * One payment reference per attempt. deduct_coins takes a UUID reference only once, so a double tap pays once. Made with
 * the server's key: members can call deduct_coins themselves, so nobody may be able to work out a reference first.
 */
export function videoRef(song: string, n: number): string {
  const h = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")
    .update(`insult-video:${song}:${n}`)
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const store = (admin: any) => admin.storage.from(VIDEO_BUCKET);

/** The newest attempt, or the one asked for; null when there's none. Throws when it can't be read, so a hiccup never charges twice. */
export async function readJob(
  admin: any,
  user: string,
  song: string,
  attempt?: number,
): Promise<VideoJob | null> {
  const { data, error } = await store(admin).list(`insult-videos/${user}`, { search: song });
  if (error) throw new Error("The video list couldn't be read. Try again.");
  const all = ((data ?? []) as { name: string }[])
    .flatMap((f) => readMark(`${user}_${f.name}`) ?? [])
    .filter((a) => a.song === song && (attempt === undefined || a.n === attempt));
  if (!all.length) return null;
  const n = Math.max(...all.map((a) => a.n));
  const file = await store(admin).download(jobPath({ user, song, n }));
  if (file.error || !file.data) throw new Error("The video couldn't be read. Try again.");
  return JSON.parse(await file.data.text()) as VideoJob;
}

async function put(admin: any, path: string, value: unknown): Promise<void> {
  const body = new Blob([JSON.stringify(value)], { type: "application/json" });
  const { error } = await store(admin).upload(path, body, {
    upsert: true,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (error) throw new Error("The video couldn't be saved. Try again.");
}

/** Saves the job; the queue holds a marker only while it's waiting. */
export async function saveJob(admin: any, j: VideoJob): Promise<VideoJob> {
  await put(admin, jobPath(j), j);
  if (waiting(j.state)) await put(admin, markPath(j), {});
  else await store(admin).remove([markPath(j)]);
  return j;
}

/** What the member agreed to for this attempt, or null. Throws when it can't be read, so "unknown" is never taken as yes. */
export async function readConsent(admin: any, a: Attempt): Promise<ConsentRecord | null> {
  const path = consentPath(a);
  const { data, error } = await store(admin).list(`insult-videos/${a.user}`, {
    search: `${a.song}_${a.n}.consent`,
  });
  if (error) throw new Error("Your answers couldn't be read. Try again.");
  if (!((data ?? []) as { name: string }[]).some((f) => path.endsWith(`/${f.name}`))) return null;
  const file = await store(admin).download(path);
  if (file.error || !file.data) throw new Error("Your answers couldn't be read. Try again.");
  return JSON.parse(await file.data.text()) as ConsentRecord;
}
/** Orders from before consent was kept had one tick box, saved as `share`. */
const youtubeYes = (j: VideoJob, c: ConsentRecord | null) =>
  c ? c.youtube : j.look !== "ogbot" && !!j.share && j.share !== "no";

/** The ledger takes each reference of this type once (coin_tx_lyric_video_unique); "refund" has no such rule. */
const REFUND_TYPE = "lyric_video_unlock";

type Paid = "paid" | "refunded" | "unpaid";
/**
 * The ledger decides, not the job: a refund that happens at the same moment as a delivery always wins. Only the exact
 * price counts, so a smaller payment under the same reference is no payment and is never "given back" in full.
 */
export async function payment(admin: any, user: string, ref: string, price: number): Promise<Paid> {
  const { data, error } = await admin
    .from("coin_transactions")
    .select("reference, amount, type")
    .eq("user_id", user)
    .in("reference", [ref, `video_refund:${ref}`]);
  if (error) throw new Error("The payment couldn't be checked. Try again.");
  const rows = (data ?? []) as { reference: string; amount: number; type: string }[];
  if (rows.some((r) => r.reference === `video_refund:${ref}`)) return "refunded";
  const ours = (r: (typeof rows)[number]) =>
    r.reference === ref && r.type === "generation" && Number(r.amount) === -price;
  return rows.some(ours) ? "paid" : "unpaid";
}

/** Ends a job that won't be made and gives the O.G CA$H back, once. */
export async function endJob(
  admin: any,
  j: VideoJob,
  state: "failed" | "cancelled",
  note: string,
): Promise<VideoJob> {
  if ((await payment(admin, j.user, j.ref, priceOf(j))) === "paid") {
    const { error } = await admin.rpc("credit_coin_transaction", {
      _user_id: j.user,
      _amount: priceOf(j),
      _type: REFUND_TYPE,
      _reference: `video_refund:${j.ref}`,
    });
    // Two at the same moment: the ledger takes the first, and the second one is already paid back.
    if (error && !/duplicate key|unique/i.test(error.message))
      throw new Error("The refund didn't go through. Try again.");
  }
  return saveJob(admin, { ...j, state, note, pct: 0, refunded: true });
}

export type VideoView = {
  state: VideoJob["state"] | "none";
  pct: number;
  note: string;
  url: string | null;
  share?: VideoJob["share"];
  link?: string;
  /** Their own YouTube answer, and when they gave it. */
  youtube?: boolean;
  agreedAt?: number;
  /** How many are in front of it while it waits, or would be if they ordered now. */
  ahead?: number;
};

const NONE: VideoView = { state: "none", pct: 0, note: "", url: null };

export async function viewJob(admin: any, user: string, song: string): Promise<VideoView> {
  let j = await readJob(admin, user, song);
  if (j && overdue(j)) j = await endJob(admin, j, "failed", TOO_LONG);
  // Nothing on order: how many are waiting now, for an honest wait before they pay.
  const none = async (more: Partial<VideoView> = {}): Promise<VideoView> => ({
    ...NONE,
    ahead: (await queueMarks(admin)).length,
    ...more,
  });
  if (!j) return none();
  if (
    (waiting(j.state) || j.state === "done") &&
    (await payment(admin, user, j.ref, priceOf(j))) !== "paid"
  )
    return none({ state: "cancelled" });
  if (!waiting(j.state) && j.state !== "done") return none({ state: j.state, note: j.note });
  const [consent, marks, link] = await Promise.all([
    readConsent(admin, j),
    j.state === "queued" ? queueMarks(admin) : [],
    j.state === "done" ? store(admin).createSignedUrl(filmPath(j), 3600) : null,
  ]);
  const yes = youtubeYes(j, consent);
  const place = marks.findIndex((m) => attemptId(m) === attemptId(j));
  return {
    state: j.state,
    pct: j.pct,
    note: j.note,
    url: link?.data?.signedUrl ?? null,
    // Taken back while the Boss was answering: what the member said wins.
    share: yes || j.share === "no" || j.share === "withdrawn" ? j.share : undefined,
    link: yes && j.share === "posted" ? j.link : undefined,
    youtube: yes,
    agreedAt: consent?.at,
    ahead: place < 0 ? undefined : place,
  };
}

export async function orderVideo(
  admin: any,
  user: string,
  songId: string,
  said: ConsentAnswers,
  now = Date.now(),
): Promise<VideoJob> {
  if (said.version !== CONSENT_VERSION)
    throw new Error("The wording has changed. Refresh the page and read it again.");
  if (!MUST_AGREE.every((k) => said[k] === true))
    throw new Error("Tick every box you need to agree to first. Nothing was taken.");
  const { ageBand } = await import("./age.server");
  if ((await ageBand(admin, user)) !== "adult")
    throw new Error("Videos aren't available on this account.");
  const [roles, song] = await Promise.all([
    admin.from("user_roles").select("role").eq("user_id", user),
    admin
      .from("songs")
      .select("id, title, lyrics, status, unlocked, audio_path, drive_audio_id")
      .eq("id", songId)
      .eq("user_id", user)
      .maybeSingle(),
  ]);
  const staff = ((roles.data ?? []) as { role: string }[]).some((r) => STAFF.includes(r.role));
  const s = song.data;
  if (!s) throw new Error("Track not found.");
  if (s.status !== "completed" || !(s.audio_path || s.drive_audio_id))
    throw new Error("Wait for the track to finish first.");
  if (!s.unlocked && !staff) throw new Error("Unlock the full track first.");
  const no = videoRefusal(s);
  if (no) throw new Error(no);

  const had = await readJob(admin, user, songId);
  if (
    had &&
    (waiting(had.state) || had.state === "done") &&
    (await payment(admin, user, had.ref, priceOf(had))) === "paid"
  )
    return had;
  const line = await queueMarks(admin);
  if (line.length >= QUEUE_MAX)
    throw new Error("The video queue is full right now. Try again tomorrow. Nothing was taken.");
  if (line.filter((m) => m.user === user && m.song !== songId).length >= MINE_MAX)
    throw new Error(
      `You have ${MINE_MAX} videos waiting already. Order this one after they're made.`,
    );
  const n = (had?.n ?? 0) + 1;
  const ref = videoRef(songId, n);
  // Before any O.G CA$H moves: no record, no charge.
  const youtube = said.youtube === true;
  const consent: ConsentRecord = {
    song: songId,
    user,
    n,
    at: now,
    version: CONSENT_VERSION,
    said: MUST_AGREE.map((k) => CONSENT[k]),
    youtube,
    log: [{ at: now, youtube, version: CONSENT_VERSION, words: CONSENT.youtube }],
  };
  await put(admin, consentPath(consent), consent);
  const { error } = await admin.rpc("deduct_coins", {
    p_user: user,
    p_amount: VIDEO_COST,
    p_reference: ref,
  });
  if (error)
    throw new Error(
      /insufficient/i.test(error.message)
        ? `Not enough O.G CA$H. A video costs ${VIDEO_COST}.`
        : "Couldn't take the O.G CA$H, try again.",
    );
  if ((await payment(admin, user, ref, VIDEO_COST)) !== "paid")
    throw new Error("The payment didn't go through. Try again.");
  const job: VideoJob = {
    song: songId,
    user,
    n,
    ref,
    look: "ogbot",
    state: "queued",
    at: now,
    pct: 0,
    note: "",
    refunded: false,
    price: VIDEO_COST,
  };
  // If this fails, the same attempt number is used next time, so it isn't charged again.
  return saveJob(admin, job);
}

/** Only while nobody has started on it. */
export async function cancelVideo(admin: any, user: string, song: string): Promise<VideoJob> {
  const j = await readJob(admin, user, song);
  if (!j || j.state !== "queued") throw new Error("It's already being made.");
  return endJob(admin, j, "cancelled", "");
}

const forgetPath = (user: string) => `${FORGET}/${user}.json`;
/** Longer than an upload link lives, so a film the Forge was still sending is caught as well. */
const FORGET_FOR_MS = 3 * 3_600_000;

/** Every video file of one account, however many. Throws when they can't be listed. */
async function videoFiles(admin: any, user: string): Promise<string[]> {
  const names: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await store(admin).list(`insult-videos/${user}`, {
      limit: 1000,
      offset,
    });
    if (error) throw new Error("The videos couldn't be listed.");
    names.push(...((data ?? []) as { name: string }[]).map((f) => f.name));
    if ((data ?? []).length < 1000) break;
  }
  return [
    ...names.map((n) => `insult-videos/${user}/${n}`),
    ...names
      .filter((n) => n.endsWith(".json"))
      .filter((n) => !n.endsWith(".consent.json"))
      .flatMap((n) => [`${QUEUE}/${user}_${n}`, `${OFFERS}/${user}_${n}`]),
  ];
}

/** Leaves the Boss a note for every one of their videos that's on YouTube, before the files that say so go. */
async function noteTakedowns(admin: any, user: string, files: string[]): Promise<void> {
  for (const f of files) {
    const a = readMark(`${user}_${f.split("/").pop()}`);
    if (!a || !f.startsWith(`insult-videos/${user}/`)) continue;
    const j = await readJob(admin, user, a.song, a.n);
    if (j && (j.share === "posted" || j.share === "approved"))
      await put(admin, takedownPath(a), {
        title: "A deleted account's video",
        link: j.link ?? "",
        at: Date.now(),
        why: "deleted",
      } satisfies Takedown);
  }
}

async function removeVideos(admin: any, user: string): Promise<void> {
  const { pictureFiles } = await import("./og-picture.server");
  const films = await videoFiles(admin, user);
  await noteTakedowns(admin, user, films);
  const files = [...films, ...(await pictureFiles(admin, user))];
  for (let i = 0; i < files.length; i += 500) {
    const { error } = await store(admin).remove(files.slice(i, i + 500));
    if (error) throw new Error("The videos couldn't be removed.");
  }
}

/**
 * Deletes an account, and its videos with it. The account goes first, so a deletion that fails loses nothing; a note is
 * left before that, so files that can't be removed now are removed by the timed job (finishForgetting).
 */
export async function deleteAccountAndVideos(admin: any, user: string): Promise<void> {
  const { pictureFiles } = await import("./og-picture.server");
  const files = await Promise.all([videoFiles(admin, user), pictureFiles(admin, user)])
    .then((all) => all.flat())
    .catch(() => {
      throw new Error("The account couldn't be deleted just now. Nothing was removed. Try again.");
    });
  if (files.length) await put(admin, forgetPath(user), {});
  const { error } = await admin.auth.admin.deleteUser(user);
  if (error) {
    if (files.length) await store(admin).remove([forgetPath(user)]);
    throw new Error(error.message);
  }
  if (files.length)
    await removeVideos(admin, user).catch((e) =>
      console.error("videos left for the timed job", (e as Error).message),
    );
}

/** The timed job: removes what's left of deleted accounts' videos. Never touches an account that still exists. */
export async function finishForgetting(admin: any, now = Date.now()): Promise<number> {
  const { data, error } = await store(admin).list(FORGET, { limit: 100 });
  if (error) throw new Error("The list of deleted accounts couldn't be read.");
  let done = 0;
  for (const f of (data ?? []) as { name: string; created_at?: string }[]) {
    const user = /^([0-9a-f-]{36})\.json$/.exec(f.name)?.[1];
    if (!user) continue;
    const { data: found, error: gone } = await admin.auth.admin.getUserById(user);
    if (found?.user || gone?.status !== 404) continue;
    try {
      await removeVideos(admin, user);
      if (now - Date.parse(f.created_at ?? "") > FORGET_FOR_MS) {
        const { error: kept } = await store(admin).remove([forgetPath(user)]);
        if (!kept) done++;
      }
    } catch (e) {
      console.error("videos still to remove", (e as Error).message);
    }
  }
  return done;
}

/** Ends the orders that waited too long and gives the O.G CA$H back, whether or not the member comes back to look. */
export async function endOverdue(admin: any, now = Date.now()): Promise<number> {
  let ended = 0;
  for (const j of await queuedJobs(admin)) {
    if (!overdue(j, now)) continue;
    await endJob(admin, j, "failed", TOO_LONG)
      .then(() => ended++)
      .catch((e) => console.error("overdue video not refunded yet", (e as Error).message));
  }
  return ended;
}

/** The Forge has handed the film over. It waits for the Boss only if the member said yes to YouTube. */
export async function finishVideo(admin: any, j: VideoJob): Promise<void> {
  const yes = youtubeYes(j, await readConsent(admin, j).catch(() => null));
  if (yes) await put(admin, offerPath(j), {});
  await saveJob(admin, { ...j, state: "done", pct: 100, ...(yes ? { share: "asked" } : {}) });
}

async function songTitle(admin: any, song: string): Promise<string> {
  const { data } = await admin.from("songs").select("id, title").eq("id", song).maybeSingle();
  return data?.title?.trim() || "Untitled";
}

/** The member's YouTube answer, any time after ordering. Their "no" is saved before anything else, and always wins. */
export async function setYoutube(
  admin: any,
  user: string,
  song: string,
  on: boolean,
  version: string,
): Promise<void> {
  if (on && version !== CONSENT_VERSION)
    throw new Error("The wording has changed. Refresh the page and read it again.");
  let j = await readJob(admin, user, song);
  if (
    !j ||
    !(waiting(j.state) || j.state === "done") ||
    (await payment(admin, user, j.ref, priceOf(j))) !== "paid"
  )
    throw new Error("There's no video for this track.");
  if (on) {
    if (j.share === "no") throw new Error("This one can't go on the channel.");
    if (j.share === "withdrawn")
      throw new Error(
        "You took this one back, so it's coming off the channel. Message us to change that.",
      );
    const { ageBand } = await import("./age.server");
    if ((await ageBand(admin, user)) !== "adult")
      throw new Error("Videos aren't available on this account.");
  }
  const old = await readConsent(admin, j);
  const at = Date.now();
  const now: ConsentRecord = {
    ...(old ?? { song, user, n: j.n, at: j.at, version: "before 2026-12-29", said: [], log: [] }),
    youtube: on,
    log: [
      ...(old?.log ?? []),
      { at, youtube: on, version: CONSENT_VERSION, words: CONSENT.youtube },
    ],
  };
  await put(admin, consentPath(j), now);
  // Again: the Boss or the Forge may have moved on since.
  j = (await readJob(admin, user, song, j.n)) ?? j;
  if (on) {
    if (j.state !== "done" || (j.share && j.share !== "asked")) return;
    await put(admin, offerPath(j), {});
    await put(admin, jobPath(j), { ...j, share: "asked" } satisfies VideoJob);
    return;
  }
  await withdrawn(admin, j);
}

/** Off the Boss's waiting list; onto the take-down list if it's on YouTube, or may be. */
async function withdrawn(admin: any, j: VideoJob): Promise<void> {
  if (j.share === "posted" || j.share === "approved") {
    await put(admin, takedownPath(j), {
      title: await songTitle(admin, j.song),
      link: j.link ?? "",
      at: Date.now(),
      why: "withdrawn",
    } satisfies Takedown);
    await put(admin, jobPath(j), { ...j, share: "withdrawn" } satisfies VideoJob);
  } else if (j.share === "asked") {
    await put(admin, jobPath(j), { ...j, share: undefined } satisfies VideoJob);
  }
  await store(admin).remove([offerPath(j)]);
}

async function bossOnly(admin: any, user: string): Promise<void> {
  const { isBossUser } = await import("./boss-role");
  if (!(await isBossUser(admin, user))) throw new Error("Only the Boss can do that.");
}

export type VideoOffer = {
  id: string;
  title: string;
  url: string;
  approved: boolean;
  /** Null for a tick from before consent records (29 Dec 2026). */
  consent: Pick<ConsentRecord, "at" | "version" | "said" | "log"> | null;
};
export type VideoDesk = { offers: VideoOffer[]; takedowns: (Takedown & { id: string })[] };

/** Members' videos waiting for the Boss, oldest first, each with what the member agreed to; and the ones to take down. */
export async function videoDesk(admin: any, boss: string): Promise<VideoDesk> {
  await bossOnly(admin, boss);
  const names = async (dir: string) => {
    const { data, error } = await store(admin).list(dir, {
      limit: 100,
      sortBy: { column: "created_at", order: "asc" },
    });
    if (error) throw new Error("The videos couldn't be loaded. Try again.");
    return ((data ?? []) as { name: string }[]).flatMap((f) => readMark(f.name) ?? []);
  };
  const [marks, down] = await Promise.all([names(OFFERS), names(TAKEDOWN)]);
  const { data: songs } = marks.length
    ? await admin
        .from("songs")
        .select("id, title")
        .in(
          "id",
          marks.map((m) => m.song),
        )
    : { data: [] };
  const offers = await Promise.all(
    marks.map(async (m): Promise<VideoOffer | null> => {
      try {
        const j = await readJob(admin, m.user, m.song, m.n);
        if (j?.state !== "done" || (j.share !== "asked" && j.share !== "approved")) return null;
        const c = await readConsent(admin, m);
        if (!youtubeYes(j, c)) return null;
        if ((await payment(admin, m.user, j.ref, priceOf(j))) !== "paid") return null;
        const url = (await store(admin).createSignedUrl(filmPath(m), 3600)).data?.signedUrl;
        const title = (songs ?? []).find((s: { id: string }) => s.id === m.song)?.title?.trim();
        return url
          ? {
              id: attemptId(m),
              title: title || "Untitled",
              url,
              approved: j.share === "approved",
              consent: c && { at: c.at, version: c.version, said: c.said, log: c.log },
            }
          : null;
      } catch {
        return null;
      }
    }),
  );
  const takedowns = await Promise.all(
    down.map(async (m) => {
      const f = await store(admin).download(takedownPath(m));
      if (f.error || !f.data) throw new Error("The videos couldn't be loaded. Try again.");
      return { id: attemptId(m), ...(JSON.parse(await f.data.text()) as Takedown) };
    }),
  );
  return { offers: offers.filter((o): o is VideoOffer => !!o), takedowns };
}

/** The Boss's answer: approve, turn down, or (once approved) the link of the video they put on YouTube. */
export async function answerOffer(
  admin: any,
  boss: string,
  id: string,
  answer: "approved" | "no" | { link: string },
): Promise<void> {
  await bossOnly(admin, boss);
  const who = readMark(`${id}.json`);
  const j = who && (await readJob(admin, who.user, who.song, who.n));
  if (!who || !j || !(j.share === "asked" || j.share === "approved"))
    throw new Error("The member took this one back.");
  if (!youtubeYes(j, await readConsent(admin, who)))
    throw new Error("The member took this one back.");
  let next: VideoJob = { ...j, share: "no" };
  if (answer === "approved") next = { ...j, share: "approved" };
  else if (answer !== "no") {
    const link = youtubeLink(answer.link);
    if (!link) throw new Error("That isn't a YouTube video link.");
    if (j.share !== "approved") throw new Error("Approve it first.");
    next = { ...j, share: "posted", link };
  }
  await put(admin, jobPath(who), next);
  if (next.share !== "approved") await store(admin).remove([offerPath(who)]);
  // Taken back in the same moment: their "no" wins, and it goes on the take-down list.
  if (next.share !== "no" && !youtubeYes(next, await readConsent(admin, who)))
    await withdrawn(admin, next);
}

/** The Boss has taken it off YouTube. */
export async function takedownDone(admin: any, boss: string, id: string): Promise<void> {
  await bossOnly(admin, boss);
  const who = readMark(`${id}.json`);
  if (!who) throw new Error("That video wasn't found.");
  const { error } = await store(admin).remove([takedownPath(who)]);
  if (error) throw new Error("That couldn't be saved. Try again.");
}

/** The waiting line, oldest first, from one listing. */
async function queueMarks(admin: any): Promise<Attempt[]> {
  const { data, error } = await store(admin).list(QUEUE, {
    limit: 100,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw new Error("The video queue couldn't be read.");
  return ((data ?? []) as { name: string }[]).flatMap((f) => readMark(f.name) ?? []);
}

/** Everything waiting, oldest first. */
export async function queuedJobs(admin: any): Promise<VideoJob[]> {
  const marks = await queueMarks(admin);
  const jobs = await Promise.all(
    marks.map((m) => readJob(admin, m.user, m.song, m.n).catch(() => null)),
  );
  return jobs.filter((j): j is VideoJob => !!j && waiting(j.state)).sort((a, b) => a.at - b.at);
}
