import { beforeEach, describe, expect, test, vi } from "vitest";
import { BOSS_ACCOUNT as DEV_EMAIL } from "./owners.server";
import {
  CONSENT,
  CONSENT_VERSION,
  MUST_AGREE,
  readMark,
  VIDEO_BUCKET,
  VIDEO_COST,
  videoRefusal,
  waitWords,
  youtubeLink,
} from "./insult-video";

const U = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const note = `insult-videos/forget/${U}.json`;
const h = vi.hoisted(() => ({ band: "adult" as string | null }));
vi.mock("./age.server", () => ({ ageBand: async () => h.band }));
vi.mock("./boss-role", () => ({ isBossUser: async (_: unknown, u: string) => u === "boss" }));
vi.mock("./song-audio.server", () => ({
  fullSongUrls: async (_: unknown, rows: { id: string }[]) =>
    new Map(rows.map((r) => [r.id, `https://x/${r.id}`])),
}));
const {
  answerOffer,
  cancelVideo,
  deleteAccountAndVideos,
  endOverdue,
  finishForgetting,
  orderVideo,
  queuedJobs,
  readConsent,
  readJob,
  saveJob,
  setYoutube,
  takedownDone,
  videoDesk,
  videoRef,
  viewJob,
} = await import("./insult-video.server");
const { answerForgeVideos } = await import("./forge-videos.server");

/** Everything needed, and no to YouTube. */
const YES = {
  video: true,
  adult: true,
  words: true,
  people: true,
  youtube: false,
  version: CONSENT_VERSION,
};
const TUBE = { ...YES, youtube: true };

