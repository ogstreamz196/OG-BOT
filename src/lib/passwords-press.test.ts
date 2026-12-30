import { expect, it, vi } from "vitest";
import { passwordsPress } from "./passwords-press.server";

const T = "t".repeat(43);
/** Person 7 is the Boss, 8 is another admin. */
const admin = {
  from: (t: string) => {
    const w: Record<string, unknown> = {};
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => ((w[k] = v), q),
      maybeSingle: async () => {
        if (t === "profiles")
          return {
            data: [7, 8].includes(w.telegram_chat_id as number)
              ? { id: `u${w.telegram_chat_id}` }
              : null,
          };
        return { data: w.user_id === "u7" && w.role === "boss" ? { role: "boss" } : null };
      },
    };
    return q;
  },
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

it("passes the Boss's press on, once, and takes the buttons away", async () => {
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
    expect(s.mock.calls.map((c) => c[0])).toEqual(["answerCallbackQuery", "editMessageText"]);
    expect(s.mock.calls[1]![1]).not.toHaveProperty("reply_markup");
  }
});
it("listens to nobody else: other admins, strangers, groups or a changed button", async () => {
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
