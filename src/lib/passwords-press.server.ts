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

/**
 * The Boss's own Telegram. His account has `admin` (no account has `boss`), so either role counts, but only while one
 * person holds them: with a second one nobody is asked, rather than somebody else opening his passwords.
 */
export async function bossChat(admin: any): Promise<number | null> {
  const { data: roles } = await admin
    .from("user_roles")
    .select("user_id")
    .in("role", ["boss", "admin"]);
  const ids = [...new Set(((roles ?? []) as { user_id: string }[]).map((r) => r.user_id))];
  if (ids.length !== 1) return null;
  const { data: people } = await admin.from("profiles").select("telegram_chat_id").in("id", ids);
  return (people as { telegram_chat_id: number | null }[] | null)?.[0]?.telegram_chat_id ?? null;
}
/** Pressed by the Boss himself in his private chat, not in a group. */
async function isTheBoss(admin: any, cq: Press): Promise<boolean> {
  const who = cq.from?.id;
  return !!who && cq.message?.chat?.id === who && Number(await bossChat(admin)) === who;
}

export async function passwordsPress(cq: Press, admin: any, send: Send, ask: typeof fetch = fetch) {
  const m = PRESS.exec(cq.data ?? "");
  const answer = (text: string, show_alert = true) =>
    send("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert });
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
      ? "✅ Done"
      : state === "no"
        ? "🚫 Blocked. Not you? Change your Google password."
        : "Too late. Ask again in OG BOT Messenger.";
  await answer(text, state !== "yes");
  // The question goes from the chat; OG Messenger keeps the log (the Boss, 2026-12-30: "always short n clears log on
  // telegram"). Too old for Telegram to delete: at least its buttons go.
  const at = { chat_id: cq.message?.chat?.id, message_id: cq.message?.message_id };
  const gone = await send("deleteMessage", at).catch(() => null);
  if (!gone?.ok) await send("editMessageText", { ...at, text }).catch(() => null);
  return Response.json({ ok: true, state });
}