/** A small stand-in for the database and the private file store. */
function world(balance = 100) {
  const w = {
    balance,
    tx: [] as { user_id: string; reference: string; amount: number; type?: string }[],
    files: new Map<string, { body: string; size: number }>(),
    roles: ["user"],
    failUploads: false,
    /** Only the job itself, after the consent is saved and paid for. */
    failJobs: false,
    failList: false,
    failRemove: false,
    failDelete: false,
    userGone: false,
    madeAt: undefined as string | undefined,
    song: {
      id: S,
      user_id: U,
      title: "Your trainers",
      lyrics: "your trainers squeak, you absolute melt",
      status: "completed",
      unlocked: true,
      audio_path: `${U}/a.mp3`,
      drive_audio_id: null as string | null,
    } as Record<string, unknown> | null,
  };
  const table = (name: string) => {
    const eq: Record<string, unknown> = {};
    const run = () => {
      if (name === "user_roles") return w.roles.map((role) => ({ role }));
      if (name === "songs") return w.song && (!eq.user_id || eq.user_id === U) ? [w.song] : [];
      return w.tx.filter((t) => (eq.reference as string[]).includes(t.reference));
    };
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => ((eq[k] = v), q),
      in: (k: string, v: unknown) => ((eq[k] = v), q),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => ok({ data: run(), error: null }),
    };
    return q;
  };
  const admin = {
    from: table,
    auth: {
      admin: {
        deleteUser: async () => {
          if (w.failDelete) return { error: { message: "try later" } };
          w.userGone = true;
          return { error: null };
        },
        getUserById: async () =>
          w.userGone
            ? { data: { user: null }, error: { status: 404 } }
            : {
                // For the real age check: imports at the same moment get past vitest's stand-in.
                data: { user: { id: U, app_metadata: { og_age: { adult: true } } } },
                error: null,
              },
      },
    },
    rpc: async (fn: string, a: Record<string, any>) => {
      if (fn === "deduct_coins") {
        if (w.tx.some((t) => t.reference === a.p_reference)) return { error: null };
        if (w.balance < a.p_amount) return { error: { message: "insufficient_coins" } };
        w.balance -= a.p_amount;
        w.tx.push({
          user_id: a.p_user,
          reference: a.p_reference,
          amount: -a.p_amount,
          type: "generation",
        });
      } else {
        const twice = w.tx.some((t) => t.reference === a._reference);
        if (twice && a._type === "lyric_video_unlock")
          return { error: { message: "duplicate key value violates unique constraint" } };
        w.balance += a._amount;
        w.tx.push({ user_id: a._user_id, reference: a._reference, amount: a._amount });
      }
      return { error: null };
    },
    storage: {
      from: () => ({
        list: async (dir: string, o: { search?: string; limit?: number; offset?: number } = {}) =>
          w.failList
            ? { data: null, error: { message: "down" } }
            : {
                data: [...w.files]
                  .filter(([p]) => p.startsWith(`${dir}/`) && p.includes(o.search ?? ""))
                  .map(([p, f]) => ({
                    name: p.slice(dir.length + 1),
                    metadata: { size: f.size },
                    created_at: w.madeAt,
                  }))
                  .slice(o.offset ?? 0, (o.offset ?? 0) + (o.limit ?? 100)),
                error: null,
              },
        download: async (p: string) => ({
          data: { text: async () => w.files.get(p)!.body },
          error: null,
        }),
        upload: async (p: string, b: Blob) => {
          if (w.failUploads || (w.failJobs && !p.endsWith(".consent.json")))
            return { error: { message: "down" } };
          w.files.set(p, { body: await b.text(), size: b.size });
          return { error: null };
        },
        remove: async (ps: string[]) => {
          if (w.failRemove) return { error: { message: "down" } };
          ps.forEach((p) => w.files.delete(p));
          return { error: null };
        },
        createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://signed/${p}` } }),
        createSignedUploadUrl: async (p: string) => ({
          data: { signedUrl: `https://up/${p}` },
          error: null,
        }),
      }),
    },
  };
  return { w, admin };
}
const owner = {
  email: DEV_EMAIL,
  email_confirmed_at: "2026-01-01",
  app_metadata: { providers: ["google"] },
};
const forge = async (admin: unknown, body?: object, user: object = owner) => {
  const r = await answerForgeVideos(
    new Request("https://ogbot.co.uk/api/public/forge-videos", {
      method: body ? "POST" : "GET",
      headers: { authorization: "Bearer t", origin: "https://offline.ogbot.co.uk" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    async () => admin,
    (async (url: string) =>
      Response.json(url.endsWith("/is_dev") ? true : user)) as unknown as typeof fetch,
  );
  return { status: r.status, body: (await r.json()) as any };
};
const id = `${U}_${S}_1`;
beforeEach(() => void (h.band = "adult"));

describe("ordering", () => {
  test("a double tap pays once", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    await orderVideo(admin, U, S, YES);
    expect(VIDEO_COST).toBe(5);
    expect(w.balance).toBe(95);
    expect((await queuedJobs(admin)).map((j) => j.look)).toEqual(["ogbot"]);
  });
  test("requests at the same moment pay once and make one video", async () => {
    const { w, admin } = world();
    await Promise.all([1, 2, 3, 4].map(() => orderVideo(admin, U, S, YES)));
    expect(w.balance).toBe(95);
    expect(await queuedJobs(admin)).toHaveLength(1);
  });
  test("exactly enough is enough", async () => {
    const { w, admin } = world(VIDEO_COST);
    await orderVideo(admin, U, S, YES);
    expect(w.balance).toBe(0);
  });
  test("a page opened again half way shows the same order, and its place in the line", async () => {
    const { w, admin } = world();
    expect(await viewJob(admin, U, S)).toMatchObject({ state: "none", ahead: 0 });
    await orderVideo(admin, U, S, YES);
    for (let i = 0; i < 2; i++)
      expect(await viewJob(admin, U, S)).toMatchObject({ state: "queued", ahead: 0 });
    expect(w.balance).toBe(95);
  });
  test("if saving fails after paying, trying again doesn't charge again", async () => {
    const { w, admin } = world();
    w.failJobs = true;
    await expect(orderVideo(admin, U, S, YES)).rejects.toThrow();
    expect(w.balance).toBe(100 - VIDEO_COST);
    w.failJobs = false;
    await orderVideo(admin, U, S, YES);
    expect(w.balance).toBe(100 - VIDEO_COST);
  });
  test.each([
    ["under 18", (_: any) => void (h.band = "teen")],
    ["age not given", (_: any) => void (h.band = null)],
    ["not unlocked", (w: any) => void (w.song.unlocked = false)],
    ["not finished", (w: any) => void (w.song.status = "processing")],
    ["not theirs", (w: any) => void (w.song = null)],
    ["words we don't show", (w: any) => void (w.song.lyrics = "go kill yourself")],
  ])("%s: refused and nothing taken", async (_name, change) => {
    const { w, admin } = world();
    change(w);
    const before = w.balance;
    await expect(orderVideo(admin, U, S, YES)).rejects.toThrow();
    expect(w.balance).toBe(before);
    expect(w.files.size).toBe(0);
  });
  test("too little O.G CA$H: refused, nothing taken, nothing to make", async () => {
    const { w, admin } = world(VIDEO_COST - 1);
    await expect(orderVideo(admin, U, S, YES)).rejects.toThrow(/Not enough/);
    expect(w.balance).toBe(VIDEO_COST - 1);
    expect(await queuedJobs(admin)).toEqual([]);
    expect((await viewJob(admin, U, S)).state).toBe("none");
  });
  test("no more than 3 waiting for one member", async () => {
    const { w, admin } = world();
    for (const c of ["a", "b", "c"])
      w.files.set(`insult-videos/queue/${U}_${S.replace(/2{12}$/, c.repeat(12))}_1.json`, {
        body: "{}",
        size: 2,
      });
    await expect(orderVideo(admin, U, S, YES)).rejects.toThrow(/3 videos waiting/);
    expect(w.balance).toBe(100);
  });
});

describe("consent", () => {
  test.each(MUST_AGREE.map((k) => [k]))("without '%s' nothing is taken or saved", async (k) => {
    const { w, admin } = world();
    await expect(orderVideo(admin, U, S, { ...TUBE, [k]: false })).rejects.toThrow(/every box/);
    expect(w.balance).toBe(100);
    expect(w.files.size).toBe(0);
  });
  test("agreeing to older wording doesn't count", async () => {
    const { w, admin } = world();
    await expect(orderVideo(admin, U, S, { ...YES, version: "2026-01-01" })).rejects.toThrow(
      /wording has changed/,
    );
    expect(w.balance).toBe(100);
  });
  test("the record holds the date, the exact words, the track and both answers", async () => {
    const { admin } = world();
    await orderVideo(admin, U, S, YES, 1234567);
    expect(await readConsent(admin, { user: U, song: S, n: 1 })).toEqual({
      song: S,
      user: U,
      n: 1,
      at: 1234567,
      version: CONSENT_VERSION,
      said: [CONSENT.video, CONSENT.adult, CONSENT.words, CONSENT.people],
      youtube: false,
      log: [{ at: 1234567, youtube: false, version: CONSENT_VERSION, words: CONSENT.youtube }],
    });
  });
  test("if it can't be saved, nothing is taken", async () => {
    const { w, admin } = world();
    w.failUploads = true;
    await expect(orderVideo(admin, U, S, YES)).rejects.toThrow();
    expect(w.balance).toBe(100);
  });
});

describe("money back", () => {
  test("cancelling gives it back once, and a new order is a new payment", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    await cancelVideo(admin, U, S);
    await expect(cancelVideo(admin, U, S)).rejects.toThrow();
    expect(w.balance).toBe(100);
    expect(await queuedJobs(admin)).toEqual([]);
    await orderVideo(admin, U, S, YES);
    expect(w.balance).toBe(100 - VIDEO_COST);
  });
  test("two cancels at the same moment pay back once", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    await Promise.allSettled([1, 2, 3].map(() => cancelVideo(admin, U, S)));
    expect(w.balance).toBe(100);
  });
  test("not once it's being made", async () => {
    const { admin } = world();
    await orderVideo(admin, U, S, YES);
    await forge(admin, { action: "claim", id });
    await expect(cancelVideo(admin, U, S)).rejects.toThrow(/already/);
  });
  test("a week in the queue gives it back by itself", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES, Date.now() - 8 * 86_400_000);
    expect((await viewJob(admin, U, S)).state).toBe("failed");
    expect(w.balance).toBe(100);
    await viewJob(admin, U, S);
    expect(w.balance).toBe(100);
  });
});

