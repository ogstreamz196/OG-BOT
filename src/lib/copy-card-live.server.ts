// The Boss's Copy Trader B0T card, kept up to date by itself (the Boss, 2026-12-11: "Show a live counter of profit or
// loss per trade taken from each strategy. Keep it updated"). The newest card he opened or tapped is remembered
// (site_content copy.card.live) and the watch route re-edits it about once a minute with the live balance, the
// per-strategy counter and the open trades. It runs on the PC engine with the rest of the watch (the cloud only when
// the PC is quiet), skips an edit when nothing changed, and stops 24 hours after the card was last opened or tapped
// (opening or tapping it starts it again). A missing key or bot just does nothing.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;

export const LIVE_CARD_KEY = "copy.card.live";
/** How often the card is re-drawn, how long after a tap it waits, and when it stops. */
export const LIVE_CARD_EVERY_MS = 60_000;
const QUIET_AFTER_TAP_MS = 20_000;
export const LIVE_CARD_FOR_MS = 24 * 3_600_000;

export type LiveCardRef = { bot: string; chat: number; msg: number; at: string };

type Memo = { ran: number; shown: string };
const memo = (): Memo => {
  const g = globalThis as { __ogLiveCard?: Memo };
  return (g.__ogLiveCard ??= { ran: 0, shown: "" });
};

/** Whether the card is due a re-draw now. Pure. */
export function liveCardDue(ref: LiveCardRef | null, lastRun: number, now: number): string | null {
  if (!ref) return "no card";
  const at = Date.parse(ref.at);
  if (!Number.isFinite(at) || now - at > LIVE_CARD_FOR_MS) return "card not used for a day";
  if (now - at < QUIET_AFTER_TAP_MS) return "just used";
  if (now - lastRun < LIVE_CARD_EVERY_MS - 2_000) return "not yet";
  return null;
}

/** Remember the card just sent or tapped, so it's the one kept up to date. Never throws. */
export async function rememberCopyCard(
  admin: Admin,
  ref: Omit<LiveCardRef, "at">,
  now = Date.now(),
): Promise<void> {
  try {
    const value: LiveCardRef = { ...ref, at: new Date(now).toISOString() };
    await admin
      .from("site_content")
      .upsert(
        { key: LIVE_CARD_KEY, value: JSON.stringify(value), updated_at: value.at },
        { onConflict: "key" },
      );
    memo().shown = "";
  } catch {
    /* the card just isn't refreshed */
  }
}

async function readRef(admin: Admin): Promise<LiveCardRef | null> {
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", LIVE_CARD_KEY)
    .maybeSingle();
  try {
    const v = JSON.parse((data as { value?: string } | null)?.value ?? "null");
    return v && v.bot && Number(v.chat) && Number(v.msg) ? (v as LiveCardRef) : null;
  } catch {
    return null;
  }
}

/** One re-draw of the Boss's card, when it's due. Returns what happened. */
export async function refreshCopyCard(admin: Admin, now = Date.now()): Promise<string> {
  const m = memo();
  if (now - m.ran < LIVE_CARD_EVERY_MS - 2_000) return "not yet";
  const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
  if (!key) return "no telegram key";
  try {
    const ref = await readRef(admin);
    const why = liveCardDue(ref, m.ran, now);
    if (why) return why;
    m.ran = now;
    // Signals off with nothing live: nothing on it moves, so no redraw and no balance reads (signals-off.ts). It
    // keeps the last balance shown; opening the card or tapping a button still draws it fresh.
    if (await (await import("./signals-off.server")).pricesAreQuiet()) return "signals off";
    const { mainCard } = await import("./copy-settings-bot.server");
    const panel = await mainCard(admin);
    const shown = JSON.stringify([panel.text, panel.reply_markup]);
    if (shown === m.shown) return "unchanged";
    const f = await import("./telegram-fleet.server");
    const r = await f.fleetApi(
      ref!.bot,
      "editMessageText",
      {
        chat_id: ref!.chat,
        message_id: ref!.msg,
        text: panel.text,
        reply_markup: panel.reply_markup,
      },
      key,
    );
    const desc = String((r as { description?: string }).description ?? "");
    if (r.ok || /not modified/i.test(desc)) {
      m.shown = shown;
      return "updated";
    }
    return `failed: ${desc.slice(0, 80) || "telegram"}`;
  } catch (e) {
    return `failed: ${(e as Error).message}`;
  }
}
