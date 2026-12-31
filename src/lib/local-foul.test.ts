import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAiChat, streamAiChat } from "./ai-endpoint.server";
import {
  clampFoulLevel,
  endCleanly,
  foulLevelNote,
  localFoulPrompt,
  localReplyOk,
} from "./foul-level";
import { localFoulTiming, resetLocalFoul } from "./local-foul.server";

const sw = vi.hoisted(() => ({ on: true }));
vi.mock("./local-switch.server", () => ({ localForMembers: async () => sw.on }));

const realFetch = globalThis.fetch;
const ENV = { ...process.env };
const TIMING = { ...localFoulTiming };
const PC = "http://127.0.0.1:11434";
let hits: { url: string; body: any }[] = [];
let intel: (signal?: AbortSignal | null) => Promise<Response>;
const say = (content: string) => Response.json({ choices: [{ message: { content } }] });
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
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u);
    if (url === `${PC}/v1/models`) return Response.json({ data: [{ id: "llama3.2:3b" }] });
    if (!/chat\/completions/.test(url)) return Response.json({ data: [] });
    hits.push({ url, body: JSON.parse(String(init?.body)) });
    return url.startsWith(PC) ? intel(init?.signal) : say("cloud says fuck off");
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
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
