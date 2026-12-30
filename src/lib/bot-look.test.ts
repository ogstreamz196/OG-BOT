import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
import { readLook, setPhoto, type Call } from "./bot-hub.server";
import { cropBox, photoProblem, PHOTO_MAX_BYTES } from "./bot-photo";
import { COPY_SCREENS, MAIN_SCREENS, screensFor } from "./bot-screens";
import { bossKeyboard } from "./copy-settings-bot.server";
import { GENERATE_SIGNAL_TEXT } from "./telegram-signals";

const TOKEN = "111111:madeUpTokenForTestsOnly_abcdef";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const help = { command: "help", description: "Menu and help" };
const stats = { command: "stats", description: "Platform snapshot" };

/** A pretend Telegram: answers by method, and for menus by the kind of chat asked about. */
function telegram(menus: Record<string, unknown[]>, extra: Record<string, unknown> = {}) {
  const asked: { method: string; body: any }[] = [];
  const call: Call = async (method, body) => {
    asked.push({ method, body });
    if (method === "getMe") return { ok: true, result: { id: 111111, first_name: "Made Up" } };
    if (method === "getMyCommands")
      return { ok: true, result: menus[(body.scope as any).type] ?? [] };
    return method in extra ? { ok: true, result: extra[method] } : { ok: false };
  };
  return { call, asked };
}

afterEach(() => vi.unstubAllGlobals());

describe("how a bot looks in Telegram", () => {
  test("a menu is listed once, and a chat with its own menu gets its own", async () => {
    const t = telegram({
      default: [help],
      all_private_chats: [help],
      all_group_chats: [],
      chat: [help, stats],
    });
    const look = await readLook(t.call, null, 42);
    expect(look.menus).toEqual([
      { where: "Everyone", commands: [help] },
      { where: "Your own chat", commands: [help, stats] },
    ]);
    expect(t.asked.find((a) => a.body.scope?.type === "chat")?.body.scope.chat_id).toBe(42);
  });
  test("without a linked chat, nobody's own chat is asked about", async () => {
    const t = telegram({ default: [help] });
    await readLook(t.call, null, null);
    expect(t.asked.some((a) => a.body.scope?.type === "chat")).toBe(false);
  });
  test("the menu button says what it opens", async () => {
    const app = { type: "web_app", text: "Open", web_app: { url: "https://ogbot.co.uk/" } };
    expect(
      (await readLook(telegram({}, { getChatMenuButton: app }).call, null, null)).menuButton,
    ).toEqual({ kind: "web_app", text: "Open", url: "https://ogbot.co.uk/" });
    expect((await readLook(telegram({}).call, null, null)).menuButton).toEqual({ kind: "default" });
  });
  test("no token: no picture is fetched and it can't be changed here", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const look = await readLook(telegram({}).call, null, null);
    expect(look).toMatchObject({ photo: null, canSetPhoto: false, name: "Made Up" });
    expect(fetched).not.toHaveBeenCalled();
  });
  test("with a token the small picture comes back ready to show", async () => {
    vi.stubGlobal("fetch", async () => new Response(JPEG));
    const t = telegram(
      {},
      {
        getUserProfilePhotos: {
          photos: [
            [
              { file_id: "small", width: 160 },
              { file_id: "big", width: 640 },
            ],
          ],
        },
        getFile: { file_path: "photos/a.jpg" },
      },
    );
    const look = await readLook(t.call, TOKEN, null);
    expect(look.photo).toBe(`data:image/jpeg;base64,${Buffer.from(JPEG).toString("base64")}`);
    expect(look.canSetPhoto).toBe(true);
    expect(t.asked.find((a) => a.method === "getFile")?.body.file_id).toBe("small");
    expect(JSON.stringify(look)).not.toContain("madeUpToken");
  });
  test("a bot that doesn't answer shows nothing rather than failing", async () => {
    expect(await readLook(async () => ({ ok: false }), TOKEN, 42)).toMatchObject({
      menus: [],
      photo: null,
      canSetPhoto: false,
    });
    expect((await readLook(null, null, null)).menus).toEqual([]);
  });
});

describe("a new picture", () => {
  test("only a JPG of a sensible size is accepted", () => {
    expect(photoProblem(JPEG)).toBeNull();
    expect(photoProblem(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]))).toContain("JPG");
    const huge = new Uint8Array(PHOTO_MAX_BYTES + 1);
    huge.set([0xff, 0xd8, 0xff]);
    expect(photoProblem(huge)).toContain("too big");
  });
  test("anything else never reaches Telegram", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    await expect(setPhoto(TOKEN, new Uint8Array([1, 2, 3, 4]))).rejects.toThrow("JPG");
    expect(fetched).not.toHaveBeenCalled();
  });
  test("it is sent as a fresh upload", async () => {
    const sent: { url: string; body: FormData }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: FormData }) => {
      sent.push({ url, body: init.body });
      return Response.json({ ok: true, result: true });
    });
    await expect(setPhoto(TOKEN, JPEG)).resolves.toEqual({ ok: true });
    expect(sent[0].url.endsWith("/setMyProfilePhoto")).toBe(true);
    expect(JSON.parse(String(sent[0].body.get("photo")))).toEqual({
      type: "static",
      photo: "attach://picture",
    });
    expect((sent[0].body.get("picture") as Blob).size).toBe(JPEG.length);
  });
  test("Telegram's refusal is passed on without the token", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ ok: false, description: `Bad Request for ${TOKEN}` }, { status: 400 }),
    );
    const said = await setPhoto(TOKEN, JPEG).catch((e) => String(e.message));
    expect(said).toContain("Bad Request");
    expect(said).not.toContain("madeUpToken");
  });
  test("the middle of a wide or tall photo is kept", () => {
    expect(cropBox(1000, 600)).toEqual({ sx: 200, sy: 0, side: 600 });
    expect(cropBox(600, 1000)).toEqual({ sx: 0, sy: 200, side: 600 });
  });
});

describe("the buttons shown on the Bots page are the bots' real ones", () => {
  const labels = (screens: typeof MAIN_SCREENS) =>
    screens.flatMap((s) => [...(s.buttons ?? []), ...(s.bar ?? [])]).flat();
  test("every OG B0T button is still in its code", () => {
    const code =
      readFileSync("src/routes/api/public/telegram/webhook.ts", "utf8") + GENERATE_SIGNAL_TEXT;
    for (const label of labels(MAIN_SCREENS)) expect(code, label).toContain(label);
  });
  test("the copy bot's bar matches what it sends", () => {
    expect(COPY_SCREENS[0].bar).toEqual(
      bossKeyboard(GENERATE_SIGNAL_TEXT).keyboard.map((row) => row.map((k) => k.text)),
    );
  });
  test("a bot gets its own screens, and others get none made up", () => {
    expect(screensFor("main")).toBe(MAIN_SCREENS);
    expect(screensFor("11111111-1111-4111-8111-111111111111", "copy")).toBe(COPY_SCREENS);
    expect(screensFor("trade")).toEqual([]);
    expect(screensFor("11111111-1111-4111-8111-111111111111", "assistant")).toEqual([]);
  });
});
