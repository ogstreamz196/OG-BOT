import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isBossUser } from "./boss-role";

// The Boss's list of OGSTREAMZ apps allowed to take O.G CA$H (og-cash.server.ts). Keys are shown once.
async function bossAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const data = await isBossUser(supabaseAdmin, userId);
  if (data !== true) throw new Error("Forbidden");
  return supabaseAdmin;
}

export const listCashApps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await bossAdmin(context.userId);
    const { listApps } = await import("./og-cash.server");
    const { returnUrlOf } = await import("./og-cash");
    const apps = await listApps(admin);
    return Object.entries(apps).map(([id, a]) => ({
      id,
      name: a.name,
      dailyCap: a.dailyCap,
      createdAt: a.createdAt,
      returnUrl: returnUrlOf(id, a),
    }));
  });

export const makeCashAppKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().min(2).max(40),
        name: z.string().max(60),
        dailyCap: z.number().int().min(1).max(1_000_000).optional(),
        returnUrl: z.string().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const admin = await bossAdmin(context.userId);
    const { makeAppKey } = await import("./og-cash.server");
    return makeAppKey(admin, data.id, data.name, data.dailyCap, data.returnUrl);
  });

export const removeCashApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().min(2).max(40) }).parse(d))
  .handler(async ({ context, data }) => {
    const admin = await bossAdmin(context.userId);
    const { removeApp } = await import("./og-cash.server");
    await removeApp(admin, data.id);
    return { ok: true };
  });

/** The pay page: what the app is asking for, and the member's O.G CA$H. */
export const getCashPay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => d as Record<string, unknown>)
  .handler(async ({ context, data }) => {
    const { cleanPayRequest } = await import("./og-cash");
    const req = cleanPayRequest(data ?? {});
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { listApps } = await import("./og-cash.server");
    const app = req ? (await listApps(supabaseAdmin))[req.app] : undefined;
    const { data: p } = await supabaseAdmin
      .from("profiles")
      .select("coin_balance")
      .eq("id", context.userId)
      .maybeSingle();
    return {
      ok: !!(req && app),
      appName: app?.name ?? null,
      balance: Number((p as { coin_balance?: number } | null)?.coin_balance ?? 0),
    };
  });

export const payCashApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => d as Record<string, unknown>)
  .handler(async ({ context, data }) => {
    const claims = context.claims as { is_anonymous?: boolean } | undefined;
    if (claims?.is_anonymous) return { ok: false as const, reason: "sign_in" };
    const { cleanPayRequest } = await import("./og-cash");
    const req = cleanPayRequest(data ?? {});
    if (!req) return { ok: false as const, reason: "bad_request" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { payApp } = await import("./og-cash.server");
    return payApp(supabaseAdmin, context.userId, req);
  });
