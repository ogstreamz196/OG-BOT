// A track turned into a music video (insult-video.ts) from the order to the refund, against this PC's own private
// database only (see README.md): its real O.G CA$H ledger, age check and file store. The Forge is played by this check.
// It removes the tracks and files it makes and puts the member's balance back.
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { ACCOUNTS, DB_URL, SCHEMA, assertLocal, localKeys, sessionFor } from "./accounts.mjs";

assertLocal(DB_URL);
const keys = localKeys();
Object.assign(process.env, {
  SUPABASE_URL: DB_URL,
  SUPABASE_SERVICE_ROLE_KEY: keys.service,
  SUPABASE_PUBLISHABLE_KEY: keys.anon,
  DB_SCHEMA: SCHEMA,
});
const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
const v = await import("@/lib/insult-video.server");
const { answerForgeVideos } = await import("@/lib/forge-videos.server");
const { BOSS_ACCOUNT } = await import("@/lib/owners.server");
const { CONSENT_VERSION, VIDEO_BUCKET, VIDEO_COST, attemptId, filmPath } =
  await import("@/lib/insult-video");

const YES = {
  video: true,
  adult: true,
  words: true,
  people: true,
  youtube: false,
  version: CONSENT_VERSION,
};
const made = [];
const attempts = [];
let user, other, boss, start;

const idOf = async (email) => {
  const { data } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (!data) throw new Error(`${email} isn't in the private database.`);
  return data.id;
};
const balance = async () =>
  (await db.from("profiles").select("coin_balance").eq("id", user).single()).data.coin_balance;
const setBalance = async (n) => {
  const { error } = await db.from("profiles").update({ coin_balance: n }).eq("id", user);
  if (error) throw error;
};
async function track() {
  const id = crypto.randomUUID();
  const { error } = await db.from("songs").insert({
    id,
    user_id: user,
    prompt: "video check",
    title: "Video check",
    lyrics: "your trainers squeak, you absolute melt",
    status: "completed",
    unlocked: true,
    audio_path: `${user}/${id}.mp3`,
  });
  if (error) throw error;
  made.push(id);
  await db.storage.from("song-files").upload(`${user}/${id}.mp3`, new Blob(["x"]));
  return id;
}
const order = async (song, said = YES) => {
  const j = await v.orderVideo(db, user, song, said);
  attempts.push(j);
  return j;
};
const forge = async (body) => {
  const r = await answerForgeVideos(
    new Request("http://localhost/api/public/forge-videos", {
      method: body ? "POST" : "GET",
      headers: { authorization: "Bearer check" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    async () => db,
    async (url) =>
      Response.json(
        url.endsWith("/is_dev")
          ? true
          : {
              email: BOSS_ACCOUNT,
              email_confirmed_at: "2026-01-01",
              app_metadata: { providers: ["google"] },
            },
      ),
  );
  return { status: r.status, ...(await r.json()) };
};
async function deliver(j) {
  const id = attemptId(j);
  expect(await forge({ action: "claim", id })).toMatchObject({ ok: true });
  expect((await forge({ action: "done", id })).status).toBe(409);
  const { url } = await forge({ action: "upload", id });
  const put = await fetch(url, {
    method: "PUT",
    headers: { "content-type": "video/mp4" },
    body: new Uint8Array(150_000),
  });
  expect(put.ok).toBe(true);
  expect(await forge({ action: "done", id })).toMatchObject({ ok: true });
}

beforeAll(async () => {
  [user, other, boss] = await Promise.all(
    [ACCOUNTS.member, ACCOUNTS.pro, ACCOUNTS.boss].map((a) => idOf(a.email)),
  );
  start = await balance();
  await setBalance(100);
}, 60_000);

afterAll(async () => {
  if (!user) return;
  const files = attempts.flatMap((j) => [
    `insult-videos/${j.user}/${j.song}_${j.n}.json`,
    `insult-videos/${j.user}/${j.song}_${j.n}.consent.json`,
    filmPath(j),
    ...["queue", "offers", "takedown"].map((d) => `insult-videos/${d}/${attemptId(j)}.json`),
  ]);
  if (files.length) await db.storage.from(VIDEO_BUCKET).remove(files);
  await db.storage.from("song-files").remove(made.map((id) => `${user}/${id}.mp3`));
  await db.from("songs").delete().in("id", made);
  await setBalance(start);
}, 60_000);

it("takes 5 once, however many orders arrive together", async () => {
  const song = await track();
  const all = await Promise.allSettled([1, 2, 3, 4, 5, 6].map(() => order(song)));
  expect(all.filter((r) => r.status === "rejected")).toEqual([]);
  expect(VIDEO_COST).toBe(5);
  expect(await balance()).toBe(95);
  expect((await forge()).jobs.filter((j) => j.id.includes(song))).toHaveLength(1);
}, 60_000);

it("fails once, twice or all together: paid back once", async () => {
  const j = await order(await track());
  const before = await balance();
  await Promise.all([1, 2, 3, 4].map(() => forge({ action: "fail", id: attemptId(j) })));
  await forge({ action: "fail", id: attemptId(j) });
  expect(await balance()).toBe(before + 5);
  expect((await v.viewJob(db, user, j.song)).state).toBe("failed");
}, 60_000);

it("takes nothing without consent, or with too little O.G CA$H", async () => {
  const song = await track();
  const before = await balance();
  await expect(order(song, { ...YES, people: false })).rejects.toThrow(/every box/);
  expect(await balance()).toBe(before);
  await setBalance(4);
  await expect(order(song)).rejects.toThrow(/Not enough/);
  expect(await balance()).toBe(4);
  expect((await v.viewJob(db, user, song)).state).toBe("none");
  await setBalance(before);
}, 60_000);

it("made, watched by its member only, posted, then taken back", async () => {
  const j = await order(await track(), { ...YES, youtube: true });
  await deliver(j);
  const seen = await v.viewJob(db, user, j.song);
  expect(seen).toMatchObject({ state: "done", share: "asked", youtube: true });
  expect((await fetch(seen.url)).ok).toBe(true);

  // Another member: not through the site, not from the file store itself.
  expect(await v.viewJob(db, other, j.song)).toMatchObject({ state: "none", url: null });
  const { access_token } = await sessionFor("pro", keys);
  const theirs = createClient(DB_URL, keys.anon, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${access_token}` } },
  });
  for (const path of [filmPath(j), `insult-videos/${user}/${j.song}_${j.n}.consent.json`]) {
    expect((await theirs.storage.from(VIDEO_BUCKET).download(path)).data).toBeNull();
    expect((await theirs.storage.from(VIDEO_BUCKET).createSignedUrl(path, 60)).data).toBeNull();
  }

  const id = attemptId(j);
  await expect(v.videoDesk(db, other)).rejects.toThrow(/Boss/);
  const mine = (await v.videoDesk(db, boss)).offers.find((o) => o.id === id);
  expect(mine.consent.log).toMatchObject([{ youtube: true, version: CONSENT_VERSION }]);
  await v.answerOffer(db, boss, id, "approved");
  await v.answerOffer(db, boss, id, { link: "https://youtu.be/abcdefghijk" });
  await v.setYoutube(db, user, j.song, false, CONSENT_VERSION);
  expect((await v.videoDesk(db, boss)).takedowns).toMatchObject([{ id, why: "withdrawn" }]);
  await v.takedownDone(db, boss, id);
  expect((await v.videoDesk(db, boss)).takedowns.filter((t) => t.id === id)).toEqual([]);
}, 60_000);
