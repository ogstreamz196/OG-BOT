import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// The Boss's list of OGSTREAMZ apps allowed to take O.G CA$H (og-cash.server.ts). Keys are shown once.
async function bossAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "boss" });
  if (data !== true) throw new Error("Forbidden");
  return supabaseAdmin;
}

export const listCashApps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await bossAdmin(context.userId);
    const { listApps } = await import("./og-cash.server");
    const apps = await listApps(admin);
    return Object.entries(apps).map(([id, a]) => ({
      id,
      name: a.name,
      dailyCap: a.dailyCap,
      createdAt: a.createdAt,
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
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const admin = await bossAdmin(context.userId);
    const { makeAppKey } = await import("./og-cash.server");
    return makeAppKey(admin, data.id, data.name, data.dailyCap);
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
