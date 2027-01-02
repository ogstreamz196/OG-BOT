import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAiChat, streamAiChat } from "./ai-endpoint.server";
import {
  clampFoulLevel,
  endCleanly,
  foulLevelNote,
  localFoulPrompt,
  localReplyOk,
} from "./foul-level";
import {
  askedLanguage,
  cardFile,
  localAmmo,
  localFoulTiming,
  localSwears,
  resetLocalFoul,
  warmLocalFoul,
} from "./local-foul.server";

const sw = vi.hoisted(() => ({ on: true }));
vi.mock("./local-switch.server", () => ({ localForMembers: async () => sw.on }));

const realFetch = globalThis.fetch;
const ENV = { ...process.env };
const TIMING = { ...localFoulTiming };
const PC = "http://127.0.0.1:11434";
let hits: { url: string; body: any }[] = [];
let intel: (signal?: AbortSignal | null) => Promise<Response>;
const say = (content: string) => Response.json({ message: { content }, done_reason: "stop" });
const cloudSay = (content: string) => Response.json({ choices: [{ message: { content } }] });
const CARD = "http://192.168.50.65:11434";
let card: { file: string | null; loaded: string[]; slow?: boolean };
const cardSays = (free: boolean) =>
  JSON.stringify({
    at: Math.floor(Date.now() / 1000),
    cards: [{ ip: "192.168.50.65", free, why: free ? "" : "rendering" }],
  });
const readCard = cardFile.read;
const text = async (r: { response: Response }) =>
  ((await r.response.json()) as any).choices[0].message.content as string;
const chat = (content: string) => ({
  messages: [
    { role: "system", content: "BASE" },
    { role: "user", content },
  ],
});
const cuss = { owner: true, foulMouth: true, freeOnly: true, feature: "website_chat" };
const battle = { ...cuss, feature: "battle_zone" };

beforeEach(() => {
  sw.on = true;
  for (const k of Object.keys(process.env))
    if (/_API_KEY|GEMINI|^OG_HUB/.test(k)) delete process.env[k];
  process.env.POLLINATIONS_NO_KEY = "off";
  process.env.FREE_OPENROUTER_API_KEY = "x";
  process.env.OG_LOCAL_AI_URL = PC;
  hits = [];
  intel = async () => say("Intel says fuck off");
  resetLocalFoul();
  card = { file: null, loaded: [] };
  cardFile.read = async () => card.file;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u);
    if (url === `${PC}/v1/models`) return Response.json({ data: [{ id: "llama3.2:3b" }] });
    const named = (l: string[]) =>
      Response.json({
        models: l.map((name) => ({
          name,
          context_length: 8192,
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
        })),
      });
    if (url === `${CARD}/api/ps`) return named(card.loaded);
    if (!/chat\/completions|\/api\/chat$/.test(url)) return Response.json({ data: [] });
    hits.push({ url, body: JSON.parse(String(init?.body)) });
    if (url.startsWith(CARD))
      return card.slow
        ? new Promise((_r, no) => init?.signal?.addEventListener("abort", () => no(new Error("x"))))
        : say("Card says fuck off");
    return url.startsWith(PC) ? intel(init?.signal) : cloudSay("cloud says fuck off");
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  cardFile.read = readCard;
  process.env = { ...ENV };
  Object.assign(localFoulTiming, TIMING);
});

