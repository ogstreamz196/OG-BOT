// The one-time code in a "Connect Telegram" link: "t_" and 32 hex characters. The first 8 are the second it was made,
// so a link stops working after a day without keeping anything extra; the other 24 are random (96 bits).
import { randomBytes } from "crypto";

export const LINK_TOKEN_MS = 24 * 3_600_000;

export function newLinkToken(now = Date.now()): string {
  return `t_${Math.floor(now / 1000)
    .toString(16)
    .padStart(8, "0")}${randomBytes(12).toString("hex")}`;
}

/** False for one made over a day ago, and for the older kind that had no date in it. */
export function linkTokenFresh(token: string | null | undefined, now = Date.now()): boolean {
  const m = /^t_([0-9a-f]{8})[0-9a-f]{24}$/.exec(token ?? "");
  if (!m) return false;
  const age = now - parseInt(m[1], 16) * 1000;
  return age > -300_000 && age < LINK_TOKEN_MS;
}

/**
 * Links the chat, only if this code is still the account's current one. Two taps at once, or an unlink or a new link
 * while Telegram was being checked: the first wins and the rest are refused. Throws when it can't be saved.
 */
export async function consumeLinkToken(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  profileId: string,
  token: string,
  chat: { id: number; username: string | null },
): Promise<boolean> {
  const { data, error } = await admin
    .from("profiles")
    .update({
      telegram_chat_id: chat.id,
      telegram_username: chat.username,
      telegram_linked_at: new Date().toISOString(),
      telegram_link_token: null,
    })
    .eq("id", profileId)
    .eq("telegram_link_token", token)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length === 1;
}
