import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isBossUser } from "./boss-role";

// A signed-in member's own copier (the /copier page): what the Boss gave
// them, whether it's running, and their own pause. Only ever their own key
// (looked up by their account id); the token and the stick are never sent.

/** Whether this account is the Boss's (has_role boss). Never throws. */
async function isBoss(userId: string): Promise<boolean> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const data = await isBossUser(supabaseAdmin, userId);
    return data === true;
  } catch {
    return false;
  }
}

export const getMyCopier = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { myCopierFor, downloadUrl, tokenPass, copyBotLink } =
      await import("./copier-keys.server");
    const [copier, download, pass, telegram, boss] = await Promise.all([
      myCopierFor(supabaseAdmin, context.userId).catch(() => null),
      downloadUrl(supabaseAdmin).catch(() => null),
      tokenPass(supabaseAdmin).catch(() => null),
      copyBotLink(supabaseAdmin).catch(() => null),
      isBoss(context.userId),
    ]);
    return { copier, download, pass, telegram, boss };
  });

/**
 * The member's OG SIGNAL BOT token, made fresh and shown once, with their
 * config.ini filled in. The old token stops working (the expiry and the
 * machine lock carry over).
 */
export const getMyCopierToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { issueMyToken } = await import("./copier-keys.server");
    const { memberConfig } = await import("./copier-keys");
    // The Boss: always his own master token (copy.feedToken), which has no expiry and no device limit
    // (the Boss, 2026-12-04: "for boss which is me, allow me unlimited usage, unlimited devices, unlimited
    // everything"). Never anyone else's.
    if (await isBoss(context.userId)) {
      const { COPY_TOKEN_KEY } = await import("./mt5-account.server");
      const { data } = await supabaseAdmin
        .from("site_content")
        .select("value")
        .eq("key", COPY_TOKEN_KEY)
        .maybeSingle();
      const feed = String((data as { value?: string } | null)?.value ?? "");
      if (feed.length >= 24) return { ok: true as const, token: feed, config: memberConfig(feed) };
    }
    // Members: their own key, made fresh (the expiry and the one-PC, one-MT5-account lock carry over).
    const made = await issueMyToken(supabaseAdmin, context.userId).catch(() => null);
    if (made) return { ok: true as const, token: made.token, config: memberConfig(made.token) };
    return { ok: false as const };
  });

/** The OG SIGNAL BOT TOKEN while it's free: claimed straight onto the account (no card). */
export const claimFreeSignalToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { claimFreeToken } = await import("./copier-keys.server");
    return claimFreeToken(supabaseAdmin, context.userId).catch(() => ({
      ok: false,
      message: "Couldn't set it up. Try again in a minute.",
    }));
  });

export const setMyCopierPause = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ paused: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { setMyCopierPaused } = await import("./copier-keys.server");
    const copier = await setMyCopierPaused(supabaseAdmin, context.userId, data.paused).catch(
      () => null,
    );
    return { ok: !!copier, copier };
  });

/** The OG SIGNAL BOT asking to connect (copier-link.ts): what the member sees before pressing Connect. */
export const getCopierLinkRequest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ code: z.string().max(20) }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { viewLink } = await import("./copier-link.server");
    return viewLink(supabaseAdmin, context.userId, data.code);
  });

/** The member presses Connect: the bot showing this code links to their account. */
export const approveCopierLinkRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ code: z.string().max(20) }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { approveLink } = await import("./copier-link.server");
    return approveLink(supabaseAdmin, context.userId, data.code, await isBoss(context.userId));
  });

/**
 * The member's own bot settings from the Bot page (lot size, pairs, most trades open): the same settings as
 * the ⚙️ buttons in the Copy Trader B0T, saved on their key (the Boss, 2026-12-06).
 */
export const setMyCopierSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .union([
        z.object({ lotSize: z.enum(["small", "medium", "large"]).nullable() }),
        z.object({ pairs: z.enum(["all", "core"]) }),
        z.object({ maxOpen: z.union([z.literal(3), z.literal(6), z.literal(10)]).nullable() }),
      ])
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { setMyCopierSetting: save } = await import("./copier-keys.server");
    const copier = await save(supabaseAdmin, context.userId, data).catch(() => null);
    return { ok: !!copier, copier };
  });

/** The member's copy bot code to type into the bot's window (the Boss, 2026-12-06). Made fresh when needed. */
export const getMyConnectCode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { myConnectCode } = await import("./copier-link.server");
    return myConnectCode(supabaseAdmin, context.userId).catch(() => null);
  });

/** Replace the member's code with a fresh one (the "new code" button). */
export const refreshMyConnectCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { newConnectCode } = await import("./copier-link.server");
    return newConnectCode(supabaseAdmin, context.userId).catch(() => null);
  });
