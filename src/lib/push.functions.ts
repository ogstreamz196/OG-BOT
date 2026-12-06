// The member's notification switches on the Bot page: the public key to subscribe with, saving and removing
// this device, and the switches (kept in the hub with each device).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { prefsFrom, type PushPrefs } from "./push";

export const getPushSetup = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ publicKey: string | null; devices: number; prefs: PushPrefs }> => {
    const { pushCall } = await import("./push.server");
    const [key, status] = await Promise.all([
      pushCall<{ publicKey?: string }>({ action: "key" }),
      pushCall<{ devices?: number; prefs?: unknown }>({ action: "status", user_id: context.userId }),
    ]);
    return {
      publicKey: key?.publicKey ?? null,
      devices: status?.devices ?? 0,
      prefs: prefsFrom(status?.prefs),
    };
  });

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

export const savePushDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown): { subscription: Sub; prefs: PushPrefs } => {
    const v = d as { subscription?: Sub; prefs?: unknown } | null;
    const s = v?.subscription;
    if (!s || typeof s.endpoint !== "string" || !s.keys?.p256dh || !s.keys?.auth)
      throw new Error("Bad subscription");
    return {
      subscription: { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } },
      prefs: prefsFrom(v?.prefs),
    };
  })
  .handler(async ({ context, data }) => {
    const { pushCall } = await import("./push.server");
    const r = await pushCall<{ ok?: boolean }>({
      action: "subscribe",
      user_id: context.userId,
      subscription: data.subscription,
      prefs: data.prefs,
    });
    return { ok: !!r?.ok };
  });

export const removePushDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown): { endpoint: string } => ({
    endpoint: String((d as { endpoint?: unknown } | null)?.endpoint ?? "").slice(0, 1000),
  }))
  .handler(async ({ data }) => {
    const { pushCall } = await import("./push.server");
    const r = await pushCall<{ ok?: boolean }>({ action: "unsubscribe", endpoint: data.endpoint });
    return { ok: !!r?.ok };
  });

export const setPushPrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown): { prefs: PushPrefs } => ({
    prefs: prefsFrom((d as { prefs?: unknown } | null)?.prefs),
  }))
  .handler(async ({ context, data }) => {
    const { pushCall } = await import("./push.server");
    const r = await pushCall<{ ok?: boolean }>({ action: "prefs", user_id: context.userId, prefs: data.prefs });
    return { ok: !!r?.ok };
  });