describe("orders from before 29 Dec 2026 (25 O.G CA$H, no consent record)", () => {
  async function old(share?: "asked") {
    const x = world(75);
    const ref = videoRef(S, 1);
    x.w.tx.push({ user_id: U, reference: ref, amount: -25, type: "generation" });
    await saveJob(x.admin, {
      song: S,
      user: U,
      n: 1,
      ref,
      look: "clay",
      state: "queued",
      at: Date.now(),
      pct: 0,
      note: "",
      refunded: false,
      share,
    });
    return x;
  }
  test("still reach the Forge with their own look, and get all 25 back if they fail", async () => {
    const { w, admin } = await old();
    expect((await forge(admin)).body.jobs).toMatchObject([{ id, look: "clay" }]);
    await forge(admin, { action: "fail", id });
    await forge(admin, { action: "fail", id });
    expect(w.balance).toBe(100);
  });
  test("one already offered stays on the Boss's list, without a record", async () => {
    const { w, admin } = await old("asked");
    w.files.set(`insult-videos/${U}/${S}_1.mp4`, { body: "", size: 5_000_000 });
    await forge(admin, { action: "done", id });
    expect((await videoDesk(admin, "boss")).offers).toMatchObject([{ id, consent: null }]);
  });
});

describe("the Forge", () => {
  test("only the owner gets in", async () => {
    const { admin } = world();
    await orderVideo(admin, U, S, YES);
    expect((await forge(admin, undefined, { ...owner, email: "x@example.com" })).status).toBe(401);
  });
  test("takes a job, makes it and hands it over", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    const { body } = await forge(admin);
    expect(body.jobs).toHaveLength(1);
    expect(body.jobs[0]).toMatchObject({ id, look: "ogbot", url: `https://x/${S}` });
    expect(JSON.stringify(body)).not.toMatch(/@|consent|youtube/i);
    await forge(admin, { action: "claim", id });
    await forge(admin, { action: "progress", id, pct: 40 });
    expect(await viewJob(admin, U, S)).toMatchObject({ state: "making", pct: 40, url: null });
    expect((await forge(admin, { action: "done", id })).status).toBe(409);
    const up = await forge(admin, { action: "upload", id });
    expect(up.body.url).toBe(`https://up/insult-videos/${U}/${S}_1.mp4`);
    w.files.set(`insult-videos/${U}/${S}_1.mp4`, { body: "", size: 5_000_000 });
    expect((await forge(admin, { action: "done", id })).status).toBe(200);
    expect((await viewJob(admin, U, S)).url).toContain("https://signed/");
    expect((await forge(admin)).body.jobs).toEqual([]);
    expect(w.balance).toBe(100 - VIDEO_COST);
  });
  test("a job that fails is paid back once", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    await forge(admin, { action: "fail", id });
    expect((await forge(admin, { action: "fail", id })).status).toBe(409);
    expect(w.balance).toBe(100);
  });
  test("words changed after paying, or somebody else's file: not made, paid back", async () => {
    for (const change of [{ lyrics: "you paedo" }, { audio_path: "someone-else/a.mp3" }]) {
      const { w, admin } = world();
      await orderVideo(admin, U, S, YES);
      Object.assign(w.song!, change);
      expect((await forge(admin)).body.jobs).toEqual([]);
      expect(w.balance).toBe(100);
    }
  });
  test("a job without a payment isn't made", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    w.tx.length = 0;
    expect((await forge(admin, { action: "claim", id })).status).toBe(409);
    expect((await readJob(admin, U, S))?.state).toBe("cancelled");
  });
});

