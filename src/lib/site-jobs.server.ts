import { schemaName } from "@/integrations/supabase/db-schema";

/**
 * The timed jobs Lovable's database used to start, run by the Intel's own site: song retries, sports reminders, ended
 * VIP roles, new-member alerts, and keeping the Telegram bots connected. (Signals have their own engine on the PC.) They start with the first visit to
 * ogbot.co.uk, so beta never sends anything and nobody has to switch them on.
 */
const LIVE = new Set(["ogbot.co.uk", "www.ogbot.co.uk"]);
const EVERY_MS = 5 * 60_000;
export type Ask = (path: string, token: string, body: unknown) => Promise<Response>;
let started = false;

/** Is this visit to the live address, on the Intel's copy? Pure + tested. */
export const isLive = (host: string | null, schema: string) => schema === "og_bot" && LIVE.has((host ?? "").toLowerCase().split(":")[0]!);

/** www goes to the main address, so a sign-in starts and ends in one place. Pages only: calls keep working on both. Pure + tested. */
export function fromWww(host: string | null, method: string, url: string): string | null {
  if ((host ?? "").toLowerCase().split(":")[0] !== "www.ogbot.co.uk" || (method !== "GET" && method !== "HEAD")) return null;
  const u = new URL(url);
  return u.pathname.startsWith("/api/") ? null : `https://ogbot.co.uk${u.pathname}${u.search}`;
}

/**
 * The Intel's site rebuilds on every merge, and the signal engine restarts itself when the site names a new version. The
 * owner: no engine restarts without asking. So this site never names one, unless ENGINE_UPDATES=on is in site.env.
 */
export const engineHeld = (schema: string, updates: string | undefined) => schema === "og_bot" && updates !== "on";

export function startSiteJobs(host: string | null, ask: Ask): boolean {
  if (started || !isLive(host, schemaName())) return false;
  started = true;
  let n = 0;
  const run = () => void siteJobs(ask, n++ % 12 === 0).catch((e: Error) => console.error("[site-jobs]", e.message));
  setTimeout(run, 30_000);
  setInterval(run, EVERY_MS);
  return true;
}

/** One round. One job that fails never holds up the others. */
export async function siteJobs(ask: Ask, hourly: boolean): Promise<string[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabaseAdmin as any;
  const { data: row, error } = await db.from("song_retry_scheduler").select("token").eq("singleton", true).maybeSingle();
  if (error || !row?.token) throw new Error("no scheduler token");
  const bad: string[] = [];
  const job = async (name: string, go: () => Promise<unknown>) => {
    try {
      await go();
    } catch (e) {
      bad.push(name);
      console.error(`[site-jobs] ${name}:`, (e as Error).message);
    }
  };
  const post = async (path: string, body: unknown = {}) => {
    const r = await ask(path, row.token, body);
    if (!r.ok) throw new Error(String(r.status));
  };
  await job("new members", async () => {
    // The database tells the site about a new member too; the alert is claimed once, so it's never sent twice.
    const since = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const { data, error: e } = await db.from("profiles").select("id").is("boss_notified_at", null).gt("created_at", since).limit(20);
    if (e) throw new Error(e.message);
    for (const p of data ?? []) await post("/api/public/new-user-alert", { user_id: p.id });
  });
  await job("reminders", () => post("/api/public/sports-guide-reminders"));
  await job("songs", () => post("/api/public/suno-retry"));
  await job("telegram", async () => {
    // Lovable signed the bot's messages with a key of its own; the first one refused here has it signed with ours.
    const { maybeKeepWebhooks } = await import("./webhook-keeper.server");
    const did = await maybeKeepWebhooks(db);
    if (did.includes("reconnected")) console.info(`[site-jobs] telegram: ${did}`);
    if (did === "failed" || did.includes("still down")) throw new Error(did);
  });
  await job("savage model", async () => {
    // The Intel's own Foul Mouth model stays in memory, its words already read.
    const { warmLocalFoul } = await import("./local-foul.server");
    if ((await warmLocalFoul()) === "no answer") throw new Error("the Intel's model didn't answer");
  });
  if (hourly)
    await job("vip", async () => {
      const { error: e } = await db.rpc("purge_expired_vip_roles");
      if (e) throw new Error(e.message);
    });
  return bad;
}
