import { describe, expect, it } from "vitest";
import {
  CODE_ALPHABET,
  SIGNALS_APP,
  SIGNALS_APP_FALLBACK,
  appShortcut,
  cleanLabel,
  codeFromBytes,
  linkExpired,
  linkPageUrl,
  normaliseCode,
  parseLinkRow,
  universalConfig,
} from "./copier-link";

describe("copier link codes", () => {
  it("makes ABCD-EFGH codes from the safe alphabet", () => {
    const code = codeFromBytes(new Uint8Array(16).map((_, i) => i * 37));
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    for (const ch of code.replace("-", "")) expect(CODE_ALPHABET).toContain(ch);
  });
  it("reads a code however it's typed", () => {
    expect(normaliseCode(" abcd efgh ")).toBe("ABCD-EFGH");
    expect(normaliseCode("ABCDEFGH")).toBe("ABCD-EFGH");
    expect(normaliseCode("ABCD-EFG")).toBeNull();
    expect(normaliseCode("ABCD-EFG0")).toBeNull(); // 0 is never in a code
    expect(normaliseCode(null)).toBeNull();
  });
  it("opens the signals app, or the main site in OG Signals mode", () => {
    expect(linkPageUrl(SIGNALS_APP, "ABCD-EFGH")).toBe(
      "https://signals.ogbot.co.uk/copier?link=ABCD-EFGH",
    );
    expect(linkPageUrl(SIGNALS_APP_FALLBACK, "ABCD-EFGH")).toBe(
      "https://ogbot.co.uk/copier?subapp=og-signals&link=ABCD-EFGH",
    );
  });
});

describe("stored links", () => {
  const row = {
    secretHash: "h",
    stick: "s",
    host: "PC",
    account: "123",
    createdAt: "2026-12-04T10:00:00Z",
    expiresAt: "2026-12-04T10:10:00Z",
  };
  it("parses and expires", () => {
    const r = parseLinkRow(JSON.stringify(row))!;
    expect(r.host).toBe("PC");
    expect(r.approvedBy).toBeUndefined();
    expect(linkExpired(r, Date.parse("2026-12-04T10:05:00Z"))).toBe(false);
    expect(linkExpired(r, Date.parse("2026-12-04T10:11:00Z"))).toBe(true);
    expect(parseLinkRow("nope")).toBeNull();
    expect(parseLinkRow(JSON.stringify({ stick: "x" }))).toBeNull();
  });
  it("keeps labels short and plain", () => {
    expect(cleanLabel("<b>DESKTOP-1</b>")).toBe("bDESKTOP-1b");
    expect(cleanLabel("   ")).toBeNull();
    expect(cleanLabel("x".repeat(100), 20)).toHaveLength(20);
  });
});

describe("universal zip files", () => {
  it("has no token in config.ini", () => {
    const ini = universalConfig();
    expect(ini).toMatch(/^token =$/m);
    expect(ini).toContain("feed_url = https://ogbot.co.uk/api/public/copy-feed");
    expect(ini).toContain("\r\n");
  });
  it("shortcut goes through the server's redirect", () => {
    expect(appShortcut()).toContain("URL=https://ogbot.co.uk/api/public/copier-app");
  });
});
