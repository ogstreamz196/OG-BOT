import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// The OG SIGNAL BOT connecting with the code the member typed (the Boss, 2026-12-06: the website shows the
// code, the bot asks for it). The member reads the code on the OG Signals app and types it into the bot's
// window; the bot sends it here and gets its token once, bound to that member's key. Public: a code does
// nothing unless a signed-in member made it, and the token it returns still carries that member's access.
const Body = z.object({
  code: z.string().max(20),
  stick: z.string().max(120).optional(),
  host: z.string().max(120).optional(),
  account: z.string().max(40).optional(),
});

const json = (b: unknown, status = 200) =>
  Response.json(b, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/copier-connect")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: z.infer<typeof Body>;
        try {
          body = Body.parse(await request.json());
        } catch {
          return json({ ok: false, reason: "bad_request", message: "Bad request." }, 400);
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { redeemConnectCode } = await import("@/lib/copier-link.server");
        const r = await redeemConnectCode(supabaseAdmin, body.code, body).catch(() => ({
          ok: false as const,
          reason: "failed" as const,
          message: "Couldn't connect just now.",
        }));
        const status = r.ok
          ? 200
          : r.reason === "no_access"
            ? 403
            : r.reason === "failed"
              ? 503
              : 400;
        return json(r, status);
      },
    },
  },
});
