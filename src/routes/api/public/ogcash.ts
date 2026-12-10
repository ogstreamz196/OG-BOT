import { createFileRoute } from "@tanstack/react-router";

// O.G CA$H for other OGSTREAMZ apps (og-cash.server.ts). Server to server only: the app sends its own app key
// in the x-ogcash-key header (never from a browser). Actions: balance {user}, spend {user, amount, order_id}
// (idempotent on the app and order id), refund {order_id}, and claim {receipt, secret}
// for a receipt from the ogbot.co.uk/cash-pay page (once only).
const json = (b: unknown, status = 200) =>
  Response.json(b, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/ogcash")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = request.headers.get("x-ogcash-key")?.trim() ?? "";
        if (!key) return json({ ok: false, reason: "no_key" }, 401);
        const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
        if (!body) return json({ ok: false, reason: "bad_request" }, 400);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const cash = await import("@/lib/og-cash.server");
        try {
          const app = await cash.appOfKey(supabaseAdmin, key);
          if (!app) return json({ ok: false, reason: "bad_key" }, 401);
          if (body.action === "balance")
            return json(await cash.cashBalance(supabaseAdmin, body.user));
          if (body.action === "spend") return json(await cash.cashSpend(supabaseAdmin, app, body));
          if (body.action === "claim")
            return json(await cash.claimReceipt(supabaseAdmin, app, body));
          if (body.action === "refund")
            return json(await cash.cashRefund(supabaseAdmin, app, body));
          return json({ ok: false, reason: "bad_action" }, 400);
        } catch {
          return json({ ok: false, reason: "failed" }, 503);
        }
      },
    },
  },
});
