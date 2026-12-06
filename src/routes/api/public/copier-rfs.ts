import { createFileRoute } from "@tanstack/react-router";

// Where a member's OG SIGNAL BOT posts back the result of a remote-files command it ran (remote-fs):
// a folder listing, or an ok/error for a pull/push/mkdir/delete/rename. Same token as the copy feed
// (x-copy-token), so a result can only ever land under the bot's own key. Nothing is executed here.
// POST { result: RfsResult }. The bot moves file bytes through the signed links it was given, not here.

export const Route = createFileRoute("/api/public/copier-rfs")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { copyAccess } = await import("@/lib/copier-keys.server");
        const who = await copyAccess(supabaseAdmin, request);
        if (!who) return new Response("Forbidden", { status: 403 });
        if (who.kind === "user" && who.access.status === "refused")
          return new Response("Forbidden", { status: 403 });
        let id: string | null = null;
        if (who.kind === "master") id = "master";
        else if (who.access.status !== "refused") id = who.access.key.id;
        if (!id) return new Response("Forbidden", { status: 403 });
        const { rfsEnabled, putResult } = await import("@/lib/remote-fs.server");
        if (!(await rfsEnabled(supabaseAdmin, id).catch(() => false)))
          return Response.json(
            { ok: false },
            { status: 403, headers: { "cache-control": "no-store" } },
          );
        const body = (await request.json().catch(() => null)) as { result?: unknown } | null;
        const { parseResult } = await import("@/lib/remote-fs");
        const result = parseResult(body?.result);
        if (!result) return Response.json({ ok: false }, { status: 400 });
        await putResult(supabaseAdmin, id, result).catch(() => undefined);
        return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
      },
    },
  },
});
