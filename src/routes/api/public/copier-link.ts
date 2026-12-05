import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// The OG SIGNAL BOT connecting itself from the member's dashboard (copier-link.ts): a bot without a token
// asks for a code ("start"), then asks every few seconds until the member presses Connect ("poll"). Public:
// a code does nothing until a signed-in member connects it, and only the bot that holds the secret gets the
// token, once.
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    stick: z.string().max(120).optional(),
    host: z.string().max(120).optional(),
    account: z.string().max(40).optional(),
  }),
  z.object({
    action: z.literal("poll"),
    code: z.string().max(20),
    secret: z.string().max(100),
  }),
]);

const json = (b: unknown, status = 200) =>
  Response.json(b, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/copier-link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: z.infer<typeof Body>;
        try {
          body = Body.parse(await request.json());
        } catch {
          return json({ ok: false, reason: "bad_request" }, 400);
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const link = await import("@/lib/copier-link.server");
        try {
          if (body.action === "start") {
            const ip =
              request.headers.get("cf-connecting-ip") ??
              request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
              "unknown";
            const r = await link.startLink(supabaseAdmin, body, ip);
            return json(r, r.ok ? 200 : r.reason === "too_many" ? 429 : 503);
          }
          return json(await link.pollLink(supabaseAdmin, body.code, body.secret));
        } catch {
          return json({ ok: false, reason: "failed" }, 503);
        }
      },
    },
  },
});
