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

/** One try, no queue: Battle Zone keeps its own (chaseZoneReports). True when someone got it. */
export const tellStaffNow = deliver;

const LEASE_MS = 30 * 60_000;

/**
 * Tells staff about a new report. The alert is queued before it's sent and only leaves the queue once delivered, so a
 * failed send, or a server stopped half way, is picked up by the hourly retry. Its half-hour lease keeps that retry away
 * from a send still in progress. If the queue can't be reached, the alert is still sent straight away.
 */
export async function alertReport(supabaseAdmin: Admin, reportId: string, text: string) {
  const queue = () => supabaseAdmin.from("report_alerts" as never);
  const save = async () => {
    try {
      const available_at = new Date(Date.now() + LEASE_MS).toISOString();
      const row = { report_id: reportId, body: text, available_at };
      return !(await queue().insert(row as never)).error;
    } catch {
      return false;
    }
  };
  const queued = await save();
  if (await deliver(supabaseAdmin, text)) {
    if (!queued) return;
    try {
      const { error } = await queue().delete().eq("report_id", reportId);
      if (!error) return;
    } catch {
      // Logged below.
    }
    console.error("report alert sent but still queued");
    return;
  }
  // The send can take a while, so a queue that was briefly unavailable may be back.
  if (queued || (await save())) return;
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
    const until = new Date(Date.now() + LEASE_MS).toISOString();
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
