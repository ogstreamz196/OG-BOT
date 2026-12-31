import { createFileRoute } from "@tanstack/react-router";

async function answer(request: Request) {
  const { answerSiteKeys } = await import("@/lib/site-keys.server");
  return answerSiteKeys(request);
}

// The Boss's own keys, sent from OG Messenger to the site on the Intel (see src/lib/site-keys.server.ts).
export const Route = createFileRoute("/api/public/site-keys")({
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
