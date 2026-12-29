// Sends the PRO ending reminders (pro-ending.ts says who and what): the member, and every Boss. Runs from the
// 5-minute sports-guide-reminders job. vip_expiry_reminders holds what was sent, so each goes out once.
import {
  REMIND_DAYS,
  bossText,
  memberText,
  proEnding,
  reminderStep,
  type EndingSub,
  type VipRole,
} from "./pro-ending";
import { mapPool } from "./map-pool";
import { escapeTelegramHtml as esc, telegramApi } from "./telegram-api.server";

type Profile = {
  id: string;
  display_name: string | null;
  telegram_username: string | null;
  telegram_chat_id: number | null;
};

export async function remindProEnding(admin: any, now = Date.now()): Promise<number> {
  const until = new Date(now + REMIND_DAYS * 86_400_000).toISOString();
  const from = new Date(now).toISOString();
  const [dated, ending] = await Promise.all([
    admin
      .from("user_roles")
      .select("user_id, expires_at")
      .eq("role", "vip")
      .gt("expires_at", from)
      .lte("expires_at", until)
      .limit(200),
    admin
      .from("subscriptions")
      .select("user_id")
      .eq("environment", "live")
      .eq("cancel_at_period_end", true)
      .gt("current_period_end", from)
      .lte("current_period_end", until)
      .limit(200),
  ]);
  if (dated.error || ending.error) throw dated.error ?? ending.error;
  const subIds = [...new Set((ending.data as { user_id: string }[]).map((s) => s.user_id))];
  let roles = dated.data as VipRole[];
  let subs: EndingSub[] = [];
  if (subIds.length) {
    // All their plans, so someone who bought a new one isn't told PRO is ending.
    const [r, s] = await Promise.all([
      admin
        .from("user_roles")
        .select("user_id, expires_at")
        .eq("role", "vip")
        .is("expires_at", null)
        .in("user_id", subIds),
      admin
        .from("subscriptions")
        .select("user_id, status, cancel_at_period_end, current_period_end")
        .eq("environment", "live")
        .in("user_id", subIds),
    ]);
    if (r.error || s.error) throw r.error ?? s.error;
    roles = [...roles, ...(r.data as VipRole[])];
    subs = s.data as EndingSub[];
  }
  const list = proEnding(roles, subs, now);
  if (!list.length) return 0;

  const { data: bossRows, error: bossError } = await admin
    .from("user_roles")
    .select("user_id")
    .in("role", ["admin", "boss"]);
  if (bossError) throw bossError;
  const bossIds = [...new Set((bossRows as { user_id: string }[]).map((b) => b.user_id))];
  const { data: people, error: peopleError } = await admin
    .from("profiles")
    .select("id, display_name, telegram_username, telegram_chat_id")
    .in("id", [...new Set([...list.map((e) => e.userId), ...bossIds])]);
  if (peopleError) throw peopleError;
  const who = new Map((people as Profile[]).map((p) => [p.id, p]));
  const bossChats = [
    ...new Set(bossIds.map((id) => who.get(id)?.telegram_chat_id).filter((c) => c != null)),
  ] as number[];

  // The insert is the claim: its key is unique, so overlapping runs never send twice.
  const claim = async (userId: string, endsAt: string, kind: string) =>
    !(
      await admin
        .from("vip_expiry_reminders")
        .insert({ user_id: userId, expires_at: endsAt, kind })
    ).error;
  const send = async (chat_id: number, text: string, buttons?: { text: string; url: string }[][]) =>
    !!(
      await telegramApi("sendMessage", {
        chat_id,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
      })
    )?.ok;

  const sent = await mapPool(list, 5, async (e) => {
    const p = who.get(e.userId);
    const { kind, when } = reminderStep(e.endsAt, now);
    let n = 0;
    if (p?.telegram_chat_id && (await claim(e.userId, e.endsAt, kind)))
      n += (await send(Number(p.telegram_chat_id), memberText(when))) ? 1 : 0;
    if (bossChats.length && (await claim(e.userId, e.endsAt, `boss_${kind}`))) {
      const buttons = [
        [{ text: "👑 Renew for them", url: `https://www.ogbot.co.uk/admin/users/${e.userId}` }],
      ];
      if (p?.telegram_username)
        buttons.push([
          { text: `💬 Chat with @${p.telegram_username}`, url: `https://t.me/${p.telegram_username}` },
        ]);
      const text = bossText({
        name: esc(p?.display_name || p?.telegram_username || "a member"),
        when,
        endsAt: e.endsAt,
        linked: p?.telegram_chat_id != null,
      });
      for (const chat of bossChats) n += (await send(chat, text, buttons)) ? 1 : 0;
    }
    return n;
  });
  return sent.reduce((a, b) => a + b, 0);
}
