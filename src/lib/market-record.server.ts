// Reads and writes the per-market, per-session records (market-record.ts). Server only. Never throws.
import {
  OVERRIDES_KEY,
  overrideKey,
  parseRecords,
  recordsCard,
  RECORDS_KEY,
  verdictMap,
  type Records,
  type SessionId,
  type Verdict,
} from "./market-record";

type Admin = any;
let cache: { exp: number; value: Records | null } | null = null;

/** The PC's latest records (cached a minute), or null when missing or stale. */
export async function loadRecords(): Promise<Records | null> {
  if (cache && cache.exp > Date.now()) return cache.value;
  let value: Records | null = null;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("site_content")
      .select("key, value")
      .in("key", [RECORDS_KEY, OVERRIDES_KEY]);
    const rows = (data ?? []) as { key: string; value: string }[];
    value = parseRecords(rows.find((r) => r.key === RECORDS_KEY)?.value ?? null);
    if (value)
      value = {
        ...value,
        overrides: parseOverrides(rows.find((r) => r.key === OVERRIDES_KEY)?.value),
      };
  } catch {
    value = null;
  }
  cache = { exp: Date.now() + 60_000, value };
  return value;
}

function parseOverrides(v: unknown): Record<string, "on" | "off"> {
  try {
    const o = (typeof v === "string" ? JSON.parse(v) : v) as Record<string, unknown> | null;
    return Object.fromEntries(
      Object.entries(o ?? {}).filter(([, x]) => x === "on" || x === "off"),
    ) as Record<string, "on" | "off">;
  } catch {
    return {};
  }
}

async function readKey(admin: Admin, key: string): Promise<string | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  return (data as { value?: string } | null)?.value ?? null;
}
async function writeKey(admin: Admin, key: string, value: unknown) {
  await admin
    .from("site_content")
    .upsert(
      { key, value: JSON.stringify(value), updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
}

/** The Boss's call from the report: allow, stop, or back to automatic. */
export async function setOverride(
  admin: Admin,
  market: string,
  session: SessionId,
  kind: "on" | "off" | "auto",
): Promise<void> {
  const o = parseOverrides(await readKey(admin, OVERRIDES_KEY));
  const k = overrideKey(market, session);
  if (kind === "auto") delete o[k];
  else o[k] = kind;
  await writeKey(admin, OVERRIDES_KEY, o);
  cache = null;
}

const PREV_KEY = "signals.records.prev";
const SENT_KEY = "signals.records.sent";
/** The Boss switched the 08:00 records card off (2026-12-10). */
export const DAILY_RECORDS_CARD_OFF = true;

/** The records card for Telegram (text + buttons). */
export async function recordsPanel(admin: Admin) {
  cache = null;
  const recs = await loadRecords();
  let prev: Record<string, Verdict> | null = null;
  try {
    prev = JSON.parse((await readKey(admin, PREV_KEY)) ?? "null")?.verdicts ?? null;
  } catch {
    prev = null;
  }
  const card = recordsCard(recs, prev);
  return { text: card.text, reply_markup: { inline_keyboard: card.buttons } };
}

/**
 * Once a day from 08:00 UK the Copy Trader B0T sends the Boss the records card (signal plan step 8).
 * Run by the PC engine after each refresh. Never throws.
 */
export async function maybeSendDailyRecords(admin: Admin, now = Date.now()): Promise<string> {
  // Off (the Boss, 2026-12-10: "Why is my copy Trade bot sending me random market info? I dont care about it so
  // dont send it"). The records still run and still switch markets on and off; only the 08:00 card is gone.
  if (DAILY_RECORDS_CARD_OFF) return "off: the Boss doesn't want the daily card";
  try {
    const uk = new Date(now).toLocaleString("en-GB", { timeZone: "Europe/London", hour12: false });
    const [date, time] = uk.split(", ");
    if (Number(time.slice(0, 2)) < 8) return "before 08:00";
    if ((await readKey(admin, SENT_KEY)) === JSON.stringify(date)) return "sent today";
    const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
    if (!key) return "no telegram key";
    const { data: bot } = await admin
      .from("telegram_worker_bots")
      .select("id")
      .eq("role", "copy")
      .eq("enabled", true)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!bot?.id) return "no copy bot";
    const { data: roles } = await admin
      .from("user_roles")
      .select("user_id")
      .in("role", ["admin", "boss"]);
    const ids = [...new Set(((roles ?? []) as { user_id: string }[]).map((r) => r.user_id))];
    const { data: profiles } = ids.length
      ? await admin.from("profiles").select("telegram_chat_id").in("id", ids)
      : { data: [] };
    const chats = [
      ...new Set(
        ((profiles ?? []) as { telegram_chat_id: number | null }[])
          .map((p) => p.telegram_chat_id)
          .filter((c): c is number => !!c),
      ),
    ];
    if (!chats.length) return "no Boss chat";
    await writeKey(admin, SENT_KEY, date);
    const panel = await recordsPanel(admin);
    const f = await import("./telegram-fleet.server");
    for (const chat_id of chats)
      await f.fleetApi(
        bot.id,
        "sendMessage",
        { chat_id, text: panel.text, reply_markup: panel.reply_markup },
        key,
      );
    const recs = await loadRecords();
    if (recs) await writeKey(admin, PREV_KEY, { at: recs.at, verdicts: verdictMap(recs) });
    return `sent to ${chats.length}`;
  } catch (e) {
    return `failed: ${(e as Error).message}`;
  }
}

export async function saveRecords(admin: Admin, recs: Records): Promise<void> {
  await admin
    .from("site_content")
    .upsert(
      { key: RECORDS_KEY, value: JSON.stringify(recs), updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  cache = { exp: Date.now() + 60_000, value: recs };
}
