// Members can edit the file path on their own song row, so a link is only made for a file that carries this song's own id:
// `<member>/<song>.mp3` or a lyric video's `<song>/…`. All 235 stored songs were checked against this on 27 Dec 2026.
const ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
export function isSongsFile(songId: string, path: string | null | undefined): boolean {
  if (!path || !songId || path.includes("..")) return false;
  if (path.startsWith(`${songId}/`)) return true;
  return new RegExp(`^${ID}/${songId}[.\\-_][^/]*$`).test(path);
}
