import { createFileRoute } from "@tanstack/react-router";

// The live stream page's data (src/lib/live-board.ts), public: no balance or money amounts, only %.
// Shared by everyone watching for 5 seconds, so a stream left open all day barely touches the server.
export const Route = createFileRoute("/api/public/live-board")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { cached } = await import("@/lib/server-cache");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { loadLiveBoard } = await import("@/lib/live-board.server");
          const board = await cached("live-board", 5_000, () => loadLiveBoard(supabaseAdmin));
          return Response.json(board, { headers: { "cache-control": "public, max-age=5" } });
        } catch (e) {
          console.warn("[live-board]", e);
          return Response.json({ error: "unavailable" }, { status: 503 });
        }
      },
    },
  },
});
