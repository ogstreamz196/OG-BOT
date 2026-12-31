// A message to the Boss from OG B0T's own Telegram bot (the Boss, 2026-12-28: "let it come thru ogbot", "control center should be
// thru ogbot. codub is only for codub and squishy stuff"). Two services may ask: og-devices (new-device codes for the messenger)
// and og-apps (the Control Center). Each signs what it sends with its own key. It only ever goes to the Boss.
import { bossChat, PRESS } from "./passwords-press.server";
import type { TelegramReply } from "./telegram-api.server";

const FROM: Record<string, string> = {
  forge: "https://hukxeaewihywbkstkgyf.supabase.co/functions/v1/og-devices",
  control: "https://zqwngcndkxgxuwqyxihi.supabase.co/functions/v1/og-apps",
};
/** The same two answers as a page in the messenger: for the Intel's copy of the site, which Telegram doesn't send presses to. */
const ANSWER = /^https:\/\/offline\.ogbot\.co\.uk\/ok#[yn]\.[\w-]{43}$/;
type Send = (method: string, body: Record<string, unknown>) => Promise<TelegramReply | null>;
type Button = {
  text: string;
  url?: string;
  copy_text?: { text: string };
  callback_data?: string;
};

async function keyOf(from: string): Promise<JsonWebKey> {
  const r = await fetch(FROM[from]!, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"action":"pub"}',
    signal: AbortSignal.timeout(8_000),
  });
  if (!r.ok) throw new Error(`${from} key ${r.status}`);
  const { kty, crv, x, y } = (await r.json()) as JsonWebKey;
  return { kty, crv, x, y };
}

/** Buttons that open the Control Center, copy a prompt or (messenger only) say "It's me"; anything else is left out. */
function buttons(v: unknown, from: string): Button[][] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 8)
    .map((row: unknown) =>
      (Array.isArray(row) ? row : []).slice(0, 4).flatMap((b: Partial<Button> | null): Button[] => {
        if (typeof b?.text !== "string") return [];
        const text = b.text.slice(0, 60);
        if (typeof b.url === "string" && b.url.startsWith("https://apps.ogbot.co.uk/"))
          return [{ text, url: b.url }];
        if (from === "forge" && typeof b.url === "string" && ANSWER.test(b.url))
          return [{ text, url: b.url }];
        if (from === "forge" && typeof b.callback_data === "string" && PRESS.test(b.callback_data))
          return [{ text, callback_data: b.callback_data }];
        const copy = b.copy_text?.text;
        return typeof copy === "string" && copy.length <= 256
          ? [{ text, copy_text: { text: copy } }]
          : [];
      }),
    )
    .filter((row) => row.length > 0);
}

/** What to send when it's really from one of the two and fresh, or null. */
export async function readMessage(
  from: string,
  body: string,
  sig: string,
  key: (from: string) => Promise<JsonWebKey> = keyOf,
  now = Date.now(),
): Promise<{ text: string; keys: Button[][]; clear?: number[] } | null> {
  if (!Object.hasOwn(FROM, from) || body.length > 12_000 || !/^[\w-]{80,100}$/.test(sig))
    return null;
  const alg = { name: "ECDSA", namedCurve: "P-256" };
  const pub = await crypto.subtle.importKey("jwk", await key(from), alg, false, ["verify"]);
  const raw = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
  const good = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    pub,
    raw,
    new TextEncoder().encode(body),
  );
  if (!good) return null;
  const m = JSON.parse(body) as { text?: unknown; keys?: unknown; at?: unknown; clear?: unknown };
  if (typeof m.at !== "number" || Math.abs(now - m.at) > 120_000) return null;
  // The messenger takes its own old questions away again, by the numbers it was given when it sent them.
  if (from === "forge" && Array.isArray(m.clear)) {
    const clear = m.clear.filter((n): n is number => Number.isSafeInteger(n) && n > 0).slice(0, 50);
    return clear.length ? { text: "", keys: [], clear } : null;
  }
  if (typeof m.text !== "string" || !m.text.trim()) return null;
  return { text: m.text.slice(0, 3900), keys: buttons(m.keys, from) };
}

async function bossChats(admin: any): Promise<number[]> {
  const { data: roles } = await admin
    .from("user_roles")
    .select("user_id")
    .in("role", ["boss", "admin"]);
  const ids = [...new Set(((roles ?? []) as { user_id: string }[]).map((r) => r.user_id))];
  if (!ids.length) return [];
  const { data: people } = await admin.from("profiles").select("telegram_chat_id").in("id", ids);
  const all = ((people ?? []) as { telegram_chat_id: number | null }[]).map(
    (p) => p.telegram_chat_id,
  );
  return [...new Set(all.filter((c): c is number => !!c))];
}

export async function sendOwnerMessage(request: Request, admin: any, send: Send, key = keyOf) {
  const no = (status: number) => Response.json({ ok: false }, { status });
  try {
    const h = request.headers;
    const body = await request.text();
    const m = await readMessage(h.get("x-from") ?? "", body, h.get("x-sig") ?? "", key);
    if (!m) return no(403);
    if (m.clear) {
      const chat_id = await bossChat(admin);
      if (!chat_id) return no(503);
      // Telegram skips the ones that are gone. When it can't be reached, the messenger asks again.
      const got = await send("deleteMessages", { chat_id, message_ids: m.clear });
      return got ? Response.json({ ok: true }) : no(502);
    }
    // Only the Boss may say "It's me", so only the Boss is asked.
    const chats = m.keys.flat().some((k) => k.callback_data || ANSWER.test(k.url ?? ""))
      ? [await bossChat(admin)].filter(Boolean)
      : await bossChats(admin);
    if (!chats.length) return no(503);
    const got = await Promise.all(
      chats.map((chat_id) =>
        send("sendMessage", {
          chat_id,
          text: m.text,
          link_preview_options: { is_disabled: true },
          ...(m.keys.length ? { reply_markup: { inline_keyboard: m.keys } } : {}),
        }),
      ),
    );
    if (!got.some((r) => r?.ok)) return no(502);
    // Its number, so the messenger can take it away later. Only when it went to the Boss alone.
    const id = (got[0]?.result as { message_id?: number } | undefined)?.message_id;
    const alone = chats.length === 1 && chats[0] === (await bossChat(admin));
    return Response.json({ ok: true, ...(id && alone ? { id } : {}) });
  } catch (e) {
    console.error("[owner-message]", (e as Error).message);
    return no(500);
  }
}
