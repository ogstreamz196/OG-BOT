import { describe, expect, test } from "vitest";
import { answerForgeSongs } from "./forge-songs.server";
import { BOSS_ACCOUNT as DEV_EMAIL } from "./owners.server";

const song = {
  id: "s1",
  title: "T",
  seconds: 90,
  lyrics: "la",
  made: "2026-12-26",
  url: "https://x/y",
};
const good = {
  email: DEV_EMAIL,
  email_confirmed_at: "2026-01-01",
  app_metadata: { providers: ["google"] },
};
const ask = async (user: object | null, status = 200, token = "Bearer t") => {
  let loaded = 0;
  const r = await answerForgeSongs(
    new Request("https://ogbot.co.uk/api/public/forge-songs", {
      headers: { authorization: token, origin: "https://offline.ogbot.co.uk" },
    }),
    async () => (loaded++, [song]),
    (async (url: string) =>
      url.endsWith("/is_dev")
        ? Response.json(true)
        : Response.json(user, { status })) as unknown as typeof fetch,
  );
  return { status: r.status, text: await r.text(), loaded, h: r.headers };
};

describe("the owner's songs for the Forge", () => {
  test("the owner gets their songs, without an email in the answer", async () => {
    const r = await ask(good);
    expect(r.status).toBe(200);
    expect(JSON.parse(r.text)).toEqual({ songs: [song] });
    expect(r.text).not.toContain("@");
    expect(r.h.get("access-control-allow-origin")).toBe("https://offline.ogbot.co.uk");
  });
  test("nobody else does, and nothing is read for them", async () => {
    for (const u of [
      { ...good, email: "someone@example.com" },
      { ...good, email_confirmed_at: null },
      { ...good, app_metadata: { providers: ["email"] } },
      { email: DEV_EMAIL },
    ])
      expect(await ask(u)).toMatchObject({ status: 401, loaded: 0 });
    expect(await ask(null, 401)).toMatchObject({ status: 401, loaded: 0 });
    expect(await ask(good, 200, "")).toMatchObject({ status: 401, loaded: 0 });
    expect(await ask(null, 503)).toMatchObject({ status: 502, loaded: 0 });
  });
  test("other websites can't read it", async () => {
    const r = await answerForgeSongs(
      new Request("https://ogbot.co.uk/x", { headers: { origin: "https://evil.example" } }),
    );
    expect(r.status).toBe(401);
    expect(r.headers.get("access-control-allow-origin")).toBeNull();
  });
});
