import { cached } from "./server-cache";

/**
 * People with full rights over the Telegram bots besides the Boss, by Telegram's permanent account number.
 * An @name can be given up and taken by someone else, so a name on its own never gives anything.
 */
export const BOT_ADMINS_KEY = "telegram.bot_admins";
export type BotAdmin = { telegramId: number; name: string; addedAt: string };

type Admin = any;

/** Only whole, positive account numbers count (groups are negative). Pure. */
export function readBotAdmins(value: unknown): BotAdmin[] {
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const telegramId = (r as { telegramId?: unknown } | null)?.telegramId;
    if (typeof telegramId !== "number" || !Number.isSafeInteger(telegramId) || telegramId <= 0)
      return [];
    const { name, addedAt } = r as { name?: unknown; addedAt?: unknown };
    return [{ telegramId, name: String(name ?? ""), addedAt: String(addedAt ?? "") }];
  });
}

/** The list itself. An unreadable list gives nobody any rights. */
export async function loadBotAdmins(admin: Admin): Promise<BotAdmin[]> {
  const { data, error } = await admin
    .from("site_content")
    .select("value")
    .eq("key", BOT_ADMINS_KEY)
    .maybeSingle();
  return error ? [] : readBotAdmins(data?.value);
}

/** Whether the Telegram account linked to this member is on the list. Never throws; any doubt is a no. */
export async function isBotAdmin(admin: Admin, userId: string): Promise<boolean> {
  try {
    const list = await cached(BOT_ADMINS_KEY, 15_000, () => loadBotAdmins(admin));
    if (!list.length) return false;
    const { data } = await admin
      .from("profiles")
      .select("telegram_chat_id")
      .eq("id", userId)
      .maybeSingle();
    const id = Number(data?.telegram_chat_id);
    return id > 0 && list.some((a) => a.telegramId === id);
  } catch {
    return false;
  }
}
