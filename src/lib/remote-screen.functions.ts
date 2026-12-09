import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseInputEvents } from "./remote-screen";
import { isBossUser } from "./boss-role";

// The member's dashboard viewing and driving their OWN bot's desktop: ask for a frame, fetch the frame's
// link, send taps/scrolls/typing. Scoped to the member's key; frame bytes move through short-lived signed
// links, never through here. There's no enable step — a frame is only taken when the dashboard asks.

async function idFor(userId: string): Promise<{ admin: unknown; id: string } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const data = await isBossUser(supabaseAdmin, userId);
  if (data === true) return { admin: supabaseAdmin, id: "master" };
  const { keyIdOfUser } = await import("./copier-keys.server");
  const id = await keyIdOfUser(supabaseAdmin, userId).catch(() => null);
  return id ? { admin: supabaseAdmin, id } : null;
}

const cmdId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export const getScreenStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { hasKey: false, ready: false };
    const { transitReady } = await import("./remote-fs.server");
    return { hasKey: true, ready: transitReady() };
  });

/** Ask the bot for one screenshot. Reuses one transit object for a viewing session (pass the token back each
 *  time) so frames don't pile up in the bucket; the bot overwrites it and the browser re-reads it fresh. */
export const requestFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ token: z.string().max(60).optional() }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const { signedUpload, transitToken } = await import("./remote-fs.server");
    const { enqueueScreen } = await import("./remote-screen.server");
    const token = data.token || transitToken();
    const up = await signedUpload(ctx.id, token);
    if (!up) return { ok: false as const, reason: "transit" as const };
    await enqueueScreen(ctx.admin, ctx.id, { id: cmdId(), op: "frame", url: up.url });
    return { ok: true as const, token };
  });

/** Get a link to a frame the bot has uploaded (null until it's there). */
export const fetchFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ token: z.string().max(60) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const { signedDownload } = await import("./remote-fs.server");
    const url = await signedDownload(ctx.id, data.token);
    return url ? { ok: true as const, url } : { ok: false as const };
  });

/** Send taps, scrolls and typing for the bot to carry out on the desktop. */
export const sendInput = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ events: z.array(z.unknown()).max(40) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const events = parseInputEvents(data.events);
    if (!events.length) return { ok: true as const };
    const { enqueueScreen } = await import("./remote-screen.server");
    await enqueueScreen(ctx.admin, ctx.id, { id: cmdId(), op: "input", events });
    return { ok: true as const };
  });
