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
  return isCommunityMode(mode) ? "0G F0RUM" : "OG B0T Q&A";
}

export function modeBadge(mode: MessengerMode): string {
  return isCommunityMode(mode) ? "0G F0RUM · everyone vs OG B0T" : "OG B0T Q&A · private";
}

/** Visible pill copy — describes the action the NEXT click will perform. */
export function toggleActionLabel(mode: MessengerMode, isSaving: boolean): string {
  if (isSaving) return "Saving…";
  return isCommunityMode(mode) ? "Go to Q&A" : "Go to 0G F0RUM";
}

/** Screen-reader label — full action sentence. */
export function toggleAriaLabel(mode: MessengerMode): string {
  return isCommunityMode(mode) ? "Go to Q&A (leave the 0G F0RUM)" : "Go to 0G F0RUM (leave Q&A)";
}

/** The mode the toggle will move to when clicked. */
export function nextMode(mode: MessengerMode): MessengerMode {
  return isCommunityMode(mode) ? "loner" : "community";
}
