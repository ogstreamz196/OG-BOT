import { describe, expect, it } from "vitest";
import { daysLeftText } from "./days-left";

describe("days left on a bot key", () => {
  it("counts days, and a key with no end says so", () => {
    expect(daysLeftText(1)).toBe("1 day left");
    expect(daysLeftText(30)).toBe("30 days left");
    expect(daysLeftText(26667)).toBe("No end date");
  });
});
