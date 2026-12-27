import { maskSwears } from "./og-clean";

/** 18+ by its own rating, by its lyrics (older songs carry no rating) or by its title. Pure. */
export function isExplicitSong(s: {
  foul_mouth?: boolean | null;
  lyrics?: string | null;
  title?: string | null;
}): boolean {
  const text = `${s.title ?? ""}\n${s.lyrics ?? ""}`;
  return s.foul_mouth === true || maskSwears(text) !== text;
}