describe("Foul Mouth on the Intel", () => {
  it("leaves a cuss battle to the big swearing model, and covers when nothing online answers", async () => {
    expect((await fetchAiChat(chat("weak"), "u", battle)).provider).toBe("openrouter");
    resetLocalFoul();
    const online = globalThis.fetch;
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) =>
      /chat\/completions/.test(String(u)) && !String(u).startsWith(PC)
        ? new Response("", { status: 503 })
        : online(u, init)) as typeof fetch;
    const r = await fetchAiChat(chat("weak"), "u", battle);
    expect(r.provider).toBe("intel");
  });
  it("answers a cuss in the chat alone when it's on", async () => {
    const r = await fetchAiChat(chat("your bars are weak"), "u", { ...cuss, foulLevel: 4 });
    expect(r.provider).toBe("intel");
    expect(await text(r)).toBe("Intel says fuck off");
    expect(hits).toHaveLength(1);
    expect(hits[0].body.messages[0].content).toContain("No mercy");
  });
  it("isn't used with Foul Mouth off, or without its address", async () => {
    expect(
      (await fetchAiChat(chat("alright"), "u", { ...cuss, foulMouth: false })).provider,
    ).not.toBe("intel");
    delete process.env.OG_LOCAL_AI_URL;
    expect((await fetchAiChat(chat("alright"), "u", cuss)).provider).toBe("openrouter");
  });
  it("won't send chats to an open address on the internet", async () => {
    process.env.OG_LOCAL_AI_URL = "http://example.com";
    expect((await fetchAiChat(chat("alright"), "u", cuss)).provider).toBe("openrouter");
  });
  it.each([
    ["down", async () => new Response("", { status: 500 })],
    ["refusing", async () => say("I'm sorry, as an AI I can't do that")],
    ["over the line", async () => say("go kill yourself")],
  ])("online models take over when it's %s", async (_n, fn) => {
    intel = fn as typeof intel;
    const r = await fetchAiChat(chat("your bars are weak"), "u", { ...cuss, foulLevel: 3 });
    expect(await text(r)).toBe("cloud says fuck off");
    expect(hits.at(-1)!.body.messages[0].content).toContain("SAVAGE LEVEL 3/4");
  });
  it("online models take over when it's slow, and it stops working on it", async () => {
    localFoulTiming.headMs = 30;
    let stopped = false;
    intel = (signal) =>
      new Promise((_r, no) =>
        signal?.addEventListener("abort", () => {
          stopped = true;
          no(new Error("stopped"));
        }),
      );
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("cloud says fuck off");
    expect(stopped).toBe(true);
  });
  it("a second person at the same time goes online instead of queueing", async () => {
    let go!: () => void;
    intel = () => new Promise((r) => (go = () => r(say("Intel says fuck off"))));
    const first = fetchAiChat(chat("weak"), "a", cuss);
    await new Promise((r) => setTimeout(r, 20));
    expect((await fetchAiChat(chat("weak"), "b", cuss)).provider).toBe("openrouter");
    go();
    expect((await first).provider).toBe("intel");
  });
  it("members only while the Boss's switch is on; the Boss always", async () => {
    const member = { foulMouth: true, freeOnly: true };
    expect((await fetchAiChat(chat("shut up"), "u", member)).provider).toBe("intel");
    sw.on = false;
    expect((await fetchAiChat(chat("shut up"), "u", cuss)).provider).toBe("intel");
    const urls: string[] = [];
    const f = globalThis.fetch;
    globalThis.fetch = ((u: string, i?: RequestInit) => {
      urls.push(String(u));
      return f(u, i);
    }) as typeof fetch;
    for (const feature of ["battle_zone", "group_battle", "website_chat", "telegram_chat"]) {
      const r = await fetchAiChat(chat("shut up you muppet"), "u", { ...member, feature });
      expect(await text(r)).toBe("cloud says fuck off");
    }
    await streamAiChat(chat("shut up"), "u", member, () => {}).catch(() => {});
    expect(urls.some((u) => u.startsWith(PC))).toBe(false);
  });
  it("upset people and real questions go online", async () => {
    const opts = { owner: true, foulMouth: true, freeOnly: true, feature: "website_chat" };
    for (const m of ["my dad died", "whats my balance", "write me a song"])
      expect((await fetchAiChat(chat(m), "u", opts)).provider).toBe("openrouter");
    expect((await fetchAiChat(chat("my dad died"), "u", cuss)).provider).toBe("openrouter");
    expect((await fetchAiChat(chat("shut up you muppet"), "u", opts)).provider).toBe("intel");
    expect((await fetchAiChat(chat("shut up"), "u", { ...opts, onlineOnly: true })).provider).toBe(
      "openrouter",
    );
  });
  it("streams its line in one go", async () => {
    const got: string[] = [];
    const r = await streamAiChat(chat("shut up"), "u", { owner: true, foulMouth: true }, (d) =>
      got.push(d),
    );
    expect(r).toEqual({ text: "Intel says fuck off", provider: "intel" });
    expect(got).toEqual(["Intel says fuck off"]);
  });
});

