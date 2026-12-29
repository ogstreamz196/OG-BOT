import { createHmac } from "crypto";
import {
  attemptId,
  filmPath,
  FORGET,
  jobPath,
  markPath,
  offerPath,
  OFFERS,
  overdue,
  QUEUE,
  readMark,
  VIDEO_BUCKET,
  VIDEO_COST,
  videoRefusal,
  waiting,
  type Attempt,
  type VideoJob,
  type VideoLook,
} from "./insult-video";

export const TOO_LONG = "It took too long to make.";
const PRO_ROLES = ["vip", "admin", "boss", "dev"];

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

/** The ledger takes each reference of this type once (coin_tx_lyric_video_unique); "refund" has no such rule. */
const REFUND_TYPE = "lyric_video_unlock";

type Paid = "paid" | "refunded" | "unpaid";
/**
 * The ledger decides, not the job: a refund that happens at the same moment as a delivery always wins. Only the exact
 * price counts, so a smaller payment under the same reference is no payment and is never "given back" in full.
 */
export async function payment(admin: any, user: string, ref: string): Promise<Paid> {
  const { data, error } = await admin
    .from("coin_transactions")
    .select("reference, amount, type")
    .eq("user_id", user)
    .in("reference", [ref, `video_refund:${ref}`]);
  if (error) throw new Error("The payment couldn't be checked. Try again.");
  const rows = (data ?? []) as { reference: string; amount: number; type: string }[];
  if (rows.some((r) => r.reference === `video_refund:${ref}`)) return "refunded";
  const ours = (r: (typeof rows)[number]) =>
    r.reference === ref && r.type === "generation" && Number(r.amount) === -VIDEO_COST;
  return rows.some(ours) ? "paid" : "unpaid";
}

