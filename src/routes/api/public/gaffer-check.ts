import { createFileRoute } from "@tanstack/react-router";

// For OG B0T's workers that run in other OGSTREAMZ apps (EXTERNAL_WORKERS, e.g. the
// CoDUB alerts bot): is OG B0T, the Gaffer, in this Telegram group? Server to server
// only: the caller sends an OGSTREAMZ hub admin key in x-hub-key (OG_HUB_SERVICE_KEY, or the
// hub functions' service-role key, confirmed with the hub by isHubAdminKey). Answers
// { present: true | false | null }; null means Telegram couldn't say, so the worker stays.
// Reads the group register first (managedGroup heals itself); only an unknown group asks
// Telegram (gafferInChat).
const json = (b: unknown, status = 200) =>
  Response.json(b, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/gaffer-check")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env.OG_HUB_SERVICE_KEY ?? "";
        const given = request.headers.get("x-hub-key") ?? "";
        const { equalSecret } = await import("@/lib/telegram-fleet.server");
        const { isHubAdminKey } = await import("@/lib/hub-key-check.server");
        const hubUrl = process.env.OG_HUB_URL || "https://zqwngcndkxgxuwqyxihi.supabase.co";
        const allowed =
          (!!key && equalSecret(given, key)) || (!!given && (await isHubAdminKey(given, hubUrl)));
        if (!allowed) return json({ ok: false }, 401);
        const body = (await request.json().catch(() => null)) as { chat_id?: unknown } | null;
        const chatId = Number(body?.chat_id);
        if (!Number.isSafeInteger(chatId) || chatId >= 0) return json({ ok: false }, 400);
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { managedGroup, gafferInChat } = await import("@/lib/telegram-worker.server");
          const g = await managedGroup(supabaseAdmin, chatId);
          const present = g ? g.og_bot_present : await gafferInChat(chatId);
          return json({ ok: true, present });
        } catch {
          return json({ ok: true, present: null });
        }
      },
    },
  },
});