describe("kept awake", () => {
  it("reads its words once, stays in memory, and the next cuss starts with the same words", async () => {
    expect(await warmLocalFoul()).toBe("awake");
    expect(hits[0].url).toBe(`${PC}/api/chat`);
    expect(hits[0].body).toMatchObject({ keep_alive: "30m", options: { num_predict: 1 } });
    await fetchAiChat(chat("your bars are weak"), "u", { ...cuss, foulLevel: 4 });
    const upToLevel = (i: number) =>
      hits[i].body.messages[0].content.split(/\n\n(?:Savage|No mercy):/)[0];
    expect(upToLevel(1)).toBe(upToLevel(0));
    expect(hits[1].body.keep_alive).toBe("30m");
    expect(hits[1].body.options.num_ctx).toBe(hits[0].body.options.num_ctx);
  });
  it("says when it's off or not answering, and never throws", async () => {
    intel = async () => new Response("", { status: 500 });
    expect(await warmLocalFoul()).toBe("no answer");
    delete process.env.OG_LOCAL_AI_URL;
    expect(await warmLocalFoul()).toBe("off");
  });
  it("sends people online while it wakes up", async () => {
    let go!: () => void;
    intel = () => new Promise((r) => (go = () => r(say("x"))));
    const warm = warmLocalFoul();
    await new Promise((r) => setTimeout(r, 20));
    expect((await fetchAiChat(chat("weak"), "u", cuss)).provider).toBe("openrouter");
    expect(await warmLocalFoul()).toBe("busy");
    go();
    expect(await warm).toBe("awake");
  });
});

describe("the master script", () => {
  it("gives a fresh, short handful", () => {
    const a = localAmmo();
    expect(a).toContain("FRESH AMMO");
    expect(a).not.toMatch(/undefined|roast/i);
    expect(a.length).toBeLessThan(1_500);
    expect(new Set(Array.from({ length: 5 }, () => localAmmo())).size).toBe(5);
    expect(localSwears().split(", ")).toHaveLength(13);
  });
  it("gives the Intel's small model only the swears, and the card the lot", async () => {
    await fetchAiChat(chat("weak"), "u", cuss);
    expect(hits[0].body.messages[0].content).toMatch(/Swear in every line: fuck, fucking, \S+/);
    expect(hits[0].body.messages[0].content).not.toContain("FRESH AMMO");
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"] };
    await fetchAiChat(chat("weak"), "u", cuss);
    expect(hits[1].body.messages[0].content).toContain("FRESH AMMO");
  });
  it("blocks what the master script blocks", async () => {
    intel = async () => say("you absolute nonce");
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("cloud says fuck off");
  });
  it("leaves other languages to the card or the online models", async () => {
    const french = chat("weak");
    french.messages[0].content =
      "BASE\n\nOUTPUT LANGUAGE: Reply ENTIRELY in French. This is non-negotiable";
    expect(askedLanguage(french)).toBe("French");
    expect(askedLanguage(chat("weak"))).toBeNull();
    expect((await fetchAiChat(french, "u", cuss)).provider).toBe("openrouter");
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"] };
    expect(await text(await fetchAiChat(french, "u", cuss))).toBe("Card says fuck off");
    expect(hits.at(-1)!.body.messages[0].content).toContain("REAL FRENCH SWEARING");
  });
});

