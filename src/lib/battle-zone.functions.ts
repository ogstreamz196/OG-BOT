// The Battle Zone calls a page may make. The work and every check is in battle-zone.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ZoneAction } from "./battle-zone.server";

const UUID = /^[0-9a-f-]{36}$/i;
const uuid = (v: unknown): string => {
  if (typeof v !== "string" || !UUID.test(v)) throw new Error("Invalid request");
  return v;
};
const load = async () => ({
  zone: await import("./battle-zone.server"),
  admin: (await import("@/integrations/supabase/client.server")).supabaseAdmin,
});
const whoIs = (c: { userId: string; claims: unknown }) => ({
  userId: c.userId,
  anonymous: (c.claims as { is_anonymous?: boolean }).is_anonymous === true,
});

export const getZone = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { zone, admin } = await load();
    return zone.zoneState(admin, whoIs(context));
  });

export const joinBattleZone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { name: string; agreed: boolean; targetOk: boolean }) => ({
    name: String(d?.name ?? "").slice(0, 60),
    agreed: d?.agreed === true,
    targetOk: d?.targetOk === true,
  }))
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    return zone.joinZone(admin, whoIs(context), data);
  });

export const postZoneLine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { content: string }) => ({ content: String(d?.content ?? "").slice(0, 2000) }))
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    return zone.postLine(admin, whoIs(context), data.content);
  });

/** id null: everything he knows about them. */
export const forgetZoneFacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string | null }) => ({ id: d?.id === null ? null : uuid(d?.id) }))
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    await zone.forgetFacts(admin, whoIs(context), data.id);
    return { ok: true as const };
  });

export const zoneTrackAbout = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { zone, admin } = await load();
    return zone.trackAbout(admin, whoIs(context));
  });

export const checkZoneTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { subjectName: string; words: string }) => ({
    subjectName: String(d?.subjectName ?? "").slice(0, 60),
    words: String(d?.words ?? "").slice(0, 6000),
  }))
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    return zone.checkTrack(admin, whoIs(context), data);
  });

export const reportZoneLine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { lineId: string; about: "line" | "player"; reason: string }) => ({
    lineId: uuid(d?.lineId),
    about: d?.about === "player" ? ("player" as const) : ("line" as const),
    reason: String(d?.reason ?? "").slice(0, 60),
  }))
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    await zone.reportLine(admin, whoIs(context), data);
    return { ok: true as const };
  });

export const listZoneBlocks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { zone, admin } = await load();
    return zone.zoneBlocks(admin, whoIs(context));
  });

export const setZoneBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { userId: string; on: boolean }) => ({
    userId: uuid(d?.userId),
    on: d?.on === true,
  }))
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    await zone.setZoneBlock(admin, whoIs(context), data.userId, data.on);
    return { ok: true as const };
  });

/** Staff only (checked in zoneReports): the report queue. null when the tables aren't in yet. */
export const listZoneReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { zone, admin } = await load();
    return zone.zoneReports(admin, context.userId);
  });

const ACTIONS: readonly ZoneAction[] = ["keep", "remove", "suspend", "ban"];

/** Staff only (checked in answerReport). */
export const answerZoneReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; action: ZoneAction }) => {
    if (!ACTIONS.includes(d?.action)) throw new Error("Invalid request");
    return { id: uuid(d?.id), action: d.action };
  })
  .handler(async ({ data, context }) => {
    const { zone, admin } = await load();
    await zone.answerReport(admin, context.userId, data.id, data.action);
    return { ok: true as const };
  });
