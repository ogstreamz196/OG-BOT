import { createFileRoute } from "@tanstack/react-router";

async function answer(request: Request) {
  const { answerForgePictures } = await import("@/lib/og-picture.server");
  return answerForgePictures(
    request,
    async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin,
  );
}

// Pictures members asked OG B0T for, for OFFLINE FORGE to make (see src/lib/og-picture.server.ts).
export const Route = createFileRoute("/api/public/forge-pictures")({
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
