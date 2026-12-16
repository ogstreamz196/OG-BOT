// Reporting and blocking AI tracks (the Boss, 2026-12-16: "Add the report button to OG Roast Tracks and make it fully
// store compliant with google and apple"). Google Play's AI-generated content policy and Apple's guideline 1.2 want a
// way to report offensive content inside the app, a way to block abusive users, and action within 24 hours. Pure.

export const TRACK_REPORT_REASONS = [
  { id: "hate", label: "Hate, slurs or racism" },
  { id: "harassment", label: "Bullying or targeting a real person" },
  { id: "threats", label: "Threats or violence" },
  { id: "sexual", label: "Sexual content" },
  { id: "minors", label: "Involves a child" },
  { id: "illegal", label: "Illegal or dangerous" },
  { id: "spam", label: "Spam or stolen content" },
  { id: "other", label: "Something else" },
] as const;

export type TrackReportReason = (typeof TRACK_REPORT_REASONS)[number]["id"];

export function isTrackReportReason(v: unknown): v is TrackReportReason {
  return TRACK_REPORT_REASONS.some((r) => r.id === v);
}

export function trackReportLabel(id: string): string {
  return TRACK_REPORT_REASONS.find((r) => r.id === id)?.label ?? "Something else";
}

/**
 * The reason as stored in community_reports (which also holds Battle Zone message reports): "track:" then the
 * reason, then the reporter's note. Its message_id is the song's id. Pure.
 */
export function trackReportRow(reason: TrackReportReason, note?: string | null): string {
  const n = String(note ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return `track:${reason}${n ? ` · ${n}` : ""}`.slice(0, 200);
}

/** Someone else's report takes the track off public view until the Boss looks; the owner's own report doesn't. */
export function reportHidesTrack(reporterId: string, ownerId: string | null | undefined): boolean {
  return !!ownerId && reporterId !== ownerId;
}

/** The address guests (not signed in) report to, with the track in the subject. */
export const REPORT_EMAIL = "ogbot196@gmail.com";
export function reportMailto(songId: string, title?: string | null): string {
  const subject = `Report track ${songId}`;
  const body = `Track: ${title || "OG B0T track"}\nLink: https://ogbot.co.uk/track/${songId}\nWhat's wrong:\n`;
  return `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
