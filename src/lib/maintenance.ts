/**
 * "Under maintenance" for one part of the site while the rest keeps running (owner, 2026-12-31). The owner switches a part off
 * in OG Messenger: Apps, Systems. The list comes from the one shared address (og-messenger: hub/module-switches).
 * Never here: signals, copy trading, sign-in, Home, the policy pages, and coming back from a payment.
 */
const FROM = "https://hukxeaewihywbkstkgyf.supabase.co/rest/v1/rpc/modules_off?p_app=og-bot";
const KEY = "sb_publishable_bODYUbyzyXONVaERogULBw_-_6nfdrq"; // publishable: it can only read this list
const KEEP = 60_000;
const WAIT = 3000;

/** The parts of the map (shared-notes: map.py show og-bot) and their pages. */
const PARTS: [string, RegExp][] = [
  ["music", /^\/(admin\/music|library|styles|track)(\/|$)/],
  ["videos", /^\/videos(\/|$)/],
  ["chat", /^\/(admin\/og-persona|community|messenger)(\/|$)/],
  ["sports", /^\/(sports|sports-guide)(\/|$)/],
  ["cash", /^\/(admin\/(coin-audit|coins|store)|purchase-history|store)(\/|$)|^\/buy-coins\/?$/],
  ["referrals", /^\/(admin\/referrals-audit|referrals)(\/|$)/],
  ["admin", /^\/(admin\/(api-keys|audit|debug-context|health|onboarding|route-map|system|user-settings|users|users-pro|webhooks)|developer|portals|portal)(\/|$)|^\/admin\/?$/],
  ["profile", /^\/(profile|settings)(\/|$)/],
];

/** The part a page belongs to. None: the page always answers. */
export const partOf = (path: string) => PARTS.find(([, page]) => page.test(path))?.[0];

/** Asks at most once a minute. No answer, a slow one or an odd one: everything runs. */
export function switches(get: typeof fetch = (...a) => fetch(...a), now = Date.now) {
  let until = 0;
  let list: Promise<string[]> = Promise.resolve([]);
  return () => {
    if (now() >= until) {
      until = now() + KEEP;
      list = (async () => {
        try {
          const r = await get(FROM, { headers: { apikey: KEY }, signal: AbortSignal.timeout(WAIT) });
          const d: unknown = r.ok ? await r.json() : null;
          return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string") : [];
        } catch {
          return [];
        }
      })();
    }
    return list;
  };
}
export const readOff = switches();

/** Pages outside the signed-in frame: the root route shows their note, the frame shows the others inside its own menu. */
export const outside = (path: string) => /^\/(styles|track|sports-guide|portal)(\/|$)/.test(path);
