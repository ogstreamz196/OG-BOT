import { beforeEach, describe, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => [] as { token: string; method: string; body: any }[]);
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("./telegram-fleet.server", async (load) => ({
  ...(await load<typeof import("./telegram-fleet.server")>()),
  botApi: async (token: string, method: string, body: unknown) => {
    calls.push({ token, method, body });
    if (method === "getMe")
      return { ok: true, result: { id: Number(token.split(":")[0]), username: "made_up_bot" } };
    return { ok: true, result: true };
  },
}));
import { sealToken } from "./telegram-fleet.server";
import { backupSchema, withoutSecrets } from "./bot-backup";
import { isBotAdmin, readBotAdmins, BOT_ADMINS_KEY } from "./bot-admins.server";
import { forgetCached } from "./server-cache";
import { makeBackup, removeBot, restoreBackup } from "./bot-hub.server";

const KEY = "test-key";
const TOKEN = "111111:madeUpTokenForTestsOnly_abcdef";
const PASS = "correct horse battery";
const ID = "11111111-1111-4111-8111-111111111111";

/** A tiny stand-in for the database: only the calls this code makes. */
function fakeDb(tables: Record<string, any[]>) {
  const from = (t: string) => {
    const filters: [string, unknown][] = [];
    let op: "select" | "update" | "delete" = "select";
    let patch: any;
    const run = () => {
      const all = (tables[t] ??= []);
      const hit = all.filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === "update") hit.forEach((r) => Object.assign(r, patch));
      if (op === "delete") tables[t] = all.filter((r) => !hit.includes(r));
      return { data: hit, error: null };
    };
    const q: any = {
      select: () => q,
      order: () => q,
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      update: (p: any) => ((op = "update"), (patch = p), q),
      delete: () => ((op = "delete"), q),
      insert: async (r: any) => ((tables[t] ??= []).push(r), { error: null }),
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (ok: any, no: any) => Promise.resolve(run()).then(ok, no),
    };
    return q;
  };
  const rpc = async (_: string, a: any) => {
    const g = tables.telegram_managed_groups.find((x) => x.chat_id === a.p_chat);
    if (!g) return { error: { message: "Group not found" } };
    g.active_workers = g.active_workers.filter((w: string) => w !== a.p_worker);
    if (a.p_on) g.active_workers.push(a.p_worker);
    return { error: null };
  };
  return { from, rpc, tables } as any;
}
const seeded = async () =>
  fakeDb({
    telegram_worker_bots: [
      {
        id: ID,
        bot_id: 111111,
        name: "Helper",
        username: "made_up_bot",
        role: "assistant",
        instructions: "Be kind",
        enabled: true,
        webhook_connected: true,
        token_ciphertext: await sealToken(TOKEN, KEY),
      },
    ],
    telegram_managed_groups: [
      { chat_id: -100123456, chat_title: "Test group", active_workers: ["trade", ID] },
    ],
    site_content: [
      {
        key: "copy.settings",
        value: JSON.stringify({ on: true, apiToken: "hide-me", nested: { password: "hide-me" } }),
      },
    ],
  });
const put = (db: any, backup: any, passphrase: string | null, apply = true) =>
  restoreBackup(db, backupSchema.parse(JSON.parse(JSON.stringify(backup))), {
    passphrase,
    apply,
    userId: "u",
    key: KEY,
  });

beforeEach(() => {
  calls.length = 0;
  forgetCached(BOT_ADMINS_KEY);
});

