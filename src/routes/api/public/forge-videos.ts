import { createFileRoute } from "@tanstack/react-router";

async function answer(request: Request) {
  const { answerForgeVideos } = await import("@/lib/forge-videos.server");
  return answerForgeVideos(
    request,
    async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin,
  );
}

// The members' insult videos, for OFFLINE FORGE to make (see src/lib/forge-videos.server.ts).
export const Route = createFileRoute("/api/public/forge-videos")({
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
