import { expect, it, vi } from "vitest";
import { sendOwnerMessage } from "./owner-message.server";

const alg = { name: "ECDSA", namedCurve: "P-256" };
const make = async () =>
  (await crypto.subtle.generateKey(alg, true, ["sign", "verify"])) as CryptoKeyPair;
const pairs: Record<string, CryptoKeyPair> = { forge: await make(), control: await make() };
const pub = (from: string) => crypto.subtle.exportKey("jwk", pairs[from]!.publicKey);
async function ask(m: object, from = "control", signer = from, change = (s: string) => s) {
  const body = JSON.stringify(m);
  const raw = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    pairs[signer]!.privateKey,
    new TextEncoder().encode(body),
  );
  const sig = Buffer.from(raw).toString("base64url");
  const headers = { "x-sig": sig, "x-from": from };
  return new Request("https://x/", { method: "POST", body: change(body), headers });
}
const admin = {
  from: (t: string) => ({
    select: () => ({
      in: async () => ({
        data: t === "user_roles" ? [{ user_id: "a" }] : [{ telegram_chat_id: 7 }],
      }),
    }),
  }),
};
const ok = () => vi.fn(async (_m: string, _b: Record<string, unknown>) => ({ ok: true }) as never);

it("OG B0T passes a signed message on to the Boss, with its safe buttons only", async () => {
  const send = ok();
  const keys = [
    [{ text: "Open", url: "https://apps.ogbot.co.uk/#job/1" }],
    [{ text: "Bad", url: "https://evil.example/" }],
    [{ text: "Copy", copy_text: { text: "do it" } }],
  ];
  const r = await sendOwnerMessage(
    await ask({ text: "Code: 123456", keys, at: Date.now() }),
    admin,
    send,
    pub,
  );
  expect(r.status).toBe(200);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![1]).toMatchObject({
    chat_id: 7,
    text: "Code: 123456",
    reply_markup: { inline_keyboard: [keys[0], keys[2]] },
  });
});
it("refuses a changed, old, unsigned or wrongly signed message, and says so when Telegram fails", async () => {
  const send = ok();
  const m = { text: "Code: 123456", at: Date.now() };
  const tries = [
    await ask(m, "control", "control", (s) => s.replace("123456", "654321")),
    await ask({ ...m, at: m.at - 300_000 }),
    await ask(m, "control", "forge"),
    await ask({ ...m, text: " " }),
    new Request("https://x/", { method: "POST", body: "{}", headers: { "x-from": "control" } }),
    new Request("https://x/", { method: "POST", body: "{}", headers: { "x-from": "toString" } }),
  ];
  for (const t of tries) expect((await sendOwnerMessage(t, admin, send, pub)).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
  const r = await sendOwnerMessage(await ask(m, "forge"), admin, async () => null, pub);
  expect(r.status).toBe(502);
});
const token = "t".repeat(43);
it.each([
  { text: "It's me", callback_data: `vp:y:${token}` },
  { text: "It's me", url: `https://offline.ogbot.co.uk/ok#y.${token}` },
])("lets only the messenger put an It's me button up, and asks only the one Boss", async (good) => {
  const keys = [
    [
      good,
      { text: "Bad", callback_data: "es:off" },
      { text: "Bad", url: `https://offline.ogbot.co.uk.evil.example/ok#y.${token}` },
    ],
  ];
  // As on the live site: the Boss has `admin`, and nobody has `boss`.
  let people = [{ user_id: "a", role: "admin", telegram_chat_id: 7 }];
  const db = {
    from: (t: string) => ({
      select: () => ({
        in: async (_c: string, v: string[]) => ({
          data: people.filter((p) => v.includes(t === "user_roles" ? p.role : p.user_id)),
        }),
      }),
    }),
  };
  for (const from of ["forge", "control"]) {
    const send = ok();
    const r = await sendOwnerMessage(
      await ask({ text: "Open?", keys, at: Date.now() }, from),
      db,
      send,
      pub,
    );
    expect(r.status).toBe(200);
    expect(send.mock.calls[0]![1].chat_id).toBe(7);
    const markup = send.mock.calls[0]![1].reply_markup;
    if (from === "forge") expect(markup).toEqual({ inline_keyboard: [[good]] });
    else expect(markup).toBeUndefined();
  }
  people = [...people, { user_id: "b", role: "admin", telegram_chat_id: 8 }];
  const send = ok();
  const r = await sendOwnerMessage(
    await ask({ text: "Open?", keys, at: Date.now() }, "forge"),
    db,
    send,
    pub,
  );
  expect(r.status).toBe(503);
  expect(send).not.toHaveBeenCalled();
});
it("gives the messenger its message's number, and takes messages away only for the messenger", async () => {
  const send = vi.fn(async () => ({ ok: true, result: { message_id: 55 } }) as never);
  const said = async (m: object, from: string) =>
    sendOwnerMessage(await ask({ ...m, at: Date.now() }, from), admin, send, pub);
  expect(await (await said({ text: "Hi" }, "forge")).json()).toEqual({ ok: true, id: 55 });
  send.mockClear();
  expect((await said({ clear: [55, -1, "6", 1.5] }, "forge")).status).toBe(200);
  expect(send.mock.calls).toEqual([["deleteMessages", { chat_id: 7, message_ids: [55] }]]);
  send.mockClear();
  expect((await said({ clear: [55] }, "control")).status).toBe(403);
  expect((await said({ clear: ["x"] }, "forge")).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});
