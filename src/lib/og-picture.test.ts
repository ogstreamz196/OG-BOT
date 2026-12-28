import { describe, expect, test } from "vitest";
import { BOSS_ACCOUNT as DEV_EMAIL } from "./owners.server";
import { localReplyOk } from "./foul-level";
import {
  deliverPicture,
  pictureAllowed,
  pictureAsk,
  pictureIn,
  pictureMark,
  PICTURE_LINES,
  refusePicture,
  stripPicture,
} from "./og-picture";
import {
  answerForgePictures,
  finishedPictures,
  orderPicture,
  pictureFiles,
} from "./og-picture.server";

/** The private file store, in memory. */
function shop() {
  const files = new Map<string, { body: Blob; n: number }>();
  let n = 0;
  const bucket = {
    list: async (dir: string, o: { search?: string } = {}) => ({
      data: [...files]
        .filter(([p]) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes("/"))
        .map(([p, f]) => ({ name: p.slice(dir.length + 1), metadata: { size: f.body.size } }))
        .filter((f) => !o.search || f.name.includes(o.search))
        .reverse(),
      error: null,
    }),
    download: async (p: string) => {
      const f = files.get(p);
      return f ? { data: f.body, error: null } : { data: null, error: { message: "none" } };
    },
    upload: async (p: string, body: Blob) => (files.set(p, { body, n: n++ }), { error: null }),
    remove: async (ps: string[]) => (ps.forEach((p) => files.delete(p)), { error: null }),
    createSignedUploadUrl: async (p: string) => ({
      data: { signedUrl: `https://up/${p}` },
      error: null,
    }),
    createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://get/${p}` } }),
  };
  return { files, admin: { storage: { from: () => bucket } } };
}
const U = "11111111-1111-4111-8111-111111111111";
const V = "22222222-2222-4222-8222-222222222222";
const DAY = 86_400_000;

describe("asking OG B0T for a picture", () => {
  test("knows a request, and what of", () => {
    for (const [said, of] of [
      ["Make me a picture of a dragon eating chips", "a dragon eating chips"],
      ["can you draw me a fat cat on a skateboard please?", "a fat cat on a skateboard"],
      ["yo og bot generate an image of Birmingham at night", "Birmingham at night"],
      ["i want a pic of a gold BMW mate", "a gold BMW"],
      ["Create a logo for my kebab shop", "my kebab shop"],
    ])
      expect(pictureAsk(said)).toBe(of);
  });
  test("leaves normal talk alone", () => {
    for (const t of [
      "how do I make a picture of my cat go viral?",
      "make me a song about chips",
      "what's in this image?",
      "draw a conclusion from that",
      "make me a picture",
      "don't send me pictures of spiders",
      "you're a joke mate",
      "I took a photo yesterday",
      "",
    ])
      expect(pictureAsk(t)).toBeNull();
  });
  test("some ideas never go to the engine", () => {
    for (const t of ["a naked woman", "my daughter at school", "kids playing", "Hitler dancing"])
      expect(pictureAllowed(t)).toBe(false);
    for (const t of [
      "a dragon eating chips",
      "a gold BMW",
      "Essex pier",
      "a cockerel in sunglasses",
    ])
      expect(pictureAllowed(t)).toBe(true);
  });
  test("he refuses with an insult and never lets on", () => {
    for (let i = 0; i < 20; i++)
      for (const foul of [true, false])
        expect(refusePicture(foul, () => i / 20)).not.toMatch(
          /forge|queue|soon|later|wait|making/i,
        );
    expect(PICTURE_LINES.filter((l) => !localReplyOk(l) || /roast/i.test(l))).toEqual([]);
    const clean = [0, 0.3, 0.6, 0.99].map((r) => refusePicture(false, () => r)).join(" ");
    expect(clean).not.toMatch(/fuck|twat|wank|bellend|prick|dick/i);
  });
  test("then sends it with an excuse, don't make a habit of it, and an insult", () => {
    const j = { id: V, foul: true, at: 0, doneAt: 60_000 };
    expect(deliverPicture(j)).toMatch(/habit.*, you .+\.$/i);
    expect(deliverPicture(j)).toBe(deliverPicture(j));
    const weeks = new Set(
      Array.from({ length: 30 }, (_, i) =>
        deliverPicture({ ...j, id: V.replace("2222-4", `22${i + 10}-4`), doneAt: 30 * DAY }),
      ),
    );
    expect(weeks.size).toBeGreaterThan(8);
    expect([...weeks].every((t) => !/whining|toaster|bored/.test(t))).toBe(true);
  });
  test("its mark never shows", () => {
    const t = `Here.\n\n${pictureMark(V)}`;
    expect([pictureIn(t), stripPicture(t), pictureIn("Here.")]).toEqual([V, "Here.", null]);
  });
});

