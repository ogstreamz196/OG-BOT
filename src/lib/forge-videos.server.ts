// The members' track videos (insult-video.ts), for OFFLINE FORGE to make. Same door as the owner's songs (forge-songs.server.ts):
// only the owner's own Forge sign-in gets in. No email or name is ever sent; a job is a song and its words.
import { forgeHeaders, forgeOwner, LINK_SECONDS } from "./forge-songs.server";
import { endJob, finishVideo, payment, queuedJobs, readJob, saveJob, TOO_LONG } from "./insult-video.server";
import {
  attemptId,
  filmPath,
  overdue,
  priceOf,
  readMark,
  VIDEO_BUCKET,
  VIDEO_SECONDS,
  videoRefusal,
  waiting,
} from "./insult-video";

const MIN_BYTES = 100_000;

type Ask = { action?: string; id?: string; pct?: number; note?: string };

export async function answerForgeVideos(
  request: Request,
  getAdmin: () => Promise<any>,
  get = fetch,
): Promise<Response> {
  const headers = forgeHeaders(request);
  const say = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const owner = await forgeOwner(token, get);
  if (owner === "down") return say({ error: "Couldn't check your sign-in. Try again." }, 502);
  if (!owner) return say({ error: "Sign in to the Forge with your OGSTREAMZ account." }, 401);
  try {
    const admin = await getAdmin();
    if (request.method === "GET") return say({ jobs: await forgeList(admin) });
    const ask = (await request.json().catch(() => ({}))) as Ask;
    const who = readMark(`${ask.id}.json`);
    const j = who && (await readJob(admin, who.user, who.song, who.n));
    if (!j || !waiting(j.state)) return say({ error: "That video isn't waiting any more." }, 409);
    if (overdue(j)) {
      await endJob(admin, j, "failed", TOO_LONG);
      return say({ error: "That video waited too long, so it was refunded." }, 409);
    }
    if (ask.action === "fail") {
      await endJob(admin, j, "failed", "The engine couldn't make this one.");
      return say({ ok: true });
    }
    if ((await payment(admin, j.user, j.ref, priceOf(j))) !== "paid") {
      await saveJob(admin, { ...j, state: "cancelled" });
      return say({ error: "That video isn't paid for." }, 409);
    }
    if (ask.action === "claim" || ask.action === "progress") {
      const pct = Math.max(j.pct, Math.min(99, Math.round(Number(ask.pct) || 0)));
      await saveJob(admin, { ...j, state: "making", pct });
      return say({ ok: true });
    }
    const path = filmPath(j);
    if (ask.action === "upload") {
      const { data, error } = await admin.storage
        .from(VIDEO_BUCKET)
        .createSignedUploadUrl(path, { upsert: true });
      if (error || !data) throw new Error(error?.message ?? "no upload link");
      return say({ url: data.signedUrl });
    }
    if (ask.action === "done") {
      const { data } = await admin.storage
        .from(VIDEO_BUCKET)
        .list(`insult-videos/${j.user}`, { search: j.song });
      const film = (data ?? []).find((f: { name: string }) => path.endsWith(`/${f.name}`));
      if (!film || Number(film.metadata?.size ?? 0) < MIN_BYTES)
        return say({ error: "The video isn't uploaded yet." }, 409);
      await finishVideo(admin, j);
      return say({ ok: true });
    }
    return say({ error: "Unknown request." }, 400);
  } catch (e) {
    console.error("[forge-videos]", e instanceof Error ? e.message : e);
    return say({ error: "ogbot.co.uk couldn't do that. Try again." }, 500);
  }
}

async function forgeList(admin: any) {
  const jobs = [];
  for (const j of await queuedJobs(admin)) {
    // Too old to start: the O.G CA$H goes back instead.
    if (overdue(j))
      await endJob(admin, j, "failed", TOO_LONG).catch((e) =>
        console.error("overdue video not refunded yet", (e as Error).message),
      );
    else jobs.push(j);
  }
  if (!jobs.length) return [];
  const { fullSongUrls } = await import("./song-audio.server");
  const { data, error } = await admin
    .from("songs")
    .select("id, user_id, title, lyrics, audio_path, drive_audio_id")
    .in(
      "id",
      jobs.map((j) => j.song),
    );
  if (error) throw new Error(error.message);
  const urls = await fullSongUrls(admin, data ?? [], LINK_SECONDS);
  const out = [];
  for (const j of jobs) {
    if ((await payment(admin, j.user, j.ref, priceOf(j))) !== "paid") {
      await saveJob(admin, { ...j, state: "cancelled" });
      continue;
    }
    const s = (data ?? []).find(
      (x: { id: string; user_id: string }) => x.id === j.song && x.user_id === j.user,
    );
    // A stored track is always in its member's own folder; anything else isn't theirs.
    const theirs = s && (s.drive_audio_id || s.audio_path?.startsWith(`${j.user}/`));
    const url = theirs ? urls.get(s.id) : undefined;
    // The words can change after paying, and a track can be deleted: check again, and give the O.G CA$H back.
    const no = !s || !url ? "The track is gone." : videoRefusal(s);
    if (no) {
      await endJob(admin, j, "failed", no);
      continue;
    }
    out.push({
      id: attemptId(j),
      title: s.title?.trim() || "Untitled",
      lyrics: (s.lyrics ?? "").slice(0, 6000),
      look: j.look,
      seconds: VIDEO_SECONDS,
      state: j.state,
      pct: j.pct,
      at: j.at,
      url,
    });
  }
  return out;
}
