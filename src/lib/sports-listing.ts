// Parses OG Sports Guide Telegram listings ("DAZN CA 01: Italy vs. Türkiye 10-05 19:45 GMT",
// "EPL01: Liverpool 14:00 Brighton 25/10")
// into structured fixtures, and searches them line by line.

export type Fixture = { channel: string; event: string; at: Date | null; raw: string };
export type Listing = {
  id: string;
  title: string;
  date: string | null;
  fixtures: Fixture[];
  notes: string[];
  postedAt: string;
  messageId: number;
};

// "DAZN CA 01: Italy vs. Türkiye 10-05 19:45 GMT"
const LINE = /^(.+?\s?\d{1,3})\s*:\s*(.+?)(?:\s+(\d{2})-(\d{2})\s+(\d{2}):(\d{2})\s*GMT)?\s*$/i;
// "EPL01: Liverpool 14:00 Brighton 25/10" and "EFL01: (L2) Walsall 20:00 Salford 26/10":
// kick-off between the teams, UK time.
const UK_LINE =
  /^([A-Za-z][A-Za-z+ ]*?\s?\d{1,3})\s*:\s*(?:\(([^)]+)\)\s*)?(.+?)\s+(\d{1,2})[:.](\d{2})\s+(.+?)\s+(\d{1,2})\/(\d{1,2})\s*$/;
const TITLE = /^(.*?)\s+(\d{2}\.\d{2}\.\d{4})\s*$/;

export function cleanText(t: string) {
  return t.replace(/\n?•\s*Sent via TeleFeed\s*$/i, "").trim();
}

/** The fixture's year: the post's, unless the month is half a year away (New Year). */
function yearFor(month: number, posted: Date): number {
  const y = posted.getUTCFullYear();
  const diff = month - (posted.getUTCMonth() + 1);
  return diff > 6 ? y - 1 : diff < -6 ? y + 1 : y;
}

/** Whether that day and time exist: "31-02" or "25:00" in a listing is a typo, not another day. */
function realTime(y: number, mo: number, d: number, h: number, mi: number): boolean {
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && h < 24 && mi < 60;
}

/** UK wall-clock time to the real instant (GMT in winter, BST in summer). */
function ukInstant(y: number, mo: number, d: number, h: number, mi: number): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const ukHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(guess)),
  );
  return new Date(guess - ((ukHour - h + 24) % 24) * 3_600_000);
}

/** "Rei do Rio (Rei do Rio)" reads as "Rei do Rio". */
function tidyEvent(event: string): string {
  const m = event.match(/^(.*?)\s*\(([^()]+)\)$/);
  return m && m[1].toLowerCase().endsWith(m[2].trim().toLowerCase()) ? m[1] : event;
}

function parseFixture(line: string, posted: Date): Fixture | null {
  const m = line.match(LINE);
  if (m && m[3]) {
    const [month, d, h, mi] = [m[3], m[4], m[5], m[6]].map(Number);
    const y = yearFor(month, posted);
    // A time we can't read keeps its fixture, without a kick-off.
    const at = realTime(y, month, d, h, mi) ? new Date(Date.UTC(y, month - 1, d, h, mi)) : null;
    return { channel: m[1].trim(), event: tidyEvent(m[2].trim()), at, raw: line };
  }
  const uk = line.match(UK_LINE);
  if (uk) {
    const [, channel, league, home, h, mi, away, d, mo] = uk;
    const month = Number(mo);
    const when = [yearFor(month, posted), month, Number(d), Number(h), Number(mi)] as const;
    const at = realTime(...when) ? ukInstant(...when) : null;
    const event = `${league ? `${league.trim()}: ` : ""}${home.trim()} vs ${away.trim()}`;
    return { channel: channel.trim(), event, at, raw: line };
  }
  return null;
}

export function parseListing(p: {
  id: string;
  raw_text: string;
  posted_at: string;
  telegram_message_id: number;
}): Listing {
  const lines = cleanText(p.raw_text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const posted = new Date(p.posted_at);
  const first = lines[0] ?? "";
  const tm = first.match(TITLE);
  const fixtures: Fixture[] = [];
  const notes: string[] = [];
  for (const line of lines.slice(tm ? 1 : 0)) {
    const f = parseFixture(line, posted);
    if (f) fixtures.push(f);
    else notes.push(line);
  }
  // Untitled: a "⚽ EPL Events ⚽" heading, or a long listing carried on in a
  // second post, named after its channel ("FloSports 311" → "FloSports").
  const headed = !tm && fixtures.length > 0 && notes[0] === first;
  const title = tm
    ? tm[1].trim()
    : headed
      ? first.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
      : fixtures.length
        ? fixtures[0].channel.replace(/\s*\d+$/, "")
        : "";
  return {
    id: p.id,
    title,
    date: tm ? tm[2] : null,
    fixtures,
    notes: headed ? notes.slice(1) : notes,
    postedAt: p.posted_at,
    messageId: p.telegram_message_id,
  };
}

/** Drop duplicate posts (same text re-posted). */
export function dedupe<T extends { raw_text: string }>(posts: T[]): T[] {
  const seen = new Set<string>();
  return posts.filter((p) => {
    const k = cleanText(p.raw_text);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** A fixture is over three hours after kick-off. */
const OVER_AFTER = 3 * 3_600_000;
/** No new listing for this long: the guide has gone quiet, so it mustn't say "Live". */
const QUIET_AFTER = 48 * 3_600_000;

/** The listing without fixtures that are over, or null when nothing in it is still to come. */
export function upcomingListing(l: Listing, now: number): Listing | null {
  if (!l.fixtures.length) return now - new Date(l.postedAt).getTime() < QUIET_AFTER ? l : null;
  const fixtures = l.fixtures.filter((f) => !f.at || f.at.getTime() + OVER_AFTER > now);
  if (fixtures.some((f) => f.at)) return { ...l, fixtures };
  // Nothing in it has a time still ahead: keep it only while it's fresh.
  return fixtures.length && now - new Date(l.postedAt).getTime() < QUIET_AFTER
    ? { ...l, fixtures }
    : null;
}

/** When the last listing came in, if that's too long ago to call the guide live; else null. */
export function quietSince(latest: string | null | undefined, now: number): Date | null {
  if (!latest) return null;
  const at = new Date(latest);
  return now - at.getTime() > QUIET_AFTER ? at : null;
}

/** Returns listing narrowed to matching fixtures, or null when nothing matches. */
export function searchListing(l: Listing, words: string[]): Listing | null {
  if (!words.length) return l;
  const title = l.title.toLowerCase();
  const hit = (s: string) => words.every((w) => (title + " " + s).toLowerCase().includes(w));
  const fixtures = l.fixtures.filter((f) => hit(f.raw));
  const notes = l.notes.filter(hit);
  if (!fixtures.length && !notes.length) return null;
  return { ...l, fixtures, notes };
}
