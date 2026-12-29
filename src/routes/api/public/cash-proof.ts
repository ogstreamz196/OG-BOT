import { createFileRoute } from "@tanstack/react-router";

// The O.G CA$H ledger for the OG Apps manager's sealed copy (cash-proof.ts says what may leave). Read only, server to
// server: the hub sends an OGSTREAMZ hub admin key in x-hub-key, checked like gaffer-check. { after: last record id }.
const json = (b: unknown, status = 200) =>
  Response.json(b, { status, headers: { "cache-control": "no-store" } });
const PAGE = 1000;

export const Route = createFileRoute("/api/public/cash-proof")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env.OG_HUB_SERVICE_KEY ?? "";
        const given = request.headers.get("x-hub-key") ?? "";
        const { equalSecret } = await import("@/lib/telegram-fleet.server");
        const { isHubAdminKey } = await import("@/lib/hub-key-check.server");
        const hubUrl = process.env.OG_HUB_URL || "https://zqwngcndkxgxuwqyxihi.supabase.co";
        const allowed =
          (!!key && equalSecret(given, key)) || (!!given && (await isHubAdminKey(given, hubUrl)));
        if (!allowed) return json({ ok: false }, 401);
        const body = (await request.json().catch(() => null)) as { after?: unknown } | null;
        const { cleanCursor, memberHash, proofRow } = await import("@/lib/cash-proof");
        const after = cleanCursor(body?.after);
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const balances: { member: string; balance: string }[] = [];
          // Balances come with the first page only.
          for (let last = ""; !after; ) {
            let q = supabaseAdmin
              .from("profiles")
              .select("id, coin_balance")
              .order("id")
              .limit(PAGE);
            if (last) q = q.gt("id", last);
            const { data, error } = await q;
            if (error) throw error;
            for (const p of data)
              balances.push({ member: memberHash(p.id), balance: String(p.coin_balance ?? 0) });
            if (data.length < PAGE) break;
            last = data[data.length - 1].id;
          }
          let q = supabaseAdmin
            .from("coin_transactions")
            .select("id, user_id, amount, type, reference, created_at")
            .order("id")
            .limit(PAGE);
          if (after) q = q.gt("id", after);
          const { data, error } = await q;
          if (error) throw error;
          const next = data.length === PAGE ? data[data.length - 1].id : null;
          return json({ ok: true, rows: data.map(proofRow), balances, next });
        } catch {
          return json({ ok: false, reason: "failed" }, 503);
        }
      },
    },
  },
});