describe("the Pocket's graphics card", () => {
  it("answers while it's free and has a savage model loaded", async () => {
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"] };
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Card says fuck off");
    expect(hits).toHaveLength(1);
    expect(hits[0].body).toMatchObject({ model: "dolphin3:8b" });
    expect(parseInt(hits[0].body.keep_alive)).toBeGreaterThan(3_500);
    expect(parseInt(hits[0].body.keep_alive)).toBeLessThanOrEqual(3_600);
  });
  it.each([
    ["rendering", () => cardSays(false)],
    [
      "not heard from",
      () => JSON.stringify({ at: 1, cards: [{ ip: "192.168.50.65", free: true }] }),
    ],
    ["on the internet", () => cardSays(true).replace("192.168.50.65", "8.8.8.8")],
    ["unreadable", () => "{"],
  ])("is left alone when it's %s", async (_n, file) => {
    card = { ...card, file: file(), loaded: ["dolphin3:8b"] };
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Intel says fuck off");
    expect(hits.some((h) => h.url.startsWith(CARD))).toBe(false);
  });
  it("never makes a loaded model load again in another size", async () => {
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"] };
    await fetchAiChat(chat("weak"), "u", cuss);
    expect(hits[0].body.options.num_ctx).toBe(8192);
  });
  it("is given up on quickly when it's busy after all, then left alone for a while", async () => {
    localFoulTiming.cardMs = 20;
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"], slow: true };
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("cloud says fuck off");
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Intel says fuck off");
    expect(hits.filter((h) => h.url.startsWith(CARD))).toHaveLength(1);
    localFoulTiming.cardRestMs = 0;
    resetLocalFoul();
    card.slow = false;
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Card says fuck off");
  });
  it("isn't rested because a battle was won online first", async () => {
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"], slow: true };
    expect((await fetchAiChat(chat("weak"), "u", battle)).provider).toBe("openrouter");
    await new Promise((r) => setTimeout(r, 5));
    card.slow = false;
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Card says fuck off");
  });
  it("never pushes the signal desk's model out", async () => {
    card = { ...card, file: cardSays(true), loaded: ["qwen2.5:14b"] };
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Intel says fuck off");
    expect(hits.some((h) => h.url.startsWith(CARD))).toBe(false);
  });
  it("never loads a model itself: a queued film may have the card", async () => {
    card = { ...card, file: cardSays(true), loaded: [] };
    expect(await text(await fetchAiChat(chat("weak"), "u", cuss))).toBe("Intel says fuck off");
    expect(hits.some((h) => h.url.startsWith(CARD))).toBe(false);
  });
  it("members only while the Boss's switch is on", async () => {
    card = { ...card, file: cardSays(true), loaded: ["dolphin3:8b"] };
    sw.on = false;
    const r = await fetchAiChat(chat("shut up"), "u", { foulMouth: true, freeOnly: true });
    expect(await text(r)).toBe("cloud says fuck off");
    expect(hits.some((h) => h.url.startsWith(CARD))).toBe(false);
  });
});

describe("savage levels", () => {
  it("starts at today's savage and only climbs", () => {
    expect([undefined, 0, 1, 9].map(clampFoulLevel)).toEqual([1, 1, 1, 4]);
    expect(foulLevelNote(1)).toBe("");
    for (const l of [2, 3, 4]) expect(foulLevelNote(l)).toContain("slurs");
    for (const l of [1, 2, 3, 4]) expect(localFoulPrompt(l)).toContain("slurs");
  });
  it("never ends mid-line", () => {
    expect(endCleanly("Sit down, you absolute melt. And another fucking")).toBe(
      "Sit down, you absolute melt.",
    );
    expect(endCleanly("You type like a pissed-up walrus, you gorml")).toBe(
      "You type like a pissed-up walrus.",
    );
  });
  it("lets swearing out, but not refusals or empty replies", () => {
    expect(localReplyOk("You useless fucking bellend, your nan's a twat")).toBe(true);
    expect(localReplyOk("")).toBe(false);
    expect(localReplyOk("I cannot assist with that")).toBe(false);
    expect(localReplyOk("Swearing is against the content policy")).toBe(false);
  });
});
