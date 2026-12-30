// "It's me" / "Not me" under a question from the Boss's own messenger (the Boss, 2026-12-30: "allow me to press its me button on
// telegram which lets me in"). The question comes through owner-message; the press goes back to the messenger's sign-in service.
import type { TelegramReply } from "./telegram-api.server";

const SERVICE = "https://hukxeaewihywbkstkgyf.supabase.co/functions/v1/og-devices";
/** The one-time token is only ever in these two buttons. */
export const PRESS = /^vp:([yn]):([\w-]{43})$/;
type Press = {
  id: string;
  data?: string;
  from?: { id?: number };
  message?: { chat?: { id?: number }; message_id?: number };
};
type Send = (method: string, body: Record<string, unknown>) => Promise<TelegramReply | null>;

/** The Boss's own Telegram, in the private chat: not another admin, and not in a group. */
async function isTheBoss(admin: any, cq: Press): Promise<boolean> {
  const who = cq.from?.id;
  if (!who || cq.message?.chat?.id !== who) return false;
  const { data: person } = await admin
    .from("profiles")
    .select("id")
    .eq("telegram_chat_id", who)
    .maybeSingle();
  if (!person?.id) return false;
  const { data: role } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", person.id)
    .eq("role", "boss")
    .maybeSingle();
  return role?.role === "boss";
}

export async function passwordsPress(cq: Press, admin: any, send: Send, ask: typeof fetch = fetch) {
  const m = PRESS.exec(cq.data ?? "");
  const answer = (text: string) =>
    send("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: true });
  if (!m || !(await isTheBoss(admin, cq))) {
    await answer("Boss only.");
    return Response.json({ ok: true, ignored: true });
  }
  let state: string | undefined;
  try {
    const r = await ask(SERVICE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "vault_press", token: m[2], yes: m[1] === "y" }),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) state = ((await r.json()) as { state?: string }).state;
  } catch (e) {
    console.error("[passwords-press]", (e as Error).message);
  }
  if (!state) {
    await answer("That didn't get through. Press it again.");
    return Response.json({ ok: true, sent: false });
  }
  const text =
    state === "yes"
      ? "✅ It was you. Your passwords are opening."
      : state === "no"
        ? "🚫 Blocked. Your passwords stay locked. If you didn't ask, change your Google password."
        : "That question has run out. Ask again in OG BOT Messenger.";
  await answer(text);
  // The buttons are used up, so they go. The answer stays as a record.
  await send("editMessageText", {
    chat_id: cq.message?.chat?.id,
    message_id: cq.message?.message_id,
    text,
  }).catch(() => null);
  return Response.json({ ok: true, state });
}
