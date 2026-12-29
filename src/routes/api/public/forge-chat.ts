import { createFileRoute } from "@tanstack/react-router";

async function answer(request: Request) {
  const { answerForgeChat } = await import("@/lib/forge-chat.server");
  return answerForgeChat(
    request,
    async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin,
  );
}

// OG B0T himself, in the Boss's OG Messenger (see src/lib/forge-chat.server.ts).
export const Route = createFileRoute("/api/public/forge-chat")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        const { forgeHeaders } = await import("@/lib/forge-songs.server");
        return new Response(null, { status: 204, headers: forgeHeaders(request) });
      },
      GET: ({ request }) => answer(request),
      POST: ({ request }) => answer(request),
    },
  },
});
