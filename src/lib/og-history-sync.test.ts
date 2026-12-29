import { beforeEach, expect, it, vi } from "vitest";
import { forgetChat, forgottenChats, keepChat, readHistory } from "./og-history";
import { syncChats, type ThreadStore } from "./og-history-sync";

/** Two devices with their own storage, one account. */
const devices: Record<string, Map<string, string>> = {};
let on = "phone";
vi.stubGlobal("window", {
  localStorage: {
    getItem: (k: string) => devices[on].get(k) ?? null,
    setItem: (k: string, v: string) => void devices[on].set(k, v),
  },
});
type Row = { id: string; title: string; messages: never[]; updated_at: string };
let rows: Row[] = [];
let clock = 0;
let offline = false;
const down = { data: null, error: "offline" };
const store: ThreadStore = {
  newest: async () => (offline ? down : { data: structuredClone(rows), error: null }),
  save: async (chat) => {
    if (offline) return down;
    const updated_at = new Date(Date.UTC(2026, 0, 1) + ++clock * 1000).toISOString();
    rows = [
      { ...(structuredClone(chat) as unknown as Row), updated_at },
      ...rows.filter((r) => r.id !== chat.id),
    ];
    return { data: { updated_at }, error: null };
  },
  remove: async (ids) => {
    if (offline) return down;
    rows = rows.filter((r) => !ids.includes(r.id));
    return { data: null, error: null };
  },
};
const ask = (content: string) => [{ role: "user" as const, content }];
const titles = () => readHistory("a").map((c) => c.title);
const sync = () => syncChats("a", store);
beforeEach(() => {
  devices.phone = new Map();
  devices.pc = new Map();
  on = "phone";
  rows = [];
  offline = false;
});

it("a chat follows its owner to another device, with later words both ways", async () => {
  keepChat("a", "1", ask("hello"));
  expect(await sync()).toBe(true);
  on = "pc";
  await sync();
  expect(titles()).toEqual(["hello"]);
  keepChat("a", "1", [...ask("hello"), ...ask("more")]);
  await sync();
  on = "phone";
  await sync();
  expect(readHistory("a")[0].messages).toHaveLength(2);
});
it("deleted on one device, gone from the account and the other device", async () => {
  keepChat("a", "1", ask("secret"));
  await sync();
  on = "pc";
  await sync();
  forgetChat("a", "1");
  await sync();
  expect(rows).toEqual([]);
  expect(forgottenChats("a")).toEqual([]);
  on = "phone";
  await sync();
  expect(titles()).toEqual([]);
});
it("with no internet nothing is lost, and a deletion is remembered until it can be done", async () => {
  keepChat("a", "1", ask("one"));
  await sync();
  offline = true;
  forgetChat("a", "1");
  keepChat("a", "2", ask("two"));
  expect(await sync()).toBe(false);
  expect(titles()).toEqual(["two"]);
  offline = false;
  expect(await sync()).toBe(true);
  expect(rows.map((r) => r.id)).toEqual(["2"]);
  expect(titles()).toEqual(["two"]);
});
it("words not sent yet win over the account's copy", async () => {
  keepChat("a", "1", ask("one"));
  await sync();
  on = "pc";
  await sync();
  keepChat("a", "1", [...ask("one"), ...ask("from the pc")]);
  on = "phone";
  keepChat("a", "1", [...ask("one"), ...ask("from the phone")]);
  await sync();
  on = "pc";
  await sync();
  expect(rows[0].messages).toMatchObject([{}, { content: "from the pc" }]);
});
it("a sync that throws is only a later sync", async () => {
  keepChat("a", "1", ask("one"));
  expect(
    await syncChats("a", { ...store, newest: () => Promise.reject(new Error("x")) as never }),
  ).toBe(false);
  expect(titles()).toEqual(["one"]);
});
