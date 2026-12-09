import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanPath, safeName, type RfsResult } from "./remote-fs";
import { isBossUser } from "./boss-role";

// The member's dashboard driving remote files on their OWN bot: switch it on, browse any drive on their PC,
// pull a file to the phone, push one to the PC. Everything is scoped to the member's key; file bytes move
// through short-lived signed links to the hub's private bucket, never through here. The member's key must
// exist and be theirs. Paths are whole-machine (absolute, or "" for the drive list) — the bot runs on the
// member's own computer, so there's no base to jail to; we only keep control characters off the wire.

async function idFor(userId: string): Promise<{ admin: unknown; id: string } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const data = await isBossUser(supabaseAdmin, userId);
  if (data === true) return { admin: supabaseAdmin, id: "master" };
  const { keyIdOfUser } = await import("./copier-keys.server");
  const id = await keyIdOfUser(supabaseAdmin, userId).catch(() => null);
  return id ? { admin: supabaseAdmin, id } : null;
}

const cmdId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export const getRemoteStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { hasKey: false, enabled: false, ready: false };
    const { rfsEnabled, transitReady } = await import("./remote-fs.server");
    const enabled = await rfsEnabled(ctx.admin, ctx.id).catch(() => false);
    return { hasKey: true, enabled, ready: transitReady() };
  });

export const setRemoteEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ on: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const { setRfsEnabled } = await import("./remote-fs.server");
    await setRfsEnabled(ctx.admin, ctx.id, data.on);
    return { ok: true as const, enabled: data.on };
  });

/** Ask the bot to list a folder (or "" for the drive list); returns a command id to poll. */
export const remoteList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ path: z.string().max(4096) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const path = cleanPath(data.path);
    if (path === null) return { ok: false as const };
    const { enqueue } = await import("./remote-fs.server");
    const id = cmdId();
    await enqueue(ctx.admin, ctx.id, { id, op: "list", path });
    return { ok: true as const, cmdId: id };
  });

export const getRemoteResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ cmdId: z.string().max(40) }).parse(d))
  .handler(async ({ context, data }): Promise<{ result: RfsResult | null }> => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { result: null };
    const { readResult } = await import("./remote-fs.server");
    return { result: await readResult(ctx.admin, ctx.id, data.cmdId).catch(() => null) };
  });

export const remoteMkdir = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ path: z.string().max(4096), name: z.string().max(260) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const base = cleanPath(data.path);
    const name = safeName(data.name);
    if (!base || !name) return { ok: false as const };
    const { enqueue } = await import("./remote-fs.server");
    const id = cmdId();
    await enqueue(ctx.admin, ctx.id, { id, op: "mkdir", path: base, name });
    return { ok: true as const, cmdId: id };
  });

export const remoteDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ path: z.string().max(4096) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const path = cleanPath(data.path);
    if (!path) return { ok: false as const };
    const { enqueue } = await import("./remote-fs.server");
    const id = cmdId();
    await enqueue(ctx.admin, ctx.id, { id, op: "delete", path });
    return { ok: true as const, cmdId: id };
  });

export const remoteRename = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ path: z.string().max(4096), to: z.string().max(4096) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const path = cleanPath(data.path);
    const to = cleanPath(data.to);
    if (!path || !to) return { ok: false as const };
    const { enqueue } = await import("./remote-fs.server");
    const id = cmdId();
    await enqueue(ctx.admin, ctx.id, { id, op: "rename", path, to });
    return { ok: true as const, cmdId: id };
  });

/** Pull a file from the PC to the phone: the bot uploads it to a signed link, then we hand back a link to
 *  download it. Returns the command id to poll, and the transit token to fetch the link with. */
export const remotePull = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ path: z.string().max(4096) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const path = cleanPath(data.path);
    if (!path) return { ok: false as const };
    const { signedUpload, enqueue, transitToken } = await import("./remote-fs.server");
    const token = transitToken();
    const up = await signedUpload(ctx.id, token);
    if (!up) return { ok: false as const, reason: "transit" as const };
    const id = cmdId();
    await enqueue(ctx.admin, ctx.id, { id, op: "get", path, url: up.url });
    return { ok: true as const, cmdId: id, token };
  });

/** Once the bot has uploaded the pulled file, get a link the browser can download it from. */
export const remotePullLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ token: z.string().max(60) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const { signedDownload } = await import("./remote-fs.server");
    const url = await signedDownload(ctx.id, data.token);
    return url ? { ok: true as const, url } : { ok: false as const };
  });

/** Push a file from the phone to the PC — step 1: a link the browser uploads the file to. */
export const remotePushBegin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const { signedUpload, transitToken } = await import("./remote-fs.server");
    const token = transitToken();
    const up = await signedUpload(ctx.id, token);
    return up
      ? { ok: true as const, url: up.url, token }
      : { ok: false as const, reason: "transit" as const };
  });

/** Step 2: after the browser uploaded it, tell the bot to fetch it and write it into the folder. */
export const remotePushCommit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({ token: z.string().max(60), path: z.string().max(4096), name: z.string().max(260) })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const ctx = await idFor(context.userId);
    if (!ctx) return { ok: false as const };
    const base = cleanPath(data.path);
    const name = safeName(data.name);
    if (!base || !name) return { ok: false as const };
    const { signedDownload, enqueue } = await import("./remote-fs.server");
    const url = await signedDownload(ctx.id, data.token);
    if (!url) return { ok: false as const, reason: "transit" as const };
    const id = cmdId();
    await enqueue(ctx.admin, ctx.id, { id, op: "put", path: base, name, url });
    return { ok: true as const, cmdId: id };
  });
