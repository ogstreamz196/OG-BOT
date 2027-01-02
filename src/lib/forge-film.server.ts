// The folder the Boss's film orders wait in (see forge-film.ts). OG Messenger on the Intel reads <song>.json and writes
// <song>.status.json; this site never writes the second one.
import fs from "node:fs";
import path from "node:path";
import {
  canSend,
  filmView,
  LINK_AGAIN_MS,
  LINK_S,
  MAX_SECONDS,
  MIN_SECONDS,
  readStatus,
  TRACK_WAIT_MS,
  type FilmOrder,
  type FilmStatus,
  type FilmView,
} from "./forge-film";
import { videoRefusal } from "./insult-video";
import { isNasheedStyle } from "./nasheed";

const ROLES = ["admin", "boss", "dev"];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const COLUMNS =
  "id, user_id, title, lyrics, style, is_nasheed, status, audio_path, drive_audio_id, duration_seconds";

/** video-orders beside site.env, only on the Intel's own copy of the site. */
export async function ordersFolder(): Promise<string | null> {
  const { envFile } = await import("./site-keys.server");
  const env = envFile();
  return env ? path.join(path.dirname(env), "video-orders") : null;
}

const read = <T>(file: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
};
const orderFile = (dir: string, song: string) => path.join(dir, `${song}.json`);

/** Written whole or not at all: OG Messenger may be reading at the same moment. */
function save(dir: string, o: FilmOrder) {
  fs.mkdirSync(dir, { recursive: true });
  const file = orderFile(dir, o.song);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(o), "utf8");
  fs.renameSync(`${file}.tmp`, file);
}

const viewOf = (dir: string, o: FilmOrder | null, song: string): FilmView =>
  filmView(o, readStatus(read<FilmStatus>(path.join(dir, `${song}.status.json`))));

export async function mayFilm(admin: any, user: string): Promise<boolean> {
  const { data, error } = await admin.from("user_roles").select("role").eq("user_id", user);
  if (error) throw new Error("Your account couldn't be checked. Try again.");
  return ((data ?? []) as { role: string }[]).some((r) => ROLES.includes(r.role));
}

/** The order once its song is finished: with a link, or the reason it can't be a film. */
async function filled(admin: any, o: FilmOrder, s: any, now: number): Promise<FilmOrder> {
  const no = (note: string): FilmOrder => ({ ...o, state: "failed", note, url: "" });
  if (!s) return no("The track is gone.");
  if (s.status === "failed") return no("The track itself didn't work, so there's no video.");
  if (s.status !== "completed" || !(s.audio_path || s.drive_audio_id))
    return now - o.at > TRACK_WAIT_MS ? no("The track never finished.") : o;
  // OG B0T acts in every film, so nothing Islamic is ever made into one.
  if (s.is_nasheed || isNasheedStyle(s.style))
    return no("A nasheed never becomes an OG B0T video.");
  const refused = videoRefusal(s);
  if (refused) return no(refused);
  const seconds = Math.round(Number(s.duration_seconds) || 0);
  if (seconds && (seconds < MIN_SECONDS || seconds > MAX_SECONDS))
    return no("A video needs a track between 40 seconds and 10 minutes.");
  const { fullSongUrl } = await import("./song-audio.server");
  const url = await fullSongUrl(admin, s, LINK_S);
  if (!url) return o;
  return {
    ...o,
    state: "ready",
    title: s.title?.trim() || "Untitled",
    lyrics: String(s.lyrics ?? "").slice(0, 8000),
    seconds,
    url,
    urlAt: now,
  };
}

export async function sendFilm(
  admin: any,
  user: string,
  song: string,
  dir: string | null,
  now = Date.now(),
): Promise<FilmView> {
  if (!UUID.test(song)) throw new Error("Track not found.");
  if (!(await mayFilm(admin, user))) throw new Error("Music videos are coming soon.");
  if (!dir) throw new Error("Videos can only be sent from ogbot.co.uk itself.");
  const { data: s, error } = await admin
    .from("songs")
    .select(COLUMNS)
    .eq("id", song)
    .eq("user_id", user)
    .maybeSingle();
  if (error) throw new Error("The track couldn't be read. Try again.");
  if (!s) throw new Error("Track not found.");
  const was = viewOf(dir, read<FilmOrder>(orderFile(dir, song)), song);
  if (!canSend(was)) return was; // a second tap, or another phone: the same film
  const o: FilmOrder = {
    song,
    user,
    title: s.title?.trim() || "Untitled",
    lyrics: "",
    seconds: 0,
    at: now,
    state: "track",
    note: "",
    url: "",
    urlAt: 0,
  };
  const ready = await filled(admin, o, s, now);
  if (ready.state === "failed") throw new Error(ready.note);
  save(dir, ready);
  return viewOf(dir, ready, song);
}

/** How every film this member sent is doing, by song. */
export async function myFilms(
  admin: any,
  user: string,
  dir: string | null,
): Promise<Record<string, FilmView>> {
  if (!dir || !(await mayFilm(admin, user))) return {};
  const out: Record<string, FilmView> = {};
  for (const o of orders(dir)) if (o.user === user) out[o.song] = viewOf(dir, o, o.song);
  return out;
}

function orders(dir: string): FilmOrder[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return []; // nothing was ever sent
  }
  return names
    .filter((n) => UUID.test(n.replace(/\.json$/, "")))
    .flatMap((n) => read<FilmOrder>(path.join(dir, n)) ?? []);
}

/** Every 5 minutes: songs that finished meanwhile are handed over, and links that would run out are made again. */
export async function tendFilms(admin: any, dir: string | null, now = Date.now()): Promise<number> {
  if (!dir) return 0;
  const due = orders(dir).filter((o) => {
    const v = viewOf(dir, o, o.song);
    return v.state === "track" || (v.state === "ready" && now - o.urlAt > LINK_AGAIN_MS);
  });
  if (!due.length) return 0;
  const { data, error } = await admin
    .from("songs")
    .select(COLUMNS)
    .in(
      "id",
      due.map((o) => o.song),
    );
  if (error) throw new Error("The tracks couldn't be read.");
  let changed = 0;
  for (const o of due) {
    const s = (data ?? []).find((x: any) => x.id === o.song && x.user_id === o.user);
    const next = await filled(admin, o, s, now);
    if (next === o) continue;
    save(dir, next);
    changed++;
  }
  return changed;
}