describe("bots backup", () => {
  test("without a passphrase there are no tokens in any form", async () => {
    const db = await seeded();
    const file = JSON.stringify(await makeBackup(db, null, KEY));
    expect(JSON.parse(file).tokens).toBeNull();
    for (const secret of [
      TOKEN,
      "madeUpToken",
      "hide-me",
      db.tables.telegram_worker_bots[0].token_ciphertext,
    ])
      expect(file).not.toContain(secret);
  });
  test("with a passphrase the tokens are locked, and only that passphrase opens them", async () => {
    const db = await seeded();
    const b = await makeBackup(db, PASS, KEY);
    expect(JSON.stringify(b)).not.toContain("madeUpToken");
    await expect(put(db, b, "wrong passphrase!!")).rejects.toThrow("doesn't open");
    expect((await put(db, b, PASS, false)).steps[0].action).toBe("same");
  });
  test("a short passphrase is refused", async () => {
    await expect(makeBackup(await seeded(), "short", KEY)).rejects.toThrow("12");
  });
  test("looking first changes nothing", async () => {
    const db = await seeded();
    const b = await makeBackup(db, null, KEY);
    db.tables.telegram_worker_bots[0].name = "Changed";
    const r = await put(db, b, null, false);
    expect(r.steps[0]).toMatchObject({ action: "change", changes: ["name: Changed → Helper"] });
    expect(db.tables.telegram_worker_bots[0].name).toBe("Changed");
    expect(calls).toEqual([]);
  });
  test("remove, then restore: the bot comes back with its token, settings and group", async () => {
    const db = await seeded();
    const b = await makeBackup(db, PASS, KEY);
    await removeBot(db, ID, "Helper", KEY);
    expect(db.tables.telegram_worker_bots).toEqual([]);
    expect(db.tables.telegram_managed_groups[0].active_workers).toEqual(["trade"]);
    expect(calls.map((c) => c.method)).toEqual(["deleteWebhook"]);
    expect((await put(db, b, null)).problems[0]).toContain("add it with its token");
    const r = await put(db, b, PASS);
    expect(r.problems).toEqual([]);
    expect(db.tables.telegram_worker_bots[0]).toMatchObject({
      id: ID,
      name: "Helper",
      instructions: "Be kind",
      webhook_connected: true,
    });
    expect(db.tables.telegram_worker_bots[0].token_ciphertext).not.toContain("madeUpToken");
    expect(db.tables.telegram_managed_groups[0].active_workers).toContain(ID);
  });
  test("the trading settings are never written back", async () => {
    const db = await seeded();
    const b = await makeBackup(db, null, KEY);
    db.tables.site_content[0].value = "newer";
    await put(db, b, null);
    expect(db.tables.site_content[0].value).toBe("newer");
  });
  test("other files are refused", () => {
    expect(backupSchema.safeParse({ kind: "something" }).success).toBe(false);
    expect(withoutSecrets({ note: `x ${TOKEN}` })).toEqual({ note: "[left out]" });
  });
});

test("a bot is only removed when its name is typed exactly", async () => {
  const db = await seeded();
  await expect(removeBot(db, ID, "helper", KEY)).rejects.toThrow("nothing was removed");
  expect(db.tables.telegram_worker_bots).toHaveLength(1);
  expect(calls).toEqual([]);
});

describe("bot admins", () => {
  const list = JSON.stringify([{ telegramId: 42, userId: "right", name: "someone" }]);
  test("the account number counts, the name never does", async () => {
    const db = fakeDb({
      site_content: [{ key: BOT_ADMINS_KEY, value: list }],
      profiles: [
        { id: "right", telegram_chat_id: 42, telegram_username: "renamed" },
        { id: "taker", telegram_chat_id: 43, telegram_username: "someone" },
        { id: "unlinked", telegram_chat_id: null, telegram_username: "someone" },
      ],
    });
    expect(await isBotAdmin(db, "right")).toBe(true);
    expect(await isBotAdmin(db, "taker")).toBe(false);
    expect(await isBotAdmin(db, "unlinked")).toBe(false);
  });
  test("another member who takes over the number gets nothing", async () => {
    const db = fakeDb({
      site_content: [{ key: BOT_ADMINS_KEY, value: list }],
      profiles: [
        { id: "right", telegram_chat_id: null },
        { id: "claimer", telegram_chat_id: 42 },
      ],
    });
    expect(await isBotAdmin(db, "claimer")).toBe(false);
    expect(await isBotAdmin(db, "right")).toBe(false);
  });
  test("a broken list gives nobody rights", () => {
    for (const v of [
      "{",
      null,
      {},
      [{ telegramId: "42" }],
      [{ telegramId: -5 }],
      [{ name: "someone" }],
      [{ telegramId: 42, name: "no member account" }],
    ])
      expect(readBotAdmins(v)).toEqual([]);
  });
});
