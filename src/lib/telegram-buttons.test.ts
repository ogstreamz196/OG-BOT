import { beforeEach, expect, test, vi } from "vitest";

// Presses every button on both bots, through their real webhooks, against a stand-in Telegram and database.
// A button nobody answers, or one that fails, is caught here instead of in the Boss's chat.

const BOSS = 777;
const ID = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const KEY = "test-key-for-the-fleet";
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]> }));

vi.mock("@/integrations/supabase/client.server", () => {
  const from = (table: string) => {
    const keep: ((r: Row) => boolean)[] = [];
    let act: "read" | "insert" | "update" | "upsert" | "delete" = "read";
    let body: Row[] = [];
    let max = Infinity;
    const run = () => {
      const all = (h.db[table] ??= []);
      const hit = all.filter((r) => keep.every((k) => k(r)));
      if (act === "insert") all.push(...body.map((b) => ({ id: crypto.randomUUID(), ...b })));
      if (act === "upsert")
        for (const b of body) {
          const old = all.find((r) => ("key" in b ? r.key === b.key : r.id === b.id && b.id));
          if (old) Object.assign(old, b);
          else all.push({ ...b });
        }
      if (act === "update") hit.forEach((r) => Object.assign(r, body[0]));
      if (act === "delete") h.db[table] = all.filter((r) => !hit.includes(r));
      const data = act === "insert" || act === "upsert" ? body : hit.slice(0, max);
      return { data, error: null, count: hit.length };
    };
    const one = async () => ({ data: run().data[0] ?? null, error: null });
    const on = (f: (v: unknown, w: never) => boolean) => (c: string, w: unknown) => (
      keep.push((r) => f(r[c], w as never)),
      q
    );
    const write = (a: typeof act) => (b?: Row | Row[]) => (
      (act = a),
      (body = b ? [b].flat() : []),
      q
    );
    const same = () => q;
    const q: Record<string, unknown> = {
      select: same,
      order: same,
      or: same,
      not: same,
      filter: same,
      range: same,
      contains: same,
      match: same,
      eq: on((v, w) => v === w),
      neq: on((v, w) => v !== w),
      in: on((v, w: unknown[]) => w.includes(v)),
      is: on((v, w) => (v ?? null) === w),
      gt: on((v, w: string) => v != null && (v as string) > w),
      gte: on((v, w: string) => v != null && (v as string) >= w),
      lt: on((v, w: string) => v != null && (v as string) < w),
      lte: on((v, w: string) => v != null && (v as string) <= w),
      like: on((v, w: string) => String(v ?? "").startsWith(w.replace(/%.*$/, ""))),
      ilike: on(() => false),
      limit: (n: number) => ((max = n), q),
      insert: write("insert"),
      update: write("update"),
      upsert: write("upsert"),
      delete: write("delete"),
      maybeSingle: one,
      single: one,
      then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
        Promise.resolve().then(run).then(ok, bad),
    };
    return q;
  };
  const storage = {
    from: () => ({
      createSignedUrl: async () => ({ data: null, error: null }),
      list: async () => ({ data: [], error: null }),
    }),
  };
  return {
    supabaseAdmin: {
      from,
      rpc: async () => ({ data: null, error: null }),
      storage,
      schema: () => ({ from }),
      auth: {
        admin: {
          getUserById: async () => ({ data: { user: null }, error: null }),
          generateLink: async () => ({ data: null, error: null }),
        },
      },
    },
  };
});

const said: { method: string; body: Row }[] = [];
let update = 1;
beforeEach(async () => {
  for (const k of Object.keys(h.db)) delete h.db[k];
  process.env["TELEGRAM_CREDENTIAL_KEY"] = KEY;
  process.env["OG_BOT_TOKEN"] = "1:main";
  delete process.env["TELEGRAM_API_KEY"];
  delete process.env["LOVABLE_API_KEY"];
  delete process.env["METAAPI_TOKEN"];
  const { sealToken } = await import("./telegram-fleet.server");
  h.db["telegram_worker_bots"] = [
    {
      id: ID,
      bot_id: 1,
      name: "Copy",
      username: "copybot",
      role: "copy",
      instructions: "",
      enabled: true,
      webhook_connected: true,
      created_by: USER,
      token_ciphertext: await sealToken("2:copy", KEY),
    },
  ];
  h.db["profiles"] = [{ id: USER, telegram_chat_id: BOSS, display_name: "Boss", coin_balance: 10 }];
  h.db["user_roles"] = [
    { user_id: USER, role: "admin" },
    { user_id: USER, role: "boss" },
  ];
  h.db["site_content"] = [
    { key: "copy.settings", value: JSON.stringify({ paused: true }) },
    { key: "mt5.autotrade", value: "off" },
  ];
  said.length = 0;
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: { body?: string }) => {
    const m = /api\.telegram\.org\/bot[^/]+\/(\w+)/.exec(String(url));
    // Nothing else may leave: no broker, charts, payments or AI.
    if (!m) return new Response("{}", { status: 503 });
    said.push({ method: m[1]!, body: JSON.parse(init?.body || "{}") as Row });
    return Response.json({ ok: true, result: { message_id: 1000 + said.length } });
  });
});

