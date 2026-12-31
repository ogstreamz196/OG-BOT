import { expect, it, vi } from "vitest";
import { bossChat, passwordsPress } from "./passwords-press.server";

const T = "t".repeat(43);
/** The live site's shape: person 7 is the Boss and has only `admin`. Person 8 joins when a test gives them a role. */
const roles = [{ user_id: "u7", role: "admin" }];
const admin = {
  from: (t: string) => ({
    select: () => ({
      in: async (_k: string, v: string[]) =>
        t === "user_roles"
          ? { data: roles.filter((r) => v.includes(r.role)) }
          : { data: v.map((id) => ({ telegram_chat_id: Number(id.slice(1)) })) },
    }),
  }),
};
const cq = (o: { data?: string; from?: number; chat?: number } = {}) => ({
  id: "1",
  data: o.data ?? `vp:y:${T}`,
  from: { id: o.from ?? 7 },
  message: { chat: { id: o.chat ?? o.from ?? 7 }, message_id: 5 },
});
const send = () =>
  vi.fn(async (_m: string, _b: Record<string, unknown>) => ({ ok: true }) as never);
const says = (state: string, status = 200) =>
  vi.fn(async (_u: unknown, _i?: RequestInit) => Response.json({ state }, { status }));

it("passes the Boss's press on, once, and takes the question away", async () => {
  for (const [data, yes] of [
    [`vp:y:${T}`, true],
    [`vp:n:${T}`, false],
  ] as const) {
    const [s, ask] = [send(), says(yes ? "yes" : "no")];
    await passwordsPress(cq({ data }), admin, s, ask as never);
    expect(JSON.parse(ask.mock.calls[0]![1]!.body as string)).toEqual({
      action: "vault_press",
      token: T,
      yes,
    });
    expect(s.mock.calls.map((c) => c[0])).toEqual(["answerCallbackQuery", "deleteMessage"]);
    expect(s.mock.calls[1]![1]).toEqual({ chat_id: 7, message_id: 5 });
  }
  // Too old to delete: the buttons still go.
  const s = vi.fn(async (m: string) => ({ ok: m !== "deleteMessage" }) as never);
  await passwordsPress(cq(), admin, s, says("yes") as never);
  expect(s.mock.calls.map((c) => c[0])).toEqual([
    "answerCallbackQuery",
    "deleteMessage",
    "editMessageText",
  ]);
});
it("trusts nobody once a second person has Boss access", async () => {
  roles.push({ user_id: "u8", role: "boss" });
  try {
    for (const from of [7, 8]) {
      const ask = says("yes");
      await passwordsPress(cq({ from }), admin, send(), ask as never);
      expect(ask).not.toHaveBeenCalled();
    }
    expect(await bossChat(admin)).toBeNull();
  } finally {
    roles.pop();
  }
  // Both roles on the one account still count as one person.
  roles.push({ user_id: "u7", role: "boss" });
  expect(await bossChat(admin)).toBe(7);
  roles.pop();
});
it("listens to nobody else: other people, strangers, groups or a changed button", async () => {
  for (const x of [
    cq({ from: 8 }),
    cq({ from: 9 }),
    cq({ chat: -100 }),
    cq({ data: "vp:y:short" }),
  ]) {
    const ask = says("yes");
    await passwordsPress(x, admin, send(), ask as never);
    expect(ask).not.toHaveBeenCalled();
  }
});
it("keeps the buttons when the press didn't get through", async () => {
  const s = send();
  await passwordsPress(cq(), admin, s, says("yes", 500) as never);
  expect(s.mock.calls.map((c) => c[0])).toEqual(["answerCallbackQuery"]);
  expect(s.mock.calls[0]![1].text).toContain("Press it again");
});
