import { createHash } from "node:crypto";

// Is this a working admin key for the OGSTREAMZ hub? Used by server-to-server routes that other
// OGSTREAMZ apps call (e.g. /api/public/gaffer-check from the CoDUB alerts bot). The hub's own
// functions hold its service-role key, which differs from the new-style key OG B0T keeps as
// OG_HUB_SERVICE_KEY, so a key that isn't ours is checked with the hub itself: only an admin key
// may list the hub's users. Good answers are remembered for five minutes (by hash, never the key).
const OK_FOR_MS = 5 * 60 * 1000;
const known = new Map<string, number>();

export async function isHubAdminKey(
  key: string,
  hubUrl: string,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
): Promise<boolean> {
  if (key.length < 20 || key.length > 2000) return false;
  const id = createHash("sha256").update(key).digest("hex");
  const until = known.get(id);
  if (until && until > now) return true;
  try {
    const res = await fetcher(`${hubUrl.replace(/\/+$/, "")}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    if (known.size > 20) known.clear();
    known.set(id, now + OK_FOR_MS);
    return true;
  } catch {
    return false;
  }
}
