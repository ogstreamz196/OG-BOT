// Gives OG Bot read access to the Sports Guide feed when a user asks about
// fixtures, fights, kick-off times or which TV channel is showing an event.
import { SPORT_CATEGORIES } from "./sports-guide-parse";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
type Admin = SupabaseClient<Database>;

// Only clear sports words: everyday ones (play, game, watch, card, what time)
// used to hijack normal chat into Sports Guide listings.
const SPORTS_INTENT_RE =
  /\b(sports? guide|fixtures?|kick[\s-]?off|fight night|grand prix|f1|ufc|boxing|mma|wwe|darts|tennis|cricket|nba|nfl|football|soccer|premier league|champions league|ucl|epl|la ?liga|serie a|bundesliga|sky sports|tnt sports|dazn|bt sport|where can i watch|what channel)\b/i;

const STOP = new Set(
  "the a an and or of to in on at for is are was be what when where which who how time today tonight tomorrow game match fixture fixtures channel channels watch playing play sport sports show showing can i me my you u it its any there this that with vs versus kick off live tv on bro mate pls please".split(
    " ",
  ),
);

export function detectSportsIntent(text: string | null | undefined): boolean {
  return !!text && SPORTS_INTENT_RE.test(text);
}

function keywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s'-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP.has(w)),
    ),
  ).slice(0, 8);
}

const fmtDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

const SPORTS_LOCKED_PROMPT = `SPORTS GUIDE LOCKED — HARD RULE: This user has NOT unlocked the OG Sports Guide and is not PRO. Do NOT give ANY fixtures, kick-off times, dates, channels, broadcasters or Telegram links — not from the guide, not from memory, not from web sources. Do not mention or link any Telegram channel/group. Instead, in full OG B0T voice (cheeky British banter, cuss them for being tight), tell them:
1. The OG Sports Guide is locked — unlock it in the Store for just 10 O.G CA$H, or go PRO and it's included free (PRO includes it during the 15-day free trial too).
2. No O.G CA$H? Earn it with the app's earn methods (referrals/inviting mates via their OG code, Battle Zone rewards, the Earn page), or stop being tight and just buy some — 5 O.G CA$H is only 99p at https://www.ogbot.co.uk/buy-coins.
3. Once unlocked, the full live match centre is at https://www.ogbot.co.uk/sports and you'll answer every fixture question.
Keep it short and punchy.`;

// Warm per-instance caches so repeat questions skip the DB parse / web search.
type Listing = ReturnType<typeof import("./sports-listing").parseListing>;
type Fixture = Listing["fixtures"][number];
let listingCache: { at: number; value: Listing[] } | null = null;
let listingInflight: Promise<Listing[]> | null = null;
const webCache = new Map<string, { value: string; exp: number }>();

// The feed posts around 100 listings a day (one per broadcaster, long ones
// split over several posts), so read by days, not a fixed number of posts:
// a count cut off the EPL/EFL posts a day or two after they went up.
const FEED_DAYS = 3;
const FEED_MAX_POSTS = 600;

async function loadListingsCached(admin: Admin): Promise<Listing[]> {
  if (listingCache && Date.now() - listingCache.at < 60_000) return listingCache.value;
  if (listingInflight) return listingInflight;
  listingInflight = (async () => {
    const { parseListing, dedupe } = await import("./sports-listing");
    const { data } = await admin
      .from("sports_guide_posts")
      .select("id, raw_text, posted_at, telegram_message_id")
      .gte("posted_at", new Date(Date.now() - FEED_DAYS * 86_400_000).toISOString())
      .order("posted_at", { ascending: false })
      .limit(FEED_MAX_POSTS);
    const value = dedupe(data ?? []).map(parseListing);
    listingCache = { at: Date.now(), value };
    return value;
  })().finally(() => {
    listingInflight = null;
  });
  return listingInflight;
}

/** Each fixture once, dropping ones that started over 3 hours ago (undated ones stay). */
function currentFixtures(fixtures: Fixture[]): Fixture[] {
  const cutoff = Date.now() - 3 * 3_600_000;
  const seen = new Set<string>();
  return fixtures.filter(
    (f) => (!f.at || f.at.getTime() > cutoff) && !seen.has(f.raw) && !!seen.add(f.raw),
  );
}

/** Returns a prompt block, or "" when the message isn't about sport.
 * Always checks the parsed feed for team/event names, so "when does Swansea
 * play next" works even without sporty words. */
