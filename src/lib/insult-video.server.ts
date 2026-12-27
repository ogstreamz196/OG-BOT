import { createHash } from "crypto";
import {
  filmPath,
  jobPath,
  markPath,
  overdue,
  QUEUE,
  readMark,
  VIDEO_COST,
  videoRefusal,
  waiting,
  type VideoJob,
  type VideoLook,
} from "./insult-video";

const BUCKET = "song-files";
const PRO_ROLES = ["vip", "admin", "boss", "dev"];

/** One payment reference per attempt. deduct_coins takes a UUID reference only once, so a double tap pays once. */
export function videoRef(song: string, n: number): string {
  const h = createHash("sha256").update(`insult-video:${song}:${n}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const store = (admin: any) => admin.storage.from(BUCKET);

/** The job, null when there's none. Throws when it can't be read, so a hiccup never charges twice. */
export async function readJob(admin: any, user: string, song: string): Promise<VideoJob | null> {
  const { data, error } = await store(admin).list(`insult-videos/${user}`, { search: song });
  if (error) throw new Error("The video list couldn't be read. Try again.");
  if (!(data ?? []).some((f: { name: string }) => f.name === `${song}.json`)) return null;
  const file = await store(admin).download(jobPath(user, song));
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
  await put(admin, jobPath(j.user, j.song), j);
  if (waiting(j.state)) await put(admin, markPath(j.user, j.song), {});
  else await store(admin).remove([markPath(j.user, j.song)]);
  return j;
}

/** The ledger takes each reference of this type once (coin_tx_lyric_video_unique); "refund" has no such rule. */
const REFUND_TYPE = "lyric_video_unlock";

type Paid = "paid" | "refunded" | "unpaid";
export async function payment(admin: any, user: string, ref: string): Promise<Paid> {
  const { data, error } = await admin
    .from("coin_transactions")
    .select("reference, amount")
    .eq("user_id", user)
    .in("reference", [ref, `video_refund:${ref}`]);
  if (error) throw new Error("The payment couldn't be checked. Try again.");
  const rows = (data ?? []) as { reference: string; amount: number }[];
  if (rows.some((r) => r.reference === `video_refund:${ref}`)) return "refunded";
  return rows.some((r) => r.reference === ref && Number(r.amount) < 0) ? "paid" : "unpaid";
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
};

export async function viewJob(admin: any, user: string, song: string): Promise<VideoView> {
  let j = await readJob(admin, user, song);
  if (j && overdue(j)) j = await endJob(admin, j, "failed", "It took too long to make.");
  if (!j) return { state: "none", pct: 0, note: "", url: null };
  const url =
    j.state === "done"
      ? ((await store(admin).createSignedUrl(filmPath(user, song), 3600)).data?.signedUrl ?? null)
      : null;
  return { state: j.state, pct: j.pct, note: j.note, url };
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
  if (had && (waiting(had.state) || had.state === "done")) return had;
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

/** A deleted account's videos go with it. Never stops the deletion. */
export async function forgetVideos(admin: any, user: string): Promise<void> {
  try {
    const { data } = await store(admin).list(`insult-videos/${user}`, { limit: 1000 });
    const names = ((data ?? []) as { name: string }[]).map((f) => f.name);
    if (!names.length) return;
    await store(admin).remove([
      ...names.map((n) => `insult-videos/${user}/${n}`),
      ...names.filter((n) => n.endsWith(".json")).map((n) => `${QUEUE}/${user}_${n}`),
    ]);
  } catch (e) {
    console.warn("videos not removed", (e as Error).message);
  }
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
    marks.map((m) => readJob(admin, m.user, m.song).catch(() => null)),
  );
  return jobs.filter((j): j is VideoJob => !!j && waiting(j.state)).sort((a, b) => a.at - b.at);
}
