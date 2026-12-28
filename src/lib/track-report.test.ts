import { describe, expect, it } from "vitest";
import {
  TRACK_REPORT_REASONS,
  isTrackReportReason,
  reportHidesTrack,
  reportMailto,
  trackReportLabel,
  trackReportRow,
} from "./track-report";
import { ROAST_TRACKS } from "@/sub-apps/registry";
import { subAppAllows } from "@/sub-apps/detect";

describe("track reports (store rules)", () => {
  it("covers the reasons both stores ask about", () => {
    const ids = TRACK_REPORT_REASONS.map((r) => r.id);
    for (const id of ["hate", "harassment", "threats", "sexual", "minors"])
      expect(ids).toContain(id);
    expect(isTrackReportReason("hate")).toBe(true);
    expect(isTrackReportReason("nope")).toBe(false);
    expect(trackReportLabel("threats")).toBe("Threats or violence");
  });

  it("stores the reason beside 0G F0RUM reports, short", () => {
    expect(trackReportRow("hate", "  slur at 0:40 \n")).toBe("track:hate · slur at 0:40");
    expect(trackReportRow("other")).toBe("track:other");
    expect(trackReportRow("spam", "x".repeat(500)).length).toBe(200);
  });

  it("hides someone else's track at once, never on the maker's own report", () => {
    expect(reportHidesTrack("a", "b")).toBe(true);
    expect(reportHidesTrack("a", "a")).toBe(false);
    expect(reportHidesTrack("a", null)).toBe(false);
  });

  it("lets signed-out listeners report by email", () => {
    const m = reportMailto("123e4567-e89b-12d3-a456-426614174000", "Boat");
    expect(m.startsWith("mailto:")).toBe(true);
    expect(decodeURIComponent(m)).toContain("/track/123e4567-e89b-12d3-a456-426614174000");
  });

  it("is reachable in Roast Tracks: the shared track page and the library are app pages", () => {
    expect(subAppAllows(ROAST_TRACKS, "/track/123")).toBe(true);
    expect(subAppAllows(ROAST_TRACKS, "/library/123")).toBe(true);
    expect(subAppAllows(ROAST_TRACKS, "/terms")).toBe(true);
    expect(subAppAllows(ROAST_TRACKS, "/delete-account")).toBe(true);
  });
});
