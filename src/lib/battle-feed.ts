/** Pure helpers that keep the 0G F0RUM feed in order (battle-feed.test.ts). */
type Line = { id: string; created_at: string };
type Said = Line & { user_id: string | null; content: string };

/** A line that's on its way: shown at once, swapped for the saved one when it lands. */
export const SENDING = "sending:";
export const isSending = (id: string) => id.startsWith(SENDING);

/** How many lines listCommunityMessages returns at most. */
export const BATTLE_PAGE = 100;

/** Adds a line where its time puts it, so a late echo never lands under its own reply. */
export function insertInOrder<T extends Line>(lines: T[], line: T): T[] {
  if (lines.some((l) => l.id === line.id)) return lines;
  const at = Date.parse(line.created_at);
  let i = lines.length;
  while (i > 0 && Date.parse(lines[i - 1]!.created_at) > at) i--;
  return [...lines.slice(0, i), line, ...lines.slice(i)];
}

/**
 * A refetch brings the newest page only: keep the older pages already scrolled
 * back to. A short page is the whole history, so anything else was cleared.
 */
export function keepOlderPages<T extends Line>(fresh: T[], cached: T[] | undefined): T[] {
  if (!cached?.length || fresh.length < BATTLE_PAGE) return fresh;
  const oldest = Date.parse(fresh[0]!.created_at);
  const seen = new Set(fresh.map((l) => l.id));
  const older = cached.filter((l) => !seen.has(l.id) && Date.parse(l.created_at) <= oldest);
  return older.length ? [...older, ...fresh] : fresh;
}

/** Shows their own line straight away, under everything already there (even if their clock is slow). */
export function addSending<T extends Said>(lines: T[], line: T, now = Date.now()): T[] {
  const last = lines.at(-1);
  const at = Math.max(now, last ? Date.parse(last.created_at) : 0);
  return [...lines, { ...line, created_at: new Date(at).toISOString() }];
}

/** Adds a saved line, taking the place of the copy that was on its way. */
export function landLine<T extends Said>(lines: T[], line: T): T[] {
  if (lines.some((l) => l.id === line.id)) return lines;
  const i = lines.findIndex(
    (l) => isSending(l.id) && l.user_id === line.user_id && l.content === line.content,
  );
  return insertInOrder(i < 0 ? lines : lines.filter((_, j) => j !== i), line);
}

/** A refetch can't know about lines still on their way: put them back at the end. */
export function keepSending<T extends Said>(fresh: T[], cached: T[] | undefined): T[] {
  const waiting = (cached ?? []).filter(
    (l) =>
      isSending(l.id) &&
      !fresh.some(
        (f) =>
          f.user_id === l.user_id &&
          f.content === l.content &&
          Date.parse(f.created_at) > Date.parse(l.created_at) - 60_000,
      ),
  );
  return waiting.length ? [...fresh, ...waiting] : fresh;
}

/** Why a line didn't send, in plain words (a dropped connection is a TypeError with browser jargon in it). */
export function sendError(e: unknown): string {
  if (e instanceof TypeError) return "No connection. Your line is still in the box, so try again.";
  return (e as Error | null)?.message || "Couldn't send that one";
}
