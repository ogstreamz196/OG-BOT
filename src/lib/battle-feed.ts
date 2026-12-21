/** Pure helpers that keep the Battle Zone feed in order (battle-feed.test.ts). */
type Line = { id: string; created_at: string };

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
