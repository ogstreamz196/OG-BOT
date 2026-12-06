// Unlinking Telegram from an OG B0T account (the Boss, 2026-12-06: "allow me to unlink telegram via menu
// inside ogbot so I can connect a different account"). Clears the link on the profile only: nothing else
// is deleted, and linking again (Connect Telegram on the site, then START) works as before.

type Admin = any;

const CLEARED = {
  telegram_chat_id: null,
  telegram_username: null,
  telegram_linked_at: null,
  telegram_link_token: null,
};

/** Unlinks whichever account this Telegram chat is linked to. True when one was unlinked. */
export async function unlinkTelegramChat(admin: Admin, chatId: number): Promise<boolean> {
  const { data, error } = await admin
    .from("profiles")
    .update(CLEARED)
    .eq("telegram_chat_id", chatId)
    .select("id");
  return !error && Array.isArray(data) && data.length > 0;
}

/** Unlinks the signed-in member's own Telegram (website). */
export async function unlinkTelegramUser(admin: Admin, userId: string): Promise<boolean> {
  const { error } = await admin.from("profiles").update(CLEARED).eq("id", userId);
  return !error;
}

export const UNLINK_CONFIRM_TEXT =
  "🔓 <b>Unlink Telegram?</b>\nThis Telegram stops being linked to your OG B0T account. Nothing else changes, and you can link this or another account any time from Settings on ogbot.co.uk.";
