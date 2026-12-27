import { describe, expect, it } from "vitest";
import { sameSitePath } from "./safe-next";

describe("sameSitePath", () => {
  it.each(["/", "/library", "/songs/1?tab=words#top", "/copy?x=https://a.invalid"])(
    "keeps %s",
    (p) => expect(sameSitePath(p)).toBe(p),
  );
  it.each([
    null,
    "",
    "library",
    "https://evil.invalid",
    "//evil.invalid",
    "/\\evil.invalid",
    "/\t/evil.invalid",
    "/\n/evil.invalid",
    "/.//evil.invalid",
    "/a/..//evil.invalid",
    "javascript:alert(1)",
  ])("refuses %j", (p) => expect(sameSitePath(p)).toBeNull());
});