describe("the queue for the Forge", () => {
  const good = {
    email: DEV_EMAIL,
    email_confirmed_at: "2026-01-01",
    app_metadata: { providers: ["google"] },
  };
  const forge = async (admin: any, body?: object, user: object = good, now?: number) => {
    const r = await answerForgePictures(
      new Request("https://ogbot.co.uk/api/public/forge-pictures", {
        headers: { authorization: "Bearer t" },
        ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      }),
      async () => admin,
      (async (url: string) =>
        Response.json(url.endsWith("/is_dev") ? true : user)) as unknown as typeof fetch,
      now,
    );
    return { status: r.status, ...((await r.json()) as any) };
  };
  test("an order waits for weeks, then it's made and delivered to that member only", async () => {
    const { admin, files } = shop();
    expect(await orderPicture(admin, U, "a dragon", true, 1000)).toBe(true);
    expect(await finishedPictures(admin, U)).toEqual([]);
    const { jobs } = await forge(admin, undefined, good, 60 * DAY);
    expect(jobs).toMatchObject([{ idea: "a dragon", state: "queued", at: 1000 }]);
    expect(jobs[0].prompt).toMatch(/a dragon.*invented adult.*fully dressed/i);
    const id = jobs[0].id;
    expect((await forge(admin, { id, action: "claim" })).ok).toBe(true);
    expect((await forge(admin, { id, action: "done" })).status).toBe(409);
    const { url } = await forge(admin, { id, action: "upload" });
    await admin.storage.from().upload(url.slice(11), new Blob([new Uint8Array(9000)]));
    expect((await forge(admin, { id, action: "done" }, good, 60 * DAY)).ok).toBe(true);
    expect((await forge(admin)).jobs).toEqual([]);
    expect(await finishedPictures(admin, U)).toMatchObject([{ id: id.split("_")[1] }]);
    expect(await finishedPictures(admin, V)).toEqual([]);
    expect(await pictureFiles(admin, U)).toEqual(expect.arrayContaining([...files.keys()]));
  });
  test("each member has a fair share, and nothing twice", async () => {
    const { admin } = shop();
    const order = (idea: string, now = 1, who = U) => orderPicture(admin, who, idea, false, now);
    expect(await order("a naked man")).toBe(false);
    expect([
      await order("one"),
      await order("ONE"),
      await order("two"),
      await order("three"),
    ]).toEqual([true, false, true, true]);
    expect(await order("four")).toBe(false);
    expect(await order("four", 9 * DAY)).toBe(false); // three are still waiting
    expect(await order("four", 1, V)).toBe(true);
  });
  test("one that keeps failing goes quietly", async () => {
    const { admin } = shop();
    await orderPicture(admin, U, "a dragon", true, 1);
    const id = (await forge(admin)).jobs[0].id;
    for (let i = 0; i < 3; i++) {
      expect((await forge(admin)).jobs).toHaveLength(1);
      await forge(admin, { id, action: "fail" });
    }
    expect((await forge(admin)).jobs).toEqual([]);
    expect(await finishedPictures(admin, U)).toEqual([]);
  });
  test("only the owner's Forge gets in", async () => {
    const { admin } = shop();
    expect((await forge(admin, undefined, { ...good, email: "a@b.c" })).status).toBe(401);
    expect((await forge(admin, { id: "../../x", action: "done" })).status).toBe(409);
  });
});
