// OG B0T's own music videos (/videos): free for signed-in adults, website only (the Boss, 2026-12-27: "adults only
// for that … one or the other"). The Boss adds and removes them on the page. Everything lives in the private file
// store: music-videos/list.json and music-videos/<id>.mp4, so there is no public address for any film.
export type MusicVideo = { id: string; title: string; at: number };

export const LIST_PATH = "music-videos/list.json";
export const MAX_VIDEOS = 200;
export const MAX_VIDEO_MB = 200;
export const videoPath = (id: string) => `music-videos/${id}.mp4`;

export const cleanTitle = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 80);

/** The saved list, newest first, ignoring anything that isn't a film. */
export function readList(raw: unknown): MusicVideo[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (v): v is MusicVideo =>
        !!v &&
        /^[0-9a-f-]{36}$/.test(String((v as MusicVideo).id)) &&
        typeof (v as MusicVideo).title === "string" &&
        Number.isFinite((v as MusicVideo).at),
    )
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_VIDEOS);
}