describe("the review's findings (27 Dec)", () => {
  const film = (n: number) => `insult-videos/${U}/${S}_${n}.mp4`;
  test("a smaller payment under the same reference buys nothing and is never paid back in full", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    w.tx[0]!.amount = -1;
    w.balance = 99;
    expect((await viewJob(admin, U, S)).state).toBe("cancelled");
    expect((await forge(admin)).body.jobs).toEqual([]);
    await forge(admin, { action: "fail", id });
    expect(w.balance).toBe(99);
  });
  test("a payment that never reached the ledger makes no job", async () => {
    const { w, admin } = world();
    const rpc = admin.rpc;
    admin.rpc = async (fn, a) => (fn === "deduct_coins" ? { error: null } : rpc(fn, a));
    await expect(orderVideo(admin, U, S, YES)).rejects.toThrow(/didn't go through/);
    expect(await queuedJobs(admin)).toEqual([]);
  });
  test("paid back at the same moment it was delivered: no video, no offer, and a new order works", async () => {
    const { w, admin } = world();
    const j = await orderVideo(admin, U, S, YES);
    await forge(admin, { action: "claim", id });
    w.files.set(film(1), { body: "", size: 5_000_000 });
    await forge(admin, { action: "done", id });
    w.tx.push({ user_id: U, reference: `video_refund:${j.ref}`, amount: VIDEO_COST });
    w.balance += VIDEO_COST;
    expect(await viewJob(admin, U, S)).toMatchObject({ state: "cancelled", url: null });
    await expect(setYoutube(admin, U, S, true, CONSENT_VERSION)).rejects.toThrow(/no video/);
    expect((await orderVideo(admin, U, S, YES)).n).toBe(2);
    expect(w.balance).toBe(100 - VIDEO_COST);
  });
  test("something late from an old attempt never touches the new one", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, YES);
    await cancelVideo(admin, U, S);
    await orderVideo(admin, U, S, YES);
    for (const action of ["claim", "progress", "upload", "done", "fail"])
      expect((await forge(admin, { action, id })).status).toBe(409);
    expect(await readJob(admin, U, S)).toMatchObject({ n: 2, state: "queued", look: "ogbot" });
    expect(w.balance).toBe(100 - VIDEO_COST);
    const up = await forge(admin, { action: "upload", id: `${U}_${S}_2` });
    expect(up.body.url).toBe(`https://up/${film(2)}`);
  });
  test("films are never kept in the songs' file store, whose links members can point elsewhere", () => {
    expect(VIDEO_BUCKET).not.toBe("song-files");
  });
});

