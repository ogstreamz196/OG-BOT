import { createFileRoute } from "@tanstack/react-router";

// The owner's own songs for OFFLINE FORGE's music videos (see src/lib/forge-songs.server.ts).
export const Route = createFileRoute("/api/public/forge-songs")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        const { forgeHeaders } = await import("@/lib/forge-songs.server");
        return new Response(null, { status: 204, headers: forgeHeaders(request) });
      },
      GET: async ({ request }) => {
        const { answerForgeSongs } = await import("@/lib/forge-songs.server");
        return answerForgeSongs(request);
      },
    },
  },
});
