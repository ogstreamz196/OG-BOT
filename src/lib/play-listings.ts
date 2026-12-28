/**
 * Google Play listing news for the Boss (2026-12-26: "link it so i get updates on my telegram about my listings").
 * Reads each app's public store page, so it needs no Google key: it can see an app go live, update, change name or
 * rating, or be taken down. It can't see reviews in progress or rejections, which Google only shows in Play Console
 * and by email. Runs hourly in the OG SIGNAL ENGINE on the Boss's PC; pure except for the fetches passed in.
 */
export const PLAY_APPS = [
  { id: "og.bot.music", name: "Di55 TRACKZ" },
  { id: "og.bot.forum", name: "0G B0T -Q&A F0RUM" },
  { id: "uk.co.ogbot.carrom", name: "O.G Carrom" },
  { id: "com.ogstreamz196.why", name: "Why?" },
  { id: "og.bot", name: "OG B0T" },
  { id: "uk.co.padelrival.app", name: "Padel Rival" },
] as const;

export const storePage = (id: string) => `https://play.google.com/store/apps/details?id=${id}`;

export type Listing = {
  live: boolean;
  title?: string;
  updated?: string;
  rating?: string;
  missing?: number;
};
export type ListingBook = Record<string, Listing>;

/** What a store page says, or null when the answer can't be trusted (an error, a consent page). Pure. */
export function readListing(status: number, html: string): Listing | null {
  if (status === 404) return { live: false };
  if (status !== 200) return null;
  const title = /<title[^>]*>([^<]*?)\s+[–-]\s+Apps on Google Play/.exec(html)?.[1]?.trim();
  if (!title) return null;
  return {
    live: true,
    title: title
      .replace(/&amp;/g, "&")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"'),
    updated: /Updated on<\/div><div[^>]*>([^<]+)/.exec(html)?.[1]?.trim(),
    rating: /Rated ([\d.]+) stars out of five/.exec(html)?.[1],
  };
}

/** The new record for one app and what to tell the Boss, if anything. The first look is quiet. Pure. */
export function listingNews(
  app: { id: string; name: string },
  before: Listing | undefined,
  now: Listing,
): { keep: Listing; text: string | null } {
  const link = storePage(app.id);
  if (!before) return { keep: now, text: null };
  if (!now.live) {
    if (!before.live) return { keep: before, text: null };
    // One missing answer can be Google having a moment: two in a row before saying it.
    const missing = (before.missing ?? 0) + 1;
    if (missing < 2) return { keep: { ...before, missing }, text: null };
    return {
      keep: { live: false },
      text: `⚠️ ${app.name} is no longer on Google Play. Check Play Console for a message from Google.`,
    };
  }
  if (!before.live) return { keep: now, text: `✅ ${app.name} is live on Google Play.\n${link}` };
  // A field the page didn't show this time keeps its last value, so it can't look like a change.
  const keep: Listing = {
    live: true,
    title: now.title ?? before.title,
    updated: now.updated ?? before.updated,
    rating: now.rating ?? before.rating,
  };
  const lines: string[] = [];
  if (before.title && keep.title !== before.title) lines.push(`New name: ${keep.title}`);
  if (before.updated && keep.updated !== before.updated) lines.push(`Updated on ${keep.updated}`);
  if (keep.rating !== before.rating)
    lines.push(
      before.rating ? `Rating: ${before.rating} → ${keep.rating}` : `First rating: ${keep.rating}`,
    );
  return {
    keep,
    text: lines.length ? `📱 ${app.name} on Google Play\n${lines.join("\n")}\n${link}` : null,
  };
}

/** One round over every app. News is only remembered once it's been delivered, so a failed message is retried. */
export async function checkListings(
  book: ListingBook,
  get: (url: string) => Promise<{ status: number; html: string }>,
  tell: (text: string) => Promise<boolean>,
): Promise<{ book: ListingBook; told: number }> {
  const next = { ...book };
  let told = 0;
  for (const app of PLAY_APPS) {
    const r = await get(`${storePage(app.id)}&hl=en_GB&gl=GB`).catch(() => null);
    const now = r && readListing(r.status, r.html);
    if (!now) continue;
    const { keep, text } = listingNews(app, book[app.id], now);
    if (text && !(await tell(text).catch(() => false))) continue;
    if (text) told++;
    next[app.id] = keep;
  }
  return { book: next, told };
}