/** Ends a job that won't be made and gives the O.G CA$H back, once. */
export async function endJob(
  admin: any,
  j: VideoJob,
  state: "failed" | "cancelled",
  note: string,
): Promise<VideoJob> {
  if ((await payment(admin, j.user, j.ref)) === "paid") {
    const { error } = await admin.rpc("credit_coin_transaction", {
      _user_id: j.user,
      _amount: VIDEO_COST,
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
};

export async function viewJob(admin: any, user: string, song: string): Promise<VideoView> {
  let j = await readJob(admin, user, song);
  if (j && overdue(j)) j = await endJob(admin, j, "failed", TOO_LONG);
  if (!j) return { state: "none", pct: 0, note: "", url: null };
  if ((waiting(j.state) || j.state === "done") && (await payment(admin, user, j.ref)) !== "paid")
    return { state: "cancelled", pct: 0, note: "", url: null };
  const url =
    j.state === "done"
      ? ((await store(admin).createSignedUrl(filmPath(j), 3600)).data?.signedUrl ?? null)
      : null;
  return { state: j.state, pct: j.pct, note: j.note, url, share: j.share };
}

export async function orderVideo(
  admin: any,
  user: string,
  songId: string,
  look: VideoLook,
  now = Date.now(),
): Promise<VideoJob> {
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
  const mine = ((roles.data ?? []) as { role: string }[]).map((r) => r.role);
  if (!mine.some((r) => PRO_ROLES.includes(r)))
    throw new Error("Insult videos are for PRO members.");
  const s = song.data;
  if (!s) throw new Error("Track not found.");
  if (s.status !== "completed" || !(s.audio_path || s.drive_audio_id))
    throw new Error("Wait for the track to finish first.");
  if (!s.unlocked && !mine.some((r) => r !== "vip" && PRO_ROLES.includes(r)))
    throw new Error("Unlock the full track first.");
  const no = videoRefusal(s);
  if (no) throw new Error(no);

  const had = await readJob(admin, user, songId);
  if (
    had &&
    (waiting(had.state) || had.state === "done") &&
    (await payment(admin, user, had.ref)) === "paid"
  )
    return had;
  const n = (had?.n ?? 0) + 1;
  const ref = videoRef(songId, n);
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
  if ((await payment(admin, user, ref)) !== "paid")
    throw new Error("The payment didn't go through. Try again.");
  const job: VideoJob = {
    song: songId,
    user,
    n,
    ref,
    look,
    state: "queued",
    at: now,
    pct: 0,
    note: "",
    refunded: false,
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
      .flatMap((n) => [`${QUEUE}/${user}_${n}`, `${OFFERS}/${user}_${n}`]),
  ];
}

async function removeVideos(admin: any, user: string): Promise<void> {
  const { pictureFiles } = await import("./og-picture.server");
  const files = [...(await videoFiles(admin, user)), ...(await pictureFiles(admin, user))];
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

/** The member offers a finished video for our channel, or takes the offer back. Nothing is posted by itself. */
export async function offerVideo(
  admin: any,
  user: string,
  song: string,
  on: boolean,
): Promise<void> {
  const j = await readJob(admin, user, song);
  if (!j || j.state !== "done" || (await payment(admin, user, j.ref)) !== "paid")
    throw new Error("The video isn't finished yet.");
  if (j.share === "posted")
    throw new Error("It's already on the channel. Message us to take it down.");
  if (j.share === "no") throw new Error("This one can't go on the channel.");
  if (!on) {
    await store(admin).remove([offerPath(j)]);
    await put(admin, jobPath(j), { ...j, share: undefined });
    return;
  }
  const { ageBand } = await import("./age.server");
  if ((await ageBand(admin, user)) !== "adult")
    throw new Error("Videos aren't available on this account.");
  await put(admin, jobPath(j), { ...j, share: "asked" });
  await put(admin, offerPath(j), {});
}

async function bossOnly(admin: any, user: string): Promise<void> {
  const { isBossUser } = await import("./boss-role");
  if (!(await isBossUser(admin, user))) throw new Error("Only the Boss can do that.");
}

export type VideoOffer = { id: string; title: string; url: string };

/** What members offered, oldest first, for the Boss to watch before anything goes on the channel. */
export async function videoOffers(admin: any, boss: string): Promise<VideoOffer[]> {
  await bossOnly(admin, boss);
  const { data, error } = await store(admin).list(OFFERS, {
    limit: 50,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw new Error("The offers couldn't be loaded. Try again.");
  const marks = ((data ?? []) as { name: string }[]).flatMap((f) => readMark(f.name) ?? []);
  if (!marks.length) return [];
  const { data: songs } = await admin
    .from("songs")
    .select("id, title")
    .in(
      "id",
      marks.map((m) => m.song),
    );
  const out = await Promise.all(
    marks.map(async (m) => {
      const j = await readJob(admin, m.user, m.song, m.n).catch(() => null);
      if (j?.state !== "done" || j.share !== "asked") return null;
      if ((await payment(admin, m.user, j.ref).catch(() => "unpaid")) !== "paid") return null;
      const url = (await store(admin).createSignedUrl(filmPath(m), 3600)).data?.signedUrl;
      const title = (songs ?? []).find((s: { id: string }) => s.id === m.song)?.title?.trim();
      return url ? { id: attemptId(m), title: title || "Untitled", url } : null;
    }),
  );
  return out.filter((o): o is VideoOffer => !!o);
}

export async function answerOffer(
  admin: any,
  boss: string,
  id: string,
  share: "posted" | "no",
): Promise<void> {
  await bossOnly(admin, boss);
  const who = readMark(`${id}.json`);
  const j = who && (await readJob(admin, who.user, who.song, who.n));
  if (!who || !j || j.share !== "asked") throw new Error("The member took this one back.");
  await put(admin, jobPath(who), { ...j, share });
  await store(admin).remove([offerPath(who)]);
}

/** Everything waiting, oldest first. */
export async function queuedJobs(admin: any): Promise<VideoJob[]> {
  const { data, error } = await store(admin).list(QUEUE, {
    limit: 100,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw new Error("The video queue couldn't be read.");
  const marks = ((data ?? []) as { name: string }[]).flatMap((f) => readMark(f.name) ?? []);
  const jobs = await Promise.all(
    marks.map((m: Attempt) => readJob(admin, m.user, m.song, m.n).catch(() => null)),
  );
  return jobs.filter((j): j is VideoJob => !!j && waiting(j.state)).sort((a, b) => a.at - b.at);
}
