import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isTrackReportReason,
  reportHidesTrack,
  trackReportLabel,
  trackReportRow,
  type TrackReportReason,
} from "@/lib/track-report";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Report a track (track-report.ts). Someone else's report hides it from public view straight away (is_public off)
 * until the Boss reviews it; "block" also hides everything by that creator for the reporter. The Boss is told on
 * Telegram so it's dealt with inside 24 hours.
 */
export const reportTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { songId: string; reason: string; note?: string; block?: boolean }) => {
    if (!d || typeof d.songId !== "string" || !UUID.test(d.songId))
      throw new Error("Invalid track");
    if (!isTrackReportReason(d.reason)) throw new Error("Pick a reason");
    return {
      songId: d.songId,
      reason: d.reason as TrackReportReason,
      note: String(d.note ?? "").slice(0, 300),
      block: d.block === true,
    };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: song } = await supabaseAdmin
      .from("songs")
      .select("id, user_id, title, is_public")
      .eq("id", data.songId)
      .maybeSingle();
    if (!song) throw new Error("Track not found");
    const ownerId = (song as { user_id: string | null }).user_id;
    const { error } = await supabaseAdmin.from("community_reports" as never).upsert(
      {
        reporter_id: context.userId,
        message_id: song.id,
        reported_user_id: ownerId,
        reason: trackReportRow(data.reason, data.note),
      } as never,
      { onConflict: "reporter_id,message_id" } as never,
    );
    if (error) throw new Error("Couldn't send the report. Try again.");
    const hidden = reportHidesTrack(context.userId, ownerId);
    if (hidden && song.is_public)
      await supabaseAdmin.from("songs").update({ is_public: false }).eq("id", song.id);
    const blocked = data.block && hidden;
    if (blocked)
      await supabaseAdmin
        .from("community_blocks" as never)
        .upsert({ blocker_id: context.userId, blocked_id: ownerId } as never);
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
        const esc = (s: string) =>
          s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
        const text = [
          "<b>🚩 Track report</b>",
          `“${esc(String(song.title || "OG B0T track").slice(0, 120))}” (${song.id})`,
          `Reason: ${esc(trackReportLabel(data.reason))}${data.note ? ` · ${esc(data.note)}` : ""}`,
          hidden
            ? "Hidden from public until you review it. Remove it, or make it public again if it's fine, within 24h."
            : "Reported by its own maker (the AI output). Review within 24h.",
        ].join("\n");
        const { telegramApi } = await import("@/lib/telegram-api.server");
        const chats = [...new Set((bosses ?? []).map((b) => b.telegram_chat_id).filter(Boolean))];
        await Promise.all(
          chats.map((chat_id) => telegramApi("sendMessage", { chat_id, text, parse_mode: "HTML" })),
        );
      }
    } catch (e) {
      console.error("track report alert failed", e);
    }
    return { ok: true, hidden, blocked };
  });

/** Whether the signed-in viewer made this track or blocked its maker. */
export const trackViewerState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { songId: string }) => {
    if (!d || typeof d.songId !== "string" || !UUID.test(d.songId))
      throw new Error("Invalid track");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: song } = await supabaseAdmin
      .from("songs")
      .select("user_id")
      .eq("id", data.songId)
      .maybeSingle();
    const ownerId = (song as { user_id: string | null } | null)?.user_id ?? null;
    if (!ownerId) return { own: false, blocked: false };
    if (ownerId === context.userId) return { own: true, blocked: false };
    const { data: b } = await context.supabase
      .from("community_blocks" as never)
      .select("blocked_id")
      .eq("blocker_id", context.userId)
      .eq("blocked_id", ownerId)
      .maybeSingle();
    return { own: false, blocked: !!b };
  });

/** Unblock the maker of this track (the blocked notice's button). */
export const unblockTrackCreator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { songId: string }) => {
    if (!d || typeof d.songId !== "string" || !UUID.test(d.songId))
      throw new Error("Invalid track");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: song } = await supabaseAdmin
      .from("songs")
      .select("user_id")
      .eq("id", data.songId)
      .maybeSingle();
    const ownerId = (song as { user_id: string | null } | null)?.user_id;
    if (ownerId)
      await context.supabase
        .from("community_blocks" as never)
        .delete()
        .eq("blocker_id", context.userId)
        .eq("blocked_id", ownerId);
    return { ok: true };
  });