test("a deleted account's videos go too", async () => {
  const { w, admin } = world();
  await orderVideo(admin, U, S, YES);
  await deleteAccountAndVideos(admin, U);
  expect([...w.files.keys()]).toEqual([note]);
  // A film the Forge was still sending lands afterwards: the timed job takes it, then its own note.
  w.files.set(`insult-videos/${U}/${S}_1.mp4`, { body: "", size: 5 });
  w.madeAt = new Date(Date.now() - 60_000).toISOString();
  expect(await finishForgetting(admin)).toBe(0);
  expect([...w.files.keys()]).toEqual([note]);
  expect(await finishForgetting(admin, Date.now() + 4 * 3_600_000)).toBe(1);
  expect(w.files.size).toBe(0);
});
test("an account that can't be deleted keeps everything", async () => {
  const { w, admin } = world();
  await orderVideo(admin, U, S, YES);
  const before = [...w.files.keys()];
  w.failDelete = true;
  await expect(deleteAccountAndVideos(admin, U)).rejects.toThrow(/try later/);
  expect([...w.files.keys()]).toEqual(before);
  w.failDelete = false;
  w.failList = true;
  await expect(deleteAccountAndVideos(admin, U)).rejects.toThrow(/Nothing was removed/);
  expect(w.userGone).toBe(false);
});
test("videos that can't be removed straight away are removed later, and never for a live account", async () => {
  const { w, admin } = world();
  await orderVideo(admin, U, S, YES);
  w.files.set(note, { body: "{}", size: 2 });
  await finishForgetting(admin, Date.now() + 9 * 3_600_000);
  expect((await readJob(admin, U, S))?.state).toBe("queued");
  w.failRemove = true;
  await deleteAccountAndVideos(admin, U);
  expect(w.files.size).toBeGreaterThan(1);
  w.failRemove = false;
  await finishForgetting(admin);
  expect([...w.files.keys()]).toEqual([note]);
});
test("more than 1,000 files all go", async () => {
  const { w, admin } = world();
  for (let i = 0; i < 2100; i++)
    w.files.set(`insult-videos/${U}/${S}_${i + 1}.mp4`, { body: "", size: 1 });
  await deleteAccountAndVideos(admin, U);
  expect([...w.files.keys()]).toEqual([note]);
});
test("an order that waited over 7 days is refunded once, whoever looks first", async () => {
  const old = Date.now() - 8 * 86_400_000;
  const a = world();
  await orderVideo(a.admin, U, S, YES, old);
  expect(await endOverdue(a.admin)).toBe(1);
  expect(await endOverdue(a.admin)).toBe(0);
  expect(a.w.balance).toBe(100);
  expect((await viewJob(a.admin, U, S)).state).toBe("failed");

  const b = world();
  await orderVideo(b.admin, U, S, YES, old);
  expect((await forge(b.admin)).body.jobs).toEqual([]);
  expect(b.w.balance).toBe(100);

  for (const action of ["claim", "progress", "upload", "done"]) {
    const c = world();
    await orderVideo(c.admin, U, S, YES, old);
    expect((await forge(c.admin, { action, id })).status).toBe(409);
    expect(c.w.balance).toBe(100);
  }
  const d = world();
  await orderVideo(d.admin, U, S, YES);
  expect(await endOverdue(d.admin)).toBe(0);
  expect((await forge(d.admin)).body.jobs).toHaveLength(1);
});
test("names and words", () => {
  expect(readMark(`${id}.json`)).toEqual({ user: U, song: S, n: 1 });
  expect(readMark("../../x.json")).toBeNull();
  expect(videoRefusal({ lyrics: "you daft melt, raise your game" })).toBeNull();
  expect(videoRefusal({ lyrics: "" })).toMatch(/no lyrics/);
});