type Key = { text: string; callback_data?: string };
const buttons = (from = said): Key[] =>
  from.flatMap(({ body }) => {
    const k = (body.reply_markup as { inline_keyboard?: Key[][] } | undefined)?.inline_keyboard;
    return (k ?? []).flat().filter((b) => b.callback_data && !/noop$/.test(b.callback_data));
  });
type Post = {
  server: {
    handlers: { POST: (a: { request: Request; params: { id: string } }) => Promise<Response> };
  };
};

async function copyBot(body: Row) {
  const { fleetSecret } = await import("./telegram-fleet.server");
  const { Route } = await import("@/routes/api/public/worker-bots/$id");
  return (Route.options as unknown as Post).server.handlers.POST({
    params: { id: ID },
    request: new Request("https://x/", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": fleetSecret(ID, KEY) },
      body: JSON.stringify({ update_id: update++, ...body }),
    }),
  });
}
const chat = { id: BOSS, type: "private" };
const from = { id: BOSS, first_name: "Boss" };
const text = (t: string) => ({ message: { message_id: update, text: t, chat, from } });
const press = (data: string) => ({
  callback_query: { id: `q${update}`, from, data, message: { message_id: 50, chat } },
});

/** Opens a screen, presses all its buttons, then the buttons those bring, and says what each one answered. */
async function pressAll(open: string[], send: (b: Row) => Promise<Response>) {
  const todo: string[] = [];
  const done = new Map<string, string>();
  const log: string[] = [];
  for (const t of open) {
    said.length = 0;
    await send(text(t));
    const b = buttons();
    log.push(`${t}: ${b.length} buttons${said.length ? "" : ", NO ANSWER"}`);
    todo.push(...b.map((x) => x.callback_data!));
  }
  while (todo.length && done.size < 400) {
    const d = todo.shift()!;
    if (done.has(d)) continue;
    said.length = 0;
    const r = await send(press(d)).catch((e: Error) => new Response(e.message, { status: 500 }));
    const toast = said
      .filter((s) => s.method === "answerCallbackQuery")
      .map((s) => String(s.body["text"] ?? ""))
      .join(" | ");
    const rest = said.filter((s) => s.method !== "answerCallbackQuery").length;
    done.set(
      d,
      r.ok ? toast || (rest ? "(opened a screen)" : "DEAD") : `CRASHED ${await r.text()}`,
    );
    todo.push(...buttons().map((x) => x.callback_data!));
  }
  return { done, log };
}

const bad = (m: Map<string, string>) =>
  [...m].filter(([, t]) => /DEAD|CRASHED|Something went wrong|Unknown action/.test(t));

test("every button on the copier bot answers", async () => {
  const { bossKeyboard } = await import("./copy-settings-bot.server");
  const typed = bossKeyboard("⚡")
    .keyboard.flat()
    .map((b) => b.text)
    .filter((t) => t !== "⚡");
  const { done, log } = await pressAll(
    [...typed, "/start", "/pc", "/trade", "/manual", "/copy", "/mycopier"],
    copyBot,
  );
  // SHOW_BUTTONS=1 lists every button and its answer.
  if (process.env["SHOW_BUTTONS"])
    console.log([...log, ...[...done].map(([d, t]) => `${d} => ${t}`)].join("\n"));
  expect(done.size).toBeGreaterThan(25);
  expect(bad(done)).toEqual([]);
}, 60_000);

test("every button on OG B0T's own menu answers", async () => {
  const { telegramWebhookSecrets } = await import("./connectors.server");
  const [secret] = await telegramWebhookSecrets();
  const { Route } = await import("@/routes/api/public/telegram/webhook");
  const send = (body: Row) =>
    (Route.options as unknown as Post).server.handlers.POST({
      params: { id: "" },
      request: new Request("https://x/", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": secret! },
        body: JSON.stringify({ update_id: update++, ...body }),
      }),
    });
  const { done, log } = await pressAll(["/start", "/menu", "/buy", "/strategies"], send);
  if (process.env["SHOW_BUTTONS"])
    console.log([...log, ...[...done].map(([d, t]) => `${d} => ${t}`)].join("\n"));
  expect(done.size).toBeGreaterThan(10);
  expect(bad(done)).toEqual([]);
}, 60_000);
