import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canSend, filmView, NO_FILM, readStatus, type FilmOrder } from "./forge-film";

vi.mock("./song-audio.server", () => ({
  fullSongUrl: async (_: unknown, s: { id: string }) => `https://files.test/${s.id}.mp3`,
}));
const { myFilms, sendFilm, tendFilms } = await import("./forge-film.server");

const BOSS = "11111111-1111-1111-1111-111111111111";
const MEMBER = "22222222-2222-2222-2222-222222222222";
const SONG = "33333333-3333-3333-3333-333333333333";
const row = (more = {}) => ({
  id: SONG,
  user_id: BOSS,
  title: "Late Again",
  lyrics: "[Verse]\nYou're late again",
  style: "UK drill",
  is_nasheed: false,
  status: "completed",
  audio_path: `${BOSS}/a.mp3`,
  drive_audio_id: null,
  duration_seconds: 200,
  ...more,
});
let dir = "";
let songs: ReturnType<typeof row>[] = [];
const admin = {
  from: (table: string) => {
    const where: [string, unknown][] = [];
    const rows = () =>
      table === "user_roles"
        ? where.some(([, v]) => v === BOSS)
          ? [{ role: "admin" }]
          : [{ role: "user" }, { role: "vip" }]
        : songs.filter((s) =>
            where.every(([k, v]) =>
              Array.isArray(v)
                ? v.includes((s as Record<string, unknown>)[k])
                : (s as Record<string, unknown>)[k] === v,
            ),
          );
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (where.push([k, v]), q),
      in: (k: string, v: unknown) => (where.push([k, v]), q),
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (ok: (x: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: null }).then(ok),
    };
    return q;
  },
};
const order = () =>
  JSON.parse(fs.readFileSync(path.join(dir, `${SONG}.json`), "utf8")) as FilmOrder;
const forge = (s: object) =>
  fs.writeFileSync(path.join(dir, `${SONG}.status.json`), JSON.stringify(s));

beforeEach(() => {
  dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "films-")), "video-orders");
  songs = [row()];
});
afterEach(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));

describe("the Boss's tracks as films", () => {
  it("leaves a finished track ready for the Forge, once however often it's tapped", async () => {
    expect((await sendFilm(admin, BOSS, SONG, dir, 1000)).state).toBe("ready");
    expect(order()).toMatchObject({ title: "Late Again", seconds: 200, at: 1000 });
    expect(order().url).toContain(SONG);
    await sendFilm(admin, BOSS, SONG, dir, 2000);
    expect(order().at).toBe(1000);
  });

  it("is for dev and the Boss, and only for their own tracks", async () => {
    await expect(sendFilm(admin, MEMBER, SONG, dir)).rejects.toThrow("coming soon");
    songs = [row({ user_id: MEMBER })];
    await expect(sendFilm(admin, BOSS, SONG, dir)).rejects.toThrow("not found");
    await expect(sendFilm(admin, BOSS, "../../site", dir)).rejects.toThrow("not found");
    expect(fs.existsSync(dir)).toBe(false);
    expect(await myFilms(admin, MEMBER, dir)).toEqual({});
  });

  it("waits for a new track and hands it over when it's finished", async () => {
    songs = [row({ status: "draft", audio_path: null })];
    expect((await sendFilm(admin, BOSS, SONG, dir, 1000)).state).toBe("track");
    expect(await tendFilms(admin, dir, 2000)).toBe(0);
    songs = [row()];
    expect(await tendFilms(admin, dir, 3000)).toBe(1);
    expect(order()).toMatchObject({ state: "ready", at: 1000 });
  });

  it("says why when the track failed, was refused or never came", async () => {
    songs = [row({ status: "draft", audio_path: null })];
    await sendFilm(admin, BOSS, SONG, dir, 1000);
    await tendFilms(admin, dir, 1000 + 25 * 3_600_000);
    expect((await myFilms(admin, BOSS, dir))[SONG]).toMatchObject({
      state: "failed",
      note: "The track never finished.",
    });
    songs = [row({ duration_seconds: 20 })];
    await expect(sendFilm(admin, BOSS, SONG, dir)).rejects.toThrow("40 seconds");
    songs = [row({ is_nasheed: true })];
    await expect(sendFilm(admin, BOSS, SONG, dir)).rejects.toThrow("nasheed");
  });

  it("shows what the Forge says, and a new try starts clean", async () => {
    await sendFilm(admin, BOSS, SONG, dir, 1000);
    forge({ at: 1000, state: "making", pct: 40 });
    expect((await myFilms(admin, BOSS, dir))[SONG]).toMatchObject({ state: "making", pct: 40 });
    forge({ at: 1000, state: "failed", note: "No scene came out." });
    expect((await sendFilm(admin, BOSS, SONG, dir, 5000)).state).toBe("ready");
  });

  it("makes a link again before it ends, but not for a film that has started", async () => {
    await sendFilm(admin, BOSS, SONG, dir, 1000);
    expect(await tendFilms(admin, dir, 1000 + 13 * 3_600_000)).toBe(1);
    forge({ at: 1000, state: "making", pct: 1 });
    expect(await tendFilms(admin, dir, 1000 + 40 * 3_600_000)).toBe(0);
  });

  it("only believes a real status", () => {
    expect(readStatus({ at: 1, state: "hacked" })).toBeNull();
    expect(readStatus({ at: 1, state: "booked", youtube: "javascript:1" })?.youtube).toBe("");
    expect(canSend(NO_FILM)).toBe(true);
    expect(canSend(filmView({ at: 1, state: "ready" } as FilmOrder, null))).toBe(false);
  });
});