test("an honest wait, and YouTube links", () => {
  expect(waitWords(0)).toBe("about 35 minutes");
  expect(waitWords(4)).toBe("about 3 hours");
  for (const l of [
    "https://youtu.be/abcdefghijk?si=x",
    "youtube.com/shorts/abcdefghijk",
    "https://www.youtube.com/watch?app=desktop&v=abcdefghijk",
  ])
    expect(youtubeLink(l)).toBe("https://youtu.be/abcdefghijk");
  for (const l of ["https://evil.example/watch?v=abcdefghijk", "javascript:alert(1)", ""])
    expect(youtubeLink(l)).toBeNull();
});

test("another member can't see, open, cancel or share somebody's video", async () => {
  const other = "33333333-3333-4333-8333-333333333333";
  const { w, admin } = world();
  await orderVideo(admin, U, S, YES);
  w.files.set(`insult-videos/${U}/${S}_1.mp4`, { body: "", size: 5_000_000 });
  await forge(admin, { action: "done", id });
  expect((await viewJob(admin, U, S)).url).toBeTruthy();
  expect(await viewJob(admin, other, S)).toMatchObject({ state: "none", url: null });
  await expect(cancelVideo(admin, other, S)).rejects.toThrow();
  await expect(setYoutube(admin, other, S, true, CONSENT_VERSION)).rejects.toThrow(/no video/);
  await expect(orderVideo(admin, other, S, YES)).rejects.toThrow(/not found/);
});

