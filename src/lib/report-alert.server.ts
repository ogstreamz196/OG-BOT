import type { supabaseAdmin as admin } from "@/integrations/supabase/client.server";

type Admin = typeof admin;

export async function alertReport(supabaseAdmin: Admin, reportId: string, text: string) {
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
      if (got.some(Boolean)) return;
    }
  } catch {
    console.error("report alert failed");
  }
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
  const { data, error } = await queue().select("id").order("created_at").limit(10);
  if (error) {
    if (!["PGRST205", "42P01"].includes(error.code)) throw error;
    return;
  }
  for (const { id } of (data ?? []) as { id: string }[]) {
    // DELETE RETURNING gives only one worker the alert. A failed delivery
    // gets a fresh queue id, so an overlapping stale scan cannot take it.
    const { data: claimed, error } = await queue().delete().eq("id", id).select("report_id, body");
    if (error) throw error;
    const row = claimed?.[0] as { report_id: string; body: string } | undefined;
    if (row) await alertReport(db, row.report_id, row.body);
  }
}
