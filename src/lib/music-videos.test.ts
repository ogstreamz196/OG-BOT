import { beforeEach, describe, expect, test, vi } from "vitest";
import { cleanTitle, readList } from "./music-videos";

const ID = "33333333-3333-4333-8333-333333333333";
const h = vi.hoisted(() => ({ band: "adult" as string | null, boss: false }));
vi.mock("./age.server", () => ({ ageBand: async () => h.band }));
vi.mock("./boss-role", () => ({ isBossUser: async () => h.boss }));
const { addVideo, removeVideo, startUpload, viewVideos } = await import("./music-videos.server");

function world() {
  const files = new Map<string, string>();
  const w = { files, listFails: false, signed: 0, admin: null as any };
  const bucket = {
    list: async (dir: string, o: { search: string }) =>
      w.listFails
        ? { data: null, error: { message: "down" } }
        : {
            data: [...files.keys()]
              .filter((k) => k.startsWith(`${dir}/`) && k.includes(o.search))
              .map((k) => ({ name: k.slice(dir.length + 1) })),
            error: null,
          },
    download: async (p: string) => ({ data: { text: async () => files.get(p)! }, error: null }),
    upload: async (p: string, b: Blob) => (files.set(p, await b.text()), { error: null }),
    remove: async (ps: string[]) => (ps.forEach((p) => files.delete(p)), { error: null }),
    createSignedUploadUrl: async () => ({ data: { token: "t" }, error: null }),
    createSignedUrls: async (ps: string[]) => {
      w.signed++;
      return {
        data: ps.map((path) => ({
          path,
          signedUrl: files.has(path) ? `https://x/${path}` : "",
        })),
        error: null,
      };
    },
  };
  w.admin = { storage: { from: () => bucket } };
  return w;
}

beforeEach(() => {
  h.band = "adult";
  h.boss = false;
});

describe("OG B0T's music videos", () => {
  test.each([null, "teen", "child"])("no links are made for %s", async (band) => {
    h.band = band;
    const w = world();
    w.files.set("music-videos/list.json", JSON.stringify([{ id: ID, title: "A", at: 1 }]));
    w.files.set(`music-videos/${ID}.mp4`, "film");
    expect(await viewVideos(w.admin, "u")).toEqual({ allowed: false, boss: false, videos: [] });
    expect(w.signed).toBe(0);
  });

  test("the Boss adds one, an adult sees it, the Boss removes it", async () => {
    const w = world();
    h.boss = true;
    const up = await startUpload(w.admin, "boss");
    await expect(addVideo(w.admin, "boss", up.id, "Nan")).rejects.toThrow("didn't arrive");
    w.files.set(up.path, "film");
    await addVideo(w.admin, "boss", up.id, "  Nan's   got bars ");
    await addVideo(w.admin, "boss", up.id, "again");
    h.boss = false;
    const seen = await viewVideos(w.admin, "u");
    expect(seen.videos.map((v) => v.title)).toEqual(["Nan's got bars"]);
    expect(seen.boss).toBe(false);
    h.boss = true;
    await removeVideo(w.admin, "boss", up.id);
    expect((await viewVideos(w.admin, "boss")).videos).toEqual([]);
    expect(w.files.has(up.path)).toBe(false);
  });

  test("members can't upload, add or remove", async () => {
    const w = world();
    await expect(startUpload(w.admin, "u")).rejects.toThrow("Only the Boss");
    await expect(addVideo(w.admin, "u", ID, "x")).rejects.toThrow("Only the Boss");
    await expect(removeVideo(w.admin, "u", ID)).rejects.toThrow("Only the Boss");
  });

  test("a list that can't be read is never written over", async () => {
    const w = world();
    h.boss = true;
    const old = JSON.stringify([{ id: ID, title: "A", at: 1 }]);
    w.files.set("music-videos/list.json", old);
    w.listFails = true;
    await expect(removeVideo(w.admin, "boss", ID)).rejects.toThrow();
    expect(w.files.get("music-videos/list.json")).toBe(old);
  });

  test("junk in the list is dropped, newest first", () => {
    const b = { id: ID.replace(/3/g, "4"), title: "B", at: 2 };
    expect(
      readList([{ id: "../x", title: "bad", at: 9 }, { id: ID, title: "A", at: 1 }, b, 1]),
    ).toEqual([b, { id: ID, title: "A", at: 1 }]);
    expect(readList("nope")).toEqual([]);
    expect(cleanTitle("x".repeat(99))).toHaveLength(80);
  });
});