describe("YouTube", () => {
  const link = "https://youtu.be/abcdefghijk";
  const say = (admin: unknown, on: boolean) => setYoutube(admin, U, S, on, CONSENT_VERSION);
  async function finished(said = TUBE) {
    const x = world();
    await orderVideo(x.admin, U, S, said);
    await forge(x.admin, { action: "claim", id });
    x.w.files.set(`insult-videos/${U}/${S}_1.mp4`, { body: "", size: 5_000_000 });
    await forge(x.admin, { action: "done", id });
    return x;
  }
  const desk = (admin: unknown) => videoDesk(admin, "boss");

  test("no: the member gets the video and the Boss is never shown it", async () => {
    const { admin } = await finished(YES);
    const v = await viewJob(admin, U, S);
    expect(v).toMatchObject({ state: "done", youtube: false });
    expect(v.url).toBeTruthy();
    expect(await desk(admin)).toEqual({ offers: [], takedowns: [] });
    await expect(answerOffer(admin, "boss", id, "approved")).rejects.toThrow(/took this one back/);
  });
  test("yes: checked first, then posted, and only then does the member get the link", async () => {
    const { admin } = await finished();
    expect((await desk(admin)).offers).toMatchObject([
      { id, title: "Your trainers", approved: false, consent: { version: CONSENT_VERSION } },
    ]);
    await expect(answerOffer(admin, "boss", id, { link })).rejects.toThrow(/Approve it first/);
    await answerOffer(admin, "boss", id, "approved");
    expect(await viewJob(admin, U, S)).toMatchObject({ share: "approved", link: undefined });
    await expect(answerOffer(admin, "boss", id, { link: "hello" })).rejects.toThrow(/isn't/);
    await answerOffer(admin, "boss", id, { link });
    expect(await viewJob(admin, U, S)).toMatchObject({ share: "posted", link });
    expect((await desk(admin)).offers).toEqual([]);
  });
  test("only the Boss sees the list, answers it and clears take-downs", async () => {
    const { admin } = await finished();
    await expect(videoDesk(admin, U)).rejects.toThrow(/Boss/);
    await expect(answerOffer(admin, U, id, "approved")).rejects.toThrow(/Boss/);
    await expect(takedownDone(admin, U, id)).rejects.toThrow(/Boss/);
    await answerOffer(admin, "boss", id, "no");
    expect((await viewJob(admin, U, S)).share).toBe("no");
    expect((await desk(admin)).offers).toEqual([]);
    await expect(say(admin, true)).rejects.toThrow(/can't go/);
  });
  test("changing their mind before it's up: off the list, back on, every answer logged", async () => {
    const { admin } = await finished();
    await say(admin, false);
    expect(await desk(admin)).toEqual({ offers: [], takedowns: [] });
    await say(admin, true);
    expect((await desk(admin)).offers).toHaveLength(1);
    const c = await readConsent(admin, { user: U, song: S, n: 1 });
    expect(c?.log.map((l) => l.youtube)).toEqual([true, false, true]);
  });
  test("saying no while it's being made", async () => {
    const { w, admin } = world();
    await orderVideo(admin, U, S, TUBE);
    await forge(admin, { action: "claim", id });
    await say(admin, false);
    w.files.set(`insult-videos/${U}/${S}_1.mp4`, { body: "", size: 5_000_000 });
    await forge(admin, { action: "done", id });
    expect((await desk(admin)).offers).toEqual([]);
  });
  test.each(["approved", "posted"])(
    "taken back once %s: the Boss must take it down",
    async (at) => {
      const { admin } = await finished();
      await answerOffer(admin, "boss", id, "approved");
      if (at === "posted") await answerOffer(admin, "boss", id, { link });
      await say(admin, false);
      expect(await desk(admin)).toMatchObject({
        offers: [],
        takedowns: [
          { id, title: "Your trainers", why: "withdrawn", link: at === "posted" ? link : "" },
        ],
      });
      const v = await viewJob(admin, U, S);
      expect(v).toMatchObject({ share: "withdrawn", link: undefined });
      expect(v.url).toBeTruthy();
      await expect(say(admin, true)).rejects.toThrow(/took this one back/);
      await takedownDone(admin, "boss", id);
      expect((await desk(admin)).takedowns).toEqual([]);
    },
  );
  test("under 18 can't say yes; anyone can take it back", async () => {
    const { admin } = await finished();
    h.band = "teen";
    await say(admin, false);
    await expect(say(admin, true)).rejects.toThrow(/aren't available/);
  });
  test("a deleted account's video goes, and the Boss is told to take it off YouTube", async () => {
    const { w, admin } = await finished();
    await answerOffer(admin, "boss", id, "approved");
    await answerOffer(admin, "boss", id, { link });
    await deleteAccountAndVideos(admin, U);
    expect([...w.files.keys()].sort()).toEqual([note, `insult-videos/takedown/${id}.json`].sort());
    expect((await desk(admin)).takedowns).toMatchObject([{ why: "deleted", link }]);
  });
  test("one that was only waiting leaves nothing behind", async () => {
    const { w, admin } = await finished();
    await deleteAccountAndVideos(admin, U);
    expect([...w.files.keys()]).toEqual([note]);
  });
});
