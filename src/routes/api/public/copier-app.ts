import { createFileRoute } from "@tanstack/react-router";

// "Open OG Signals" in the OG SIGNAL BOT's zip lands here and goes on to the OG Signals app's Bot page:
// signals.ogbot.co.uk once that address answers, else the main site in OG Signals mode. So the shortcut in
// everyone's zip keeps working when the address changes.
export const Route = createFileRoute("/api/public/copier-app")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { signalsAppBase } = await import("@/lib/copier-link.server");
        const { SIGNALS_APP_FALLBACK, linkPageUrl, normaliseCode } =
          await import("@/lib/copier-link");
        const base = await signalsAppBase();
        const code = normaliseCode(new URL(request.url).searchParams.get("link"));
        const to = code
          ? linkPageUrl(base, code)
          : `${base}/copier${base === SIGNALS_APP_FALLBACK ? "?subapp=og-signals" : ""}`;
        return new Response(null, {
          status: 302,
          headers: { location: to, "cache-control": "no-store" },
        });
      },
    },
  },
});
