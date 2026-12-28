import { createFileRoute } from "@tanstack/react-router";

// Messages to the Boss through OG B0T's own Telegram bot (see src/lib/owner-message.server.ts).
export const Route = createFileRoute("/api/public/owner-message")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const [{ sendOwnerMessage }, { supabaseAdmin }, { telegramApi }] = await Promise.all([
          import("@/lib/owner-message.server"),
          import("@/integrations/supabase/client.server"),
          import("@/lib/telegram-api.server"),
        ]);
        return sendOwnerMessage(request, supabaseAdmin, telegramApi);
      },
    },
  },
});