export async function buildSportsGuideContext(
  admin: Admin,
  userId: string,
  text: string,
): Promise<string> {
  if (!text?.trim()) return "";
  const words = keywords(text);
  if (!detectSportsIntent(text) && !words.length) return "";

  const uniq = currentFixtures((await loadListingsCached(admin)).flatMap((l) => l.fixtures));

  const score = (f: (typeof uniq)[number]) => {
    const hay = `${f.event} ${f.channel}`.toLowerCase();
    return words.filter((w) => hay.includes(w)).length;
  };
  const hits = words.length
    ? uniq
        .filter((f) => score(f) > 0)
        .sort((a, b) => score(b) - score(a) || (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))
    : [];

  // Not a sports question and nothing in the feed matches — stay out of the way.
  if (!detectSportsIntent(text) && !hits.length) return "";

  const { data: access } = await admin.rpc("has_sports_guide_access", { _user: userId });
  if (!access) return SPORTS_LOCKED_PROMPT;

  const now = fmtDay(new Date().toISOString());
  const pool = hits.length
    ? hits
    : uniq.filter((f) => f.at).sort((a, b) => a.at!.getTime() - b.at!.getTime());
  const list = pool
    .slice(0, 40)
    .map(
      (f) =>
        `• ${f.at ? fmtDay(f.at.toISOString()) + " UK" : "time not listed"} — ${f.event} — 📺 ${f.channel}`,
    );

  // Not in the guide? Check the web so OG Bot still knows about future events.
  let web: string | null = null;
  if (!hits.length && words.length) {
    const { getLiveResearchContext } = await import("./ai-endpoint.server");
    const q = `${text} next fixture date kick-off time UK TV channel`;
    const key = q.toLowerCase().replace(/\s+/g, " ").trim();
    const hit = webCache.get(key);
    if (hit && hit.exp > Date.now()) web = hit.value;
    else {
      // Cap the web lookup so a slow search never stalls the reply.
      web = await Promise.race([
        getLiveResearchContext(q).catch(() => null),
        new Promise<null>((r) => setTimeout(() => r(null), 6000)),
      ]);
      if (web) webCache.set(key, { value: web, exp: Date.now() + 30 * 60_000 });
    }
  }
  const webBlock = web
    ? `\n\nWEB RESULTS (not in the Sports Guide — use these to answer; say it's not in the guide yet, give date, UK time and UK TV channel if found, and never invent anything not stated here):\n${web.slice(0, 4000)}`
    : "";

  if (!list.length) {
    return `SPORTS GUIDE (current UK time: ${now}): The Sports Guide feed has no matching events right now.${web ? "" : " Say so honestly, don't invent fixtures or channels, and point them to https://www.ogbot.co.uk/sports for the live list."}${webBlock}`;
  }

  return `SPORTS GUIDE FIXTURES (the user's unlocked OG Sports Guide — trusted, already searched for you). Current UK time: ${now}.
${hits.length ? "These fixtures MATCH the user's question. Answer from them straight away, first time, confidently. NEVER say you can't see it, and never send them to BBC, club sites or anywhere else." : "No exact match for their words; these are the next upcoming fixtures."}
Answer with: the event, day + date, UK kick-off time, how long until it starts, and EVERY channel listed for it as bullets. If they ask "next", give the soonest upcoming one first. Never invent fixtures. Plain text only, no markdown asterisks. Never mention any Telegram channel or t.me link. You may mention https://www.ogbot.co.uk/sports.

${list.join("\n")}${webBlock}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmtKo = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);

/** Instant Telegram reply for "/sports <query>" — same parser/search as the website. */
export async function quickSportsReply(
  admin: Admin,
  userId: string,
  query: string,
): Promise<string> {
  const { data: access } = await admin.rpc("has_sports_guide_access", { _user: userId });
  if (!access)
    return "🔒 Oi, nice try! The <b>OG Sports Guide</b> is locked, mate.\n\n🏆 Unlock it in the Store for just <b>10 O.G CA$H</b> — or go <b>PRO</b> and it's included free.\n\n💸 Skint? Earn O.G CA$H by inviting your mates with your OG code or smashing Battle Zone. Or stop being tight and just buy some — <b>5 O.G CA$H is only 99p</b>.\n\n👉 https://www.ogbot.co.uk/buy-coins";
  const { searchListing } = await import("./sports-listing");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const listings = await loadListingsCached(admin);
  const hits = listings
    .map((l) => searchListing(l, words))
    .filter((l): l is NonNullable<typeof l> => !!l);
  const fixtures = currentFixtures(hits.flatMap((l) => l.fixtures));
  if (!words.length) {
    const upcoming = fixtures
      .filter((f) => f.at && f.at.getTime() > Date.now() - 2 * 3_600_000)
      .sort((a, b) => a.at!.getTime() - b.at!.getTime())
      .slice(0, 15);
    if (!upcoming.length) return "⚽ No upcoming fixtures in the guide right now.";
    return (
      "⚽ <b>Next up</b>\n" +
      upcoming.map((f) => `• ${fmtKo(f.at!)} — ${esc(f.event)}\n   📺 ${esc(f.channel)}`).join("\n")
    );
  }
  if (!fixtures.length) return `⚽ No fixtures found for "<b>${esc(query)}</b>".`;
  const uniq = [...fixtures]
    .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))
    .slice(0, 20);
  return (
    `⚽ <b>${uniq.length} match${uniq.length === 1 ? "" : "es"}</b> for "${esc(query)}"\n` +
    uniq
      .map((f) => `• ${f.at ? fmtKo(f.at) : ""} — ${esc(f.event)}\n   📺 ${esc(f.channel)}`)
      .join("\n")
  );
}
