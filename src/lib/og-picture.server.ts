// The queue behind og-picture.ts: orders and finished pictures live in the private file store, like the insult videos.
import { randomUUID } from "crypto";
import { VIDEO_BUCKET } from "./insult-video";
import {
  deliverPicture,
  MAX_A_DAY,
  MAX_TRIES,
  MAX_WAITING,
  PICTURE_QUEUE,
  pictureAllowed,
  pictureDir,
  pictureFilePath,
  pictureJobPath,
  picturePrompt,
  pictureQueuePath,
  readPictureId,
  type PictureJob,
} from "./og-picture";
import { forgeHeaders, forgeOwner } from "./forge-songs.server";

const MIN_BYTES = 5_000;
const store = (admin: any) => admin.storage.from(VIDEO_BUCKET);
const waiting = (j: PictureJob) => j.state === "queued" || j.state === "making";

async function read(admin: any, who: Pick<PictureJob, "user" | "id">): Promise<PictureJob | null> {
  const { data, error } = await store(admin).download(pictureJobPath(who));
  return error || !data ? null : (JSON.parse(await data.text()) as PictureJob);
}
async function put(admin: any, path: string, value: unknown): Promise<void> {
  const body = new Blob([JSON.stringify(value)], { type: "application/json" });
  const { error } = await store(admin).upload(path, body, {
    upsert: true,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (error) throw new Error("The picture couldn't be saved.");
}
async function save(admin: any, j: PictureJob): Promise<void> {
  await put(admin, pictureJobPath(j), j);
  if (waiting(j)) await put(admin, pictureQueuePath(j), {});
  else await store(admin).remove([pictureQueuePath(j)]);
}
/** One member's orders, newest first. */
async function mine(admin: any, user: string): Promise<PictureJob[]> {
  const { data, error } = await store(admin).list(pictureDir(user), {
    limit: 60,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw new Error("The pictures couldn't be listed.");
  const ids = ((data ?? []) as { name: string }[])
    .filter((f) => f.name.endsWith(".json"))
    .slice(0, 20)
    .map((f) => f.name.slice(0, -5));
  const jobs = await Promise.all(ids.map((id) => read(admin, { user, id })));
  return jobs.filter((j): j is PictureJob => !!j);
}

/** Puts it in the Forge's queue, unless it isn't allowed, it's there already, or they've had their share. */
export async function orderPicture(
  admin: any,
  user: string,
  idea: string,
  foul: boolean,
  now = Date.now(),
): Promise<boolean> {
  if (!pictureAllowed(idea)) return false;
  const had = await mine(admin, user);
  const same = idea.toLowerCase();
  if (had.some((j) => waiting(j) && j.idea.toLowerCase() === same)) return false;
  if (had.filter(waiting).length >= MAX_WAITING) return false;
  if (had.filter((j) => now - j.at < 86_400_000).length >= MAX_A_DAY) return false;
  await save(admin, { id: randomUUID(), user, idea, foul, state: "queued", at: now, tries: 0 });
  return true;
}

export type PictureNews = { id: string; text: string; at: number };
/** What's finished for this member, oldest first. The chat shows each one once. */
export async function finishedPictures(admin: any, user: string): Promise<PictureNews[]> {
  return (await mine(admin, user))
    .filter((j) => j.state === "done")
    .map((j) => ({ id: j.id, text: deliverPicture(j), at: j.doneAt ?? j.at }))
    .sort((a, b) => a.at - b.at);
}
export async function pictureUrl(admin: any, user: string, id: string): Promise<string | null> {
  const { data } = await store(admin).createSignedUrl(pictureFilePath({ user, id }), 3600);
  return data?.signedUrl ?? null;
}

/** Every picture file of one account, for deleting it with the account. */
export async function pictureFiles(admin: any, user: string): Promise<string[]> {
  const { data, error } = await store(admin).list(pictureDir(user), { limit: 1000 });
  if (error) throw new Error("The pictures couldn't be listed.");
  return ((data ?? []) as { name: string }[]).flatMap((f) => {
    const id = /^(.+)\.json$/.exec(f.name)?.[1];
    return [`${pictureDir(user)}/${f.name}`, ...(id ? [pictureQueuePath({ user, id })] : [])];
  });
}

async function queue(admin: any): Promise<PictureJob[]> {
  const { data, error } = await store(admin).list(PICTURE_QUEUE, {
    limit: 100,
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw new Error("The picture queue couldn't be read.");
  const who = ((data ?? []) as { name: string }[]).flatMap(
    (f) => readPictureId(f.name.replace(/\.json$/, "")) ?? [],
  );
  const jobs = await Promise.all(who.map((w) => read(admin, w)));
  return jobs.filter((j): j is PictureJob => !!j && waiting(j)).sort((a, b) => a.at - b.at);
}

/** For OFFLINE FORGE to make them: the owner's own Forge sign-in only. No name or email is ever sent. */
export async function answerForgePictures(
  request: Request,
  getAdmin: () => Promise<any>,
  get = fetch,
  now = Date.now(),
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
    if (request.method === "GET")
      return say({
        jobs: (await queue(admin)).map((j) => ({
          id: `${j.user}_${j.id}`,
          idea: j.idea,
          prompt: picturePrompt(j.idea),
          state: j.state,
          at: j.at,
        })),
      });
    const ask = (await request.json().catch(() => ({}))) as { action?: string; id?: string };
    const who = readPictureId(ask.id);
    const j = who && (await read(admin, who));
    if (!j || !waiting(j)) return say({ error: "That picture isn't waiting any more." }, 409);
    if (ask.action === "claim") {
      await save(admin, { ...j, state: "making" });
      return say({ ok: true });
    }
    if (ask.action === "fail") {
      // The member was told no anyway, so one that can't be made just goes, without a word.
      const tries = j.tries + 1;
      await save(admin, { ...j, tries, state: tries >= MAX_TRIES ? "failed" : "queued" });
      return say({ ok: true });
    }
    if (ask.action === "upload") {
      const { data, error } = await store(admin).createSignedUploadUrl(pictureFilePath(j), {
        upsert: true,
      });
      if (error || !data) throw new Error(error?.message ?? "no upload link");
      return say({ url: data.signedUrl });
    }
    if (ask.action === "done") {
      const { data } = await store(admin).list(pictureDir(j.user), { search: j.id });
      const file = (data ?? []).find((f: { name: string }) => f.name === `${j.id}.jpg`);
      if (!file || Number(file.metadata?.size ?? 0) < MIN_BYTES)
        return say({ error: "The picture isn't uploaded yet." }, 409);
      await save(admin, { ...j, state: "done", doneAt: now });
      return say({ ok: true });
    }
    return say({ error: "Unknown request." }, 400);
  } catch (e) {
    console.error("[forge-pictures]", e instanceof Error ? e.message : e);
    return say({ error: "ogbot.co.uk couldn't do that. Try again." }, 500);
  }
}
