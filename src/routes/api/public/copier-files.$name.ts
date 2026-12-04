import { createFileRoute } from "@tanstack/react-router";
import copier from "../../../../tools/mt5-copier/og_copier.py?raw";
import requirements from "../../../../tools/mt5-copier/requirements.txt?raw";
import { starterBat } from "@/lib/copier-starter";

// The OG SIGNAL BOT copier's files for members who bought a token (their
// /copier page links here), served straight from tools/mt5-copier so they
// always get the current version (the 2%/1% lot cap included). Public: the
// files hold no secret; the token on the member's page is the access.
const FILES: Record<string, { body: string; type: string }> = {
  "og_copier.py": { body: copier, type: "text/x-python; charset=utf-8" },
  "requirements.txt": { body: requirements, type: "text/plain; charset=utf-8" },
  // The one-click starter (copier-starter.ts, the Boss, 2026-12-04): installs Python and the packages if
  // they're missing, starts with Windows, runs the copier and restarts it if it stops.
  "start_og_signal_bot.bat": { body: starterBat(), type: "application/x-bat; charset=utf-8" },
};

export const Route = createFileRoute("/api/public/copier-files/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const file = FILES[params.name];
        if (!file) return new Response("Not found", { status: 404 });
        return new Response(file.body, {
          headers: {
            "content-type": file.type,
            "content-disposition": `attachment; filename="${params.name}"`,
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});
