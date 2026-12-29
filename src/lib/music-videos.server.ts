import { randomUUID } from "crypto";
import { ageBand } from "./age.server";
import { isBossUser } from "./boss-role";
import { VIDEO_BUCKET } from "./insult-video";
import {
  cleanTitle,
  LIST_PATH,
  MAX_VIDEOS,
  readList,
  videoPath,
  type MusicVideo,
} from "./music-videos";

const store = (admin: any) => admin.storage.from(VIDEO_BUCKET);

/** The list. Empty when none was ever saved; throws when it can't be read, so a hiccup never wipes it. */
async function load(admin: any): Promise<MusicVideo[]> {
  const { data, error } = await store(admin).list("music-videos", { search: "list.json" });
  if (error) throw new Error("The videos couldn't be loaded. Try again.");
  if (!(data ?? []).some((f: { name: string }) => f.name === "list.json")) return [];
  const file = await store(admin).download(LIST_PATH);
  if (file.error || !file.data) throw new Error("The videos couldn't be loaded. Try again.");
  return readList(JSON.parse(await file.data.text()));
}

async function save(admin: any, list: MusicVideo[]): Promise<void> {
  const body = new Blob([JSON.stringify(list)], { type: "application/json" });
  const { error } = await store(admin).upload(LIST_PATH, body, {
    upsert: true,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (error) throw new Error("The list couldn't be saved. Try again.");
}

async function bossOnly(admin: any, user: string): Promise<void> {
  if (!(await isBossUser(admin, user))) throw new Error("Only the Boss can change the videos.");
}

export type VideosView = {
  allowed: boolean;
  boss: boolean;
  videos: (MusicVideo & { url: string })[];
};

/** Links last an hour and are only handed to adults, and to the Boss who looks after the page. */
export async function viewVideos(admin: any, user: string): Promise<VideosView> {
  const [band, boss] = await Promise.all([ageBand(admin, user), isBossUser(admin, user)]);
  if (band !== "adult" && !boss) return { allowed: false, boss: false, videos: [] };
  const list = await load(admin);
  if (!list.length) return { allowed: true, boss, videos: [] };
  const { data, error } = await store(admin).createSignedUrls(
    list.map((v) => videoPath(v.id)),
    3600,
  );
  if (error) throw new Error("The videos couldn't be loaded. Try again.");
  const urls = new Map<string, string>(
    ((data ?? []) as { path: string | null; signedUrl: string }[])
      .filter((d) => d.path && d.signedUrl)
      .map((d) => [d.path as string, d.signedUrl]),
  );
  return {
    allowed: true,
    boss,
    videos: list.flatMap((v) => {
      const url = urls.get(videoPath(v.id));
      return url ? [{ ...v, url }] : [];
    }),
  };
}

/** Where the Boss's browser sends the file. It isn't listed until addVideo sees it arrived. */
export async function startUpload(admin: any, user: string) {
  await bossOnly(admin, user);
  const id = randomUUID();
  const { data, error } = await store(admin).createSignedUploadUrl(videoPath(id));
  if (error || !data) throw new Error("The upload couldn't start. Try again.");
  return { id, path: videoPath(id), token: data.token as string };
}

export async function addVideo(admin: any, user: string, id: string, title: string): Promise<void> {
  await bossOnly(admin, user);
  const name = cleanTitle(title);
  if (!name) throw new Error("Give the video a title.");
  const { data, error } = await store(admin).list("music-videos", { search: `${id}.mp4` });
  if (error || !(data ?? []).some((f: { name: string }) => f.name === `${id}.mp4`))
    throw new Error("The file didn't arrive. Try again.");
  const list = await load(admin);
  if (list.some((v) => v.id === id)) return;
  if (list.length >= MAX_VIDEOS) throw new Error("The page is full. Remove a video first.");
  await save(admin, [{ id, title: name, at: Date.now() }, ...list]);
}

/** Off the list first, so a film that can't be deleted is still never shown. */
export async function removeVideo(admin: any, user: string, id: string): Promise<void> {
  await bossOnly(admin, user);
  const list = await load(admin);
  if (!list.some((v) => v.id === id)) return;
  await save(
    admin,
    list.filter((v) => v.id !== id),
  );
  const { error } = await store(admin).remove([videoPath(id)]);
  if (error) console.warn("music video file not removed", error.message);
}
