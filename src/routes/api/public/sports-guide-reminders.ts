import { createFileRoute } from "@tanstack/react-router";
import { mapPool } from "@/lib/map-pool";

/** Telegram chat ids for these members, in one query. */
async function telegramChatIds(userIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return new Map();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, telegram_chat_id")
    .in("id", ids);
  if (error) throw new Error("couldn't read who to remind");
  return new Map(
    (data ?? [])
      .filter((p) => p.telegram_chat_id != null)
      .map((p) => [p.id as string, Number(p.telegram_chat_id)]),
  );
}

export const Route = createFileRoute("/api/public/sports-guide-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const token = request.headers.get("x-ogbot-retry-token") ?? "";
        const { data: ok } = await supabaseAdmin.rpc("verify_song_retry_token", { p_token: token });
        if (!ok) return new Response("Forbidden", { status: 403 });

        const { sendTelegramText } = await import("@/lib/sports-guide.server");
        const { data: due } = await supabaseAdmin
          .from("sports_guide_reminders")
          .select("id, user_id, post:sports_guide_posts(raw_text, event_time, telegram_message_id)")
          .is("sent_at", null)
          .lte("remind_at", new Date().toISOString())
          .limit(100);
        let sent = 0;
        const dueRows = due ?? [];
        // Read before they're claimed: a claimed reminder never comes back, so a failed read would lose them all.
        const chatIds = await telegramChatIds(dueRows.map((r) => r.user_id as string)).catch(
          (e) => {
            console.error("[sports-guide] reminders wait for the next run:", (e as Error).message);
            return null;
          },
        );
        if (dueRows.length && chatIds) {
          // Claim them all in one go so overlapping runs never double-send.
          const { data: claimed } = await supabaseAdmin
            .from("sports_guide_reminders")
            .update({ sent_at: new Date().toISOString() })
            .in(
              "id",
              dueRows.map((r) => r.id),
            )
            .is("sent_at", null)
            .select("id");
          const claimedIds = new Set((claimed ?? []).map((c: { id: string }) => c.id));
          const mine = dueRows.filter((r) => claimedIds.has(r.id));
          const esc = (s: string) =>
            s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          const results = await mapPool(mine, 10, async (r) => {
            const chatId = chatIds.get(r.user_id as string);
            const post = r.post as unknown as {
              raw_text: string;
              event_time: string | null;
            } | null;
            if (!chatId || !post) return false;
            const snippet = esc(
              post.raw_text.split("\n").filter(Boolean).slice(0, 4).join("\n").slice(0, 400),
            );
            return sendTelegramText(
              chatId,
              `🔔 <b>Match alert</b>${post.event_time ? ` · kick-off ${post.event_time}` : ""}\n\n${snippet}\n\n<a href="https://www.ogbot.co.uk/sports">Open Sports Guide</a>`,
            );
          });
          sent = results.filter(Boolean).length;
        }
        const { sweepDeletedSportsGuidePosts } = await import("@/lib/sports-guide.server");
        const removed = await sweepDeletedSportsGuidePosts().catch((e) => {
          console.error("[sports-guide] delete sweep failed", e);
          return 0;
        });
        // Self-destruct due OG Bot Telegram messages (Vault 1h, others ~48h).
        let expired = 0;
        try {
          const { data: dueMsgs } = await supabaseAdmin
            .from("telegram_ephemeral_messages" as never)
            .select("id, chat_id, message_id")
            .lte("delete_at", new Date().toISOString())
            .limit(200);
          const rows = (dueMsgs ?? []) as unknown as {
            id: string;
            chat_id: number;
            message_id: number;
          }[];
          // Same transport as the bot itself, so this works on either token setup.
          const { telegramApi } = await import("@/lib/telegram-api.server");
          await mapPool(rows, 10, (m) =>
            telegramApi("deleteMessage", { chat_id: m.chat_id, message_id: m.message_id }),
          );
          // Drop the rows either way — already-cleared or too-old messages can't be deleted.
          if (rows.length) {
            await supabaseAdmin
              .from("telegram_ephemeral_messages" as never)
              .delete()
              .in(
                "id" as never,
                rows.map((m) => m.id),
              );
          }
          expired = rows.length;
        } catch (e) {
          console.error("[tg] ephemeral sweep failed", e);
        }
        // PRO ending: the member and the Boss, weekly from 1 month out plus the last day, once each.
        let vipReminded = 0;
        try {
          const { remindProEnding } = await import("@/lib/pro-ending.server");
          vipReminded = await remindProEnding(supabaseAdmin);
        } catch (e) {
          console.error("[vip] expiry reminders failed", e);
        }
        // Hourly housekeeping for failed Battle Zone alerts and overdue videos.
        const { cached } = await import("@/lib/server-cache");
        await cached("report-alerts", 3_600_000, async () => {
          const { retryReportAlerts } = await import("@/lib/report-alert.server");
          await retryReportAlerts(supabaseAdmin);
        }).catch(() => console.error("[reports] retry failed"));
        const videos = await cached("video-housekeeping", 3_600_000, async () => {
          const v = await import("@/lib/insult-video.server");
          return {
            ended: await v.endOverdue(supabaseAdmin),
            cleared: await v.finishForgetting(supabaseAdmin),
          };
        }).catch((e) => {
          console.error("[videos] housekeeping failed", e);
          return null;
        });
        // The Boss's music videos: a track that finished meanwhile goes to his Forge.
        const films = await (async () => {
          const f = await import("@/lib/forge-film.server");
          return f.tendFilms(supabaseAdmin, await f.ordersFolder());
        })().catch((e) => {
          console.error("[films] not handed over yet", (e as Error).message);
          return null;
        });
        return Response.json({ ok: true, sent, removed, expired, vipReminded, videos, films });
      },
    },
  },
});
