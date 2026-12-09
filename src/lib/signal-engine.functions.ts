import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// The Boss's controls for the OG SIGNAL ENGINE on his PC (signal-engine.server.ts).
async function bossAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The Boss's account has the admin role (no account has "boss"); either one is let in, like every other
  // Boss page.
  const [admin, boss] = await Promise.all([
    supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "boss" }),
  ]);
  if (admin.data !== true && boss.data !== true) throw new Error("Forbidden");
  return supabaseAdmin;
}

export const getEngineStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await bossAdmin(context.userId);
    const { engineState } = await import("./signal-engine.server");
    return engineState(admin);
  });

/** Shut down, restart, cancel, scan now or update: the PC picks it up within 10 seconds. */
export const sendEngineCmd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ cmd: z.enum(["shutdown", "restart", "cancel", "scan", "update"]) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const admin = await bossAdmin(context.userId);
    const { sendEngineOrder } = await import("./signal-engine.server");
    return sendEngineOrder(admin, data.cmd, "website");
  });

export const approveEngine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ code: z.string().max(20) }).parse(d))
  .handler(async ({ context, data }) => {
    const admin = await bossAdmin(context.userId);
    const { approveLink } = await import("./signal-engine.server");
    return { ok: await approveLink(admin, data.code) };
  });

export const setEngineStop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ stop: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const admin = await bossAdmin(context.userId);
    const { setEngineStopped } = await import("./signal-engine.server");
    await setEngineStopped(admin, data.stop);
    return { ok: true };
  });

export const unpairEngineFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await bossAdmin(context.userId);
    const { unpairEngine } = await import("./signal-engine.server");
    await unpairEngine(admin);
    return { ok: true };
  });

/** The one-time installer (no secrets in it). */
export const getEngineInstaller = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await bossAdmin(context.userId);
    const { INSTALL_BAT } = await import("./signal-engine-files");
    return { text: INSTALL_BAT.replace(/\n/g, "\r\n") };
  });
