import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

/**
 * A plain message to the Boss on Telegram from OG B0T (the Boss, 2026-12-26: "link it so i get updates on
 * my telegram about my listings"): Google Play releases, reviews and rejections. Only the database can call
 * it, with the scheduler's own token (the same as new-user-alert), or the Boss's paired OG SIGNAL ENGINE.
 */
export const Route = createFileRoute("/api/public/boss-alert")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const token = request.headers.get("x-ogbot-retry-token") ?? "";
        const { data: ok } = await supabaseAdmin.rpc("verify_song_retry_token", { p_token: token });
        if (!ok) {
          const engineKey = request.headers.get("x-og-engine-key");
          const { engineKeyOk } = await import("@/lib/signal-engine.server");
          if (!engineKey || !(await engineKeyOk(supabaseAdmin, engineKey)))
            return new Response("Forbidden", { status: 403 });
        }
        const parsed = z
          .object({ text: z.string().trim().min(1).max(3000) })
          .safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });

        const { data: roles } = await supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .in("role", ["admin", "boss"] as never);
        const ids = [...new Set((roles ?? []).map((r) => r.user_id))];
        const { data: bosses } = ids.length
          ? await supabaseAdmin.from("profiles").select("telegram_chat_id").in("id", ids)
          : { data: [] };
        const chats = [...new Set((bosses ?? []).map((b) => b.telegram_chat_id).filter(Boolean))];
        const { telegramApi } = await import("@/lib/telegram-api.server");
        const results = await Promise.all(
          chats.map((chat_id) => telegramApi("sendMessage", { chat_id, text: parsed.data.text })),
        );
        const sent = results.filter((r) => (r as { ok?: boolean } | null)?.ok).length;
        return Response.json({ ok: sent > 0, sent }, { status: sent ? 200 : 502 });
      },
    },
  },
});
