import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isDevEmail } from "./dev-identity";
import { isDevPinUser, readDevPinCheck } from "./dev-pin";
import { BOSS_ACCOUNT, ownerClaims, OWNERS } from "./owners.server";
import { sha256 } from "./scramble";

describe("dev.b055 sign-in", () => {
  it("only dev.b055 (any case, spaces trimmed) uses the dev PIN", () => {
    expect(isDevPinUser("dev.b055")).toBe(true);
    expect(isDevPinUser("  DEV.B055 ")).toBe(true);
    expect(isDevPinUser("dev.b033")).toBe(false);
    expect(isDevPinUser("ogstreamz196@gmail.com")).toBe(false);
    expect(isDevPinUser(null)).toBe(false);
  });

  it("knows the Boss's account, and what the pages load doesn't say it", () => {
    expect([isDevEmail(BOSS_ACCOUNT.toUpperCase()), isDevEmail("a@b.c")]).toEqual([true, false]);
    for (const f of [
      "src/lib/dev-identity.ts",
      "src/lib/dev-pin.ts",
      "src/hooks/use-dev-mode.tsx",
      "src/routes/welcome.tsx",
      "src/components/admin/DevPinPanel.tsx",
    ])
      expect(readFileSync(f, "utf8"), f).not.toMatch(
        /b055\b(?!_)|ogstreamz196@|ogbot007@|faiyaz196@/i,
      );
    expect(sha256("abc")).toBe(createHash("sha256").update("abc").digest("hex"));
  });

  it("the Boss's four Gmails count, but only as a Google sign-in", () => {
    const g = { app_metadata: { providers: ["google"] } };
    expect(OWNERS.map((email) => ownerClaims({ email, ...g }))).toEqual([true, true, true, true]);
    expect(
      ownerClaims({ email: "ogbot007@gmail.com", app_metadata: { providers: ["email"] } }),
    ).toBe(false);
    expect(ownerClaims({ email: "a@b.c", ...g })).toBe(false);
    expect(ownerClaims({ email: "ogbot007@gmail.com" })).toBe(false);
  });

  it("reads the hub's answer safely", () => {
    expect(readDevPinCheck({ ok: true })).toEqual({ ok: true });
    expect(
      readDevPinCheck({ ok: false, code: "wrong", message: "Wrong PIN. 4 tries left." }),
    ).toEqual({
      ok: false,
      code: "wrong",
      message: "Wrong PIN. 4 tries left.",
    });
    expect(
      readDevPinCheck({ ok: false, code: "locked", message: "Too many wrong PINs." }).code,
    ).toBe("locked");
    // Anything odd is just a wrong PIN, never a sign-in.
    expect(readDevPinCheck(null)).toEqual({ ok: false, code: undefined, message: "Wrong PIN." });
    expect(readDevPinCheck({ ok: "true" }).ok).toBe(false);
    expect(readDevPinCheck({ ok: false, message: "x".repeat(500) }).message).toBe("Wrong PIN.");
  });
});
