/**
 * Leaving Lovable (2026-12-25): which database schema the site's tables are in. On Lovable Cloud (today) they're
 * `public`; on Cloudflare against the OGSTREAMZ hub they're `og_bot` (set DB_SCHEMA / VITE_DB_SCHEMA=og_bot).
 * Every createClient passes `db: dbSchema()` so one setting moves the whole site.
 */
export function schemaName(): "public" {
  const fromVite = typeof import.meta !== "undefined" ? (import.meta.env?.VITE_DB_SCHEMA as string | undefined) : undefined;
  const fromServer = typeof process !== "undefined" ? process.env?.DB_SCHEMA : undefined;
  const s = (fromVite || fromServer || "public").trim();
  return (/^[a-z_][a-z0-9_]{0,40}$/.test(s) ? s : "public") as "public";
}

export const dbSchema = () => ({ schema: schemaName() });
