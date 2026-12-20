// What the public playlist shows under a track's title (found 2026-12-20: the full music prompt showed, paragraphs
// of "vocals sung in English … no fade before 3:00"). The first phrase of the style only, short and capitalised;
// and one card per song, since each prompt makes two versions with the same title. Pure.
export function shortStyle(style: string | null | undefined): string | null {
  const first = String(style ?? "").split(/[,;.\n]/)[0]?.trim() ?? "";
  if (!first) return null;
  const cut = first.length > 40 ? `${first.slice(0, 38).replace(/\s+\S*$/, "")}…` : first;
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}

/** The first track of each title (newest first in, newest first out). */
export function oncePerTitle<T extends { title: string }>(tracks: T[]): T[] {
  const seen = new Set<string>();
  return tracks.filter((t) => {
    const k = t.title.trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
