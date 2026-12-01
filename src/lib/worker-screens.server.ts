// The Copy Trader B0T's private chat stays tidy (the Boss, 2026-12-01: "delete previous message in og
// copy bot chat when new options are selected"). Each card the bot sends there is remembered; when the
// next option is tapped, the tap and the cards before it are deleted, so only the newest card shows.
// The message that carries the bottom keyboard is never remembered, so the keyboard stays. Never throws.

type Admin = any;
type Send = (
  id: string,
  method: string,
  body: Record<string, unknown>,
  key: string,
) => Promise<{
  ok: boolean;
  result?: unknown;
}>;

export const screenKey = (botId: string, chatId: number) => `worker.screens.${botId}.${chatId}`;
const MAX_REMEMBERED = 30;

/** The remembered message ids from a stored value. Pure. */
export function parseScreens(raw: string | null | undefined): number[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v)
      ? v.filter((n) => Number.isInteger(n) && n > 0).slice(-MAX_REMEMBERED)
      : [];
  } catch {
    return [];
  }
}

/** Whether a send is a card to clear later (not the one that sets the bottom keyboard). Pure. */
export function isTidyCard(method: string, body: Record<string, unknown>): boolean {
  if (method !== "sendMessage") return false;
  const markup = body.reply_markup as { keyboard?: unknown } | undefined;
  return !markup?.keyboard;
}

async function read(admin: Admin, key: string): Promise<number[]> {
  try {
    const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
    return parseScreens((data as { value?: string } | null)?.value);
  } catch {
    return [];
  }
}

async function write(admin: Admin, key: string, ids: number[]) {
  try {
    await admin
      .from("site_content")
      .upsert(
        {
          key,
          value: JSON.stringify(ids.slice(-MAX_REMEMBERED)),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" },
      );
  } catch {
    // tidying is a nice-to-have
  }
}

/** Deletes the tap and the cards sent before it. */
export async function clearScreens(
  admin: Admin,
  send: Send,
  botId: string,
  chatId: number,
  tapId: number | undefined,
  key: string,
) {
  const k = screenKey(botId, chatId);
  const ids = await read(admin, k);
  await write(admin, k, []);
  const all = tapId ? [...ids, tapId] : ids;
  await Promise.all(
    all.map((message_id) =>
      send(botId, "deleteMessage", { chat_id: chatId, message_id }, key).catch(() => null),
    ),
  );
}

/** A send that remembers each card it puts in this chat, for the next clear. */
export function tidySend(admin: Admin, send: Send, botId: string, chatId: number): Send {
  return async (id, method, body, key) => {
    const res = await send(id, method, body, key);
    const mid = (res.result as { message_id?: number } | undefined)?.message_id;
    if (res.ok && mid && body.chat_id === chatId && isTidyCard(method, body)) {
      const k = screenKey(botId, chatId);
      await write(admin, k, [...(await read(admin, k)), mid]);
    }
    return res;
  };
}
