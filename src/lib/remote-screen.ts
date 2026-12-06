// Remote screen for a member's own OG SIGNAL BOT (the Boss, 2026-12-06: "remote connect via the bot to view
// and control desktop ... all automatically ... minimal clicks"). The member opens the Remote screen page in
// the OG Signals app and sees their PC's desktop (a frame at a time) and can tap to click, scroll and type.
// It's their own machine and their own account; it only works while they're on that page (the dashboard asks
// for each frame), and the website hides it inside the store apps. The bot captures the screen and moves the
// pointer/keyboard — it runs nothing else. Frames travel as JPEGs through the same short-lived signed links
// as remote files; input events ride the bot's own feed.
//
// This module is the pure, shared part: the event shapes and the validator that bounds what the dashboard can
// send the bot. Coordinates are fractions of the screen (0..1), so the bot maps them to its own resolution
// and a downscaled frame never throws the aim off. Tested in remote-screen.test.ts.

export const SCREEN_KEYS = [
  "enter",
  "esc",
  "tab",
  "backspace",
  "delete",
  "up",
  "down",
  "left",
  "right",
  "home",
  "end",
  "pageup",
  "pagedown",
  "space",
  "win",
] as const;
export type ScreenKey = (typeof SCREEN_KEYS)[number];

export const SCREEN_BUTTONS = ["left", "right", "middle"] as const;
export type ScreenButton = (typeof SCREEN_BUTTONS)[number];

export type InputEvent =
  | { t: "move"; x: number; y: number }
  | { t: "click"; x: number; y: number; button: ScreenButton; double?: boolean }
  | { t: "scroll"; x: number; y: number; dy: number }
  | { t: "text"; s: string }
  | { t: "key"; k: ScreenKey };

/** Most events we'll carry in one batch, and the longest run of typed text. */
export const MAX_INPUT_EVENTS = 40;
export const MAX_TEXT = 500;

const frac = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null;

/** Clean one event from the dashboard. Pure. Returns the event or null. */
export function parseInputEvent(v: unknown): InputEvent | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  switch (e.t) {
    case "move": {
      const x = frac(e.x);
      const y = frac(e.y);
      return x === null || y === null ? null : { t: "move", x, y };
    }
    case "click": {
      const x = frac(e.x);
      const y = frac(e.y);
      const button = SCREEN_BUTTONS.includes(e.button as ScreenButton)
        ? (e.button as ScreenButton)
        : "left";
      if (x === null || y === null) return null;
      return { t: "click", x, y, button, ...(e.double === true ? { double: true } : {}) };
    }
    case "scroll": {
      const x = frac(e.x);
      const y = frac(e.y);
      const dy =
        typeof e.dy === "number" && Number.isFinite(e.dy)
          ? Math.max(-10, Math.min(10, Math.round(e.dy)))
          : 0;
      if (x === null || y === null || dy === 0) return null;
      return { t: "scroll", x, y, dy };
    }
    case "text": {
      if (typeof e.s !== "string" || !e.s) return null;
      return { t: "text", s: e.s.slice(0, MAX_TEXT) };
    }
    case "key":
      return SCREEN_KEYS.includes(e.k as ScreenKey) ? { t: "key", k: e.k as ScreenKey } : null;
    default:
      return null;
  }
}

/** Clean a batch of events, dropping bad ones and capping the count. Pure. */
export function parseInputEvents(v: unknown): InputEvent[] {
  if (!Array.isArray(v)) return [];
  const out: InputEvent[] = [];
  for (const raw of v.slice(0, MAX_INPUT_EVENTS)) {
    const e = parseInputEvent(raw);
    if (e) out.push(e);
  }
  return out;
}
