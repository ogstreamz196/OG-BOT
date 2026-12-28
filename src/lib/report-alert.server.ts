import type { supabaseAdmin as admin } from "@/integrations/supabase/client.server";

type Admin = typeof admin;

async function deliver(supabaseAdmin: Admin, text: string) {
  try {
    const { data: roles } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .in("role", ["admin", "boss"] as never);
    const ids = [...new Set((roles ?? []).map((r: { user_id: string }) => r.user_id))];
    if (ids.length) {
      const { data: bosses } = await supabaseAdmin
        .from("profiles")
        .select("telegram_chat_id")
        .in("id", ids);
      const { telegramApi } = await import("@/lib/telegram-api.server");
      const chats = [...new Set((bosses ?? []).map((b) => b.telegram_chat_id).filter(Boolean))];
      const tell = (chat_id: unknown) =>
        telegramApi("sendMessage", { chat_id, text, parse_mode: "HTML" });
      const got = await Promise.all(
        chats.map(async (c) => (await tell(c))?.ok || (await tell(c))?.ok),
      );
      return got.some(Boolean);
    }
  } catch {
    console.error("report alert failed");
  }
  return false;
}

export async function alertReport(supabaseAdmin: Admin, reportId: string, text: string) {
  if (await deliver(supabaseAdmin, text)) return;
  // Before hub/13 is applied the report still stands and we log as before.
  try {
    const { error } = await supabaseAdmin
      .from("report_alerts" as never)
      .insert({ report_id: reportId, body: text } as never);
    if (!error) return;
  } catch {
    // The queue is unavailable.
  }
  console.error("report alert reached nobody");
}

export async function retryReportAlerts(db: Admin) {
  const queue = () => db.from("report_alerts" as never);
  const now = new Date().toISOString();
  const { data, error } = await queue()
    .select("id")
    .lte("available_at", now)
    .order("available_at")
    .limit(10);
  if (error) {
    if (!["PGRST205", "42P01"].includes(error.code)) throw error;
    return;
  }
  for (const { id } of (data ?? []) as { id: string }[]) {
    // Claim only if still due. If this worker stops, the next hourly run
    // can recover the row. Rotate failures behind other waiting reports.
    const until = new Date(Date.now() + 30 * 60_000).toISOString();
    const { data: claimed, error } = await queue()
      .update({ available_at: until } as never)
      .eq("id", id)
      .lte("available_at", now)
      .select("body");
    if (error) throw error;
    const row = claimed?.[0] as { body: string } | undefined;
    if (!row || !(await deliver(db, row.body))) continue;
    const { error: ackError } = await queue().delete().eq("id", id).eq("available_at", until);
    if (ackError) throw ackError;
  }
}
