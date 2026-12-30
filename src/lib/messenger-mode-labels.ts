/**
 * ogbot.co.uk's own chat page. Not OG BOT Messenger, the Boss's main app at offline.ogbot.co.uk (see CLAUDE.md).
 * The page's two sides and which one a visit opens on. The address decides, nothing is saved: the ASK tab
 * (plain /messenger) opens the 0G F0RUM (the Boss, 2026-12-29), and `?private=1` is Ask OG B0T, one to one.
 */
export type MessengerMode = "loner" | "community";

export const SIDES: MessengerMode[] = ["community", "loner"];

export type MessengerSearch = { live?: true; private?: true };

const isOn = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";

export function readMessengerSearch(search: Record<string, unknown>): MessengerSearch {
  if (isOn(search["private"])) return { private: true };
  if (isOn(search["live"])) return { live: true };
  return {};
}

/**
 * `adult`: the room swears, so it's 18+ on the website only (age-mode.ts); everyone else is always one to one.
 * `app`: the phone apps still open one to one, and only go to the room when it's picked.
 */
export function sideFor(
  search: MessengerSearch,
  { adult, app }: { adult: boolean; app: boolean },
): MessengerMode {
  if (!adult || search.private) return "loner";
  return app && !search.live ? "loner" : "community";
}

export function searchFor(mode: MessengerMode): MessengerSearch {
  return mode === "community" ? { live: true } : { private: true };
}

export function modeHeading(mode: MessengerMode): string {
  return mode === "community" ? "0G F0RUM" : "Ask OG B0T";
}

export function sideLabel(mode: MessengerMode): string {
  return mode === "community" ? "0G F0RUM" : "Private";
}
