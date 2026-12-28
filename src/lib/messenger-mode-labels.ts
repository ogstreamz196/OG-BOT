import type { MessengerMode } from "@/hooks/use-messenger-mode";

/**
 * Pure label/state helpers for the Loner ↔ 0G F0RUM toggle.
 * Centralised so UI copy and the underlying mode can't drift apart
 * (covered by src/lib/messenger-mode-labels.test.ts).
 */

export function isCommunityMode(mode: MessengerMode): boolean {
  return mode === "community";
}

export function modeHeading(mode: MessengerMode): string {
  return isCommunityMode(mode) ? "0G F0RUM" : "Ask OG B0T";
}

export function modeBadge(mode: MessengerMode): string {
  return isCommunityMode(mode) ? "0G F0RUM · everyone vs OG B0T" : "Ask OG B0T · private";
}

/** Visible pill copy — describes the action the NEXT click will perform. */
export function toggleActionLabel(mode: MessengerMode, isSaving: boolean): string {
  if (isSaving) return "Saving…";
  return isCommunityMode(mode) ? "Go to Ask OG B0T" : "Go to 0G F0RUM";
}

/** Screen-reader label — full action sentence. */
export function toggleAriaLabel(mode: MessengerMode): string {
  return isCommunityMode(mode)
    ? "Go to Ask OG B0T (leave the 0G F0RUM)"
    : "Go to 0G F0RUM (leave Ask OG B0T)";
}

/** The mode the toggle will move to when clicked. */
export function nextMode(mode: MessengerMode): MessengerMode {
  return isCommunityMode(mode) ? "loner" : "community";
}
