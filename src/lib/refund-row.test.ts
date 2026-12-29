import { describe, expect, it } from "vitest";
import { refundRefs } from "./cash-refund.server";
import { isRefundRow } from "./refund-row";

describe("isRefundRow", () => {
  it("knows every kind of refund, also those saved under another type", () => {
    expect(isRefundRow("lyric_video_unlock", refundRefs("user", "song")[0])).toBe(true);
    expect(isRefundRow("lyric_video_unlock", "video_refund:insult_video:1")).toBe(true);
    expect(isRefundRow("refund", "cancel:edit:1:2")).toBe(true);
    expect(isRefundRow("refund", null)).toBe(true);
  });
  it("leaves spends and unlocks alone", () => {
    expect(isRefundRow("lyric_video_unlock", "lyric_video:1")).toBe(false);
    expect(isRefundRow("generation", "unlock:1")).toBe(false);
    expect(isRefundRow("welcome_bonus", null)).toBe(false);
  });
});
