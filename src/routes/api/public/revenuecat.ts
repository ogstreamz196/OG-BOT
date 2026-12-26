import { createFileRoute } from "@tanstack/react-router";

/**
 * RevenueCat's webhook: a purchase, renewal, cancellation or refund in the phone apps. It only says who
 * to check: RevenueCat itself is asked what they bought, so a forged call can't grant anything.
 * RevenueCat → Integrations → Webhooks: this address, with REVENUECAT_WEBHOOK_AUTH as the
 * Authorization header. Until that's set it refuses every call, and the app's own check does the work.
 */
export const Route = createFileRoute("/api/public/revenuecat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env.REVENUECAT_WEBHOOK_AUTH?.trim();
        if (!expected || request.headers.get("authorization") !== expected)
          return new Response("Forbidden", { status: 403 });
        const body = (await request.json().catch(() => null)) as {
          event?: Record<string, unknown>;
        } | null;
        const e = body?.event;
        if (!e) return new Response("Bad request", { status: 400 });
        const { MEMBER_ID, syncStorePurchasesFor } = await import("@/lib/store-purchases.server");
        const ids = [
          e.app_user_id,
          e.original_app_user_id,
          e.aliases,
          e.transferred_from,
          e.transferred_to,
        ]
          .flat()
          .filter((v): v is string => typeof v === "string" && MEMBER_ID.test(v));
        try {
          for (const id of [...new Set(ids)].slice(0, 10)) await syncStorePurchasesFor(id);
        } catch (err) {
          console.error("revenuecat webhook failed", err);
          return new Response("Try again", { status: 500 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
