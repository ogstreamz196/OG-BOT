import { describe, expect, test } from "vitest";
import { BOSS_ACCOUNT as DEV_EMAIL } from "./owners.server";
import { answerForgeChat } from "./forge-chat.server";

const good = {
  email: DEV_EMAIL,
  email_confirmed_at: "2026-01-01",
  app_metadata: { providers: ["google"] },
};
function world() {
  const content: Record<string, string> = { "og_persona.voice": "loud" };
  const admin = {
    from: (t: string) => ({
      select: () => ({
        in: async () =>
          t === "profiles"
            ? { data: [{ id: "boss", email: DEV_EMAIL }], error: null }
            : {
                data: Object.entries(content).map(([key, value]) => ({ key, value })),
                error: null,
              },
      }),
      upsert: async (rows: { key: string; value: string }[]) => {
        rows.forEach((r) => (content[r.key] = r.value));
        return { error: null };
      },
    }),
  };
  const talks: any[] = [];
  const ask = async (body?: object, user: object = good) => {
    const r = await answerForgeChat(
      new Request("https://ogbot.co.uk/api/public/forge-chat", {
        headers: { authorization: "Bearer t" },
        ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      }),
      async () => admin,
      (async (url: string) =>
        Response.json(url.endsWith("/is_dev") ? true : user)) as unknown as typeof fetch,
      async (d, c) => (talks.push([d, c]), { reply: "Alright, bellend.", coin_balance: 5 }),
    );
    return { status: r.status, body: (await r.json()) as any };
  };
  return { ask, talks, content };
}

describe("OG B0T in the Boss's messenger", () => {
  test("is the site's own bot, talking to the Boss", async () => {
    const { ask, talks } = world();
    const r = await ask({ messages: [{ role: "user", content: "oi" }], foul: true });
    expect(r).toEqual({ status: 200, body: { reply: "Alright, bellend." } });
    expect(talks[0]).toMatchObject([
      { mode: "og", forge: true, forgeFoul: true },
      { userId: "boss" },
    ]);
    await ask({ messages: [{ role: "user", content: "oi" }], foul: false });
    expect(talks[1][0].forgeFoul).toBe(false);
  });
  test("changing him there changes him here", async () => {
    const { ask, content } = world();
    expect((await ask()).body.voice.voice).toBe("loud");
    expect((await ask()).body.voice.script.length).toBeGreaterThan(20); // the one he has until it's changed
    const r = await ask({ voice: { voice: "quiet", evil: "x" } });
    expect(r.body.voice.voice).toBe("quiet");
    expect(content).toEqual({ "og_persona.voice": "quiet" });
    expect((await ask({ voice: { script: "x".repeat(5001) } })).status).toBe(400);
  });
  test("the Boss's switch for their own AI: on until it's turned off", async () => {
    const { ask, content } = world();
    expect((await ask()).body.localAi).toBe(true);
    expect((await ask({ localAi: false })).body).toEqual({ localAi: false });
    expect(content["ai.local_for_members"]).toBe("off");
    expect((await ask({ localAi: true })).body.localAi).toBe(true);
    expect((await ask({ localAi: false }, { ...good, email: "a@b.c" })).status).toBe(401);
    expect(content["ai.local_for_members"]).toBe("on");
  });
  test("nobody else gets in", async () => {
    const { ask, talks, content } = world();
    const r = await ask({ voice: { voice: "hacked" } }, { ...good, email: "a@b.c" });
    expect([r.status, talks.length, content["og_persona.voice"]]).toEqual([401, 0, "loud"]);
  });
});
