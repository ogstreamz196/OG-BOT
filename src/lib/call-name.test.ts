import { describe, expect, it } from "vitest";
import { isValidUsername, needsCallName, usernameFrom } from "./call-name";

const NEW = "2026-12-30T10:00:00Z";
const OLD = "2026-11-01T10:00:00Z";

describe("What shall we call you?", () => {
  it("turns any name into a username", () => {
    for (const typed of ["Sam", "Al", "José María", "Big Dave!", "x", "A".repeat(40)]) {
      const name = usernameFrom(typed, "seed-1")!;
      expect(isValidUsername(name)).toBe(true);
      expect(usernameFrom(typed, "seed-1")).toBe(name);
    }
    expect(usernameFrom("Lexcel32", "s")).toBe("Lexcel32");
    expect(usernameFrom("José", "s")).toMatch(/^Jose\d{3}$/);
  });

  it("needs at least one letter", () => {
    for (const typed of ["", "  ", "12345", "!!!"]) expect(usernameFrom(typed, "s")).toBeNull();
  });

  it("never uses the first part of a real email address", () => {
    expect(usernameFrom("jane99", "s", "jane99@x.co")).toMatch(/^jane99\d{3}$/);
    expect(usernameFrom("jane99", "s", "jane99@ogstreamz.app")).toBe("jane99");
  });

  it("asks every new member once, however they joined", () => {
    for (const provider of ["email", "google"]) {
      const user = { created_at: NEW, app_metadata: { provider } };
      expect(needsCallName(user, "Lexcel32", true)).toBe(true);
      expect(needsCallName(user, undefined, false)).toBeNull();
      const asked = { ...user, user_metadata: { name_asked: true } };
      expect(needsCallName(asked, "Lexcel32", true)).toBe(false);
    }
  });

  it("leaves older members alone, except Google ones with no username", () => {
    const email = { created_at: OLD, app_metadata: { provider: "email" } };
    expect(needsCallName(email, "bob", true)).toBe(false);
    const google = { created_at: OLD, app_metadata: { provider: "google" } };
    expect(needsCallName(google, "bob", true)).toBe(true);
    expect(needsCallName(google, "bob77", true)).toBe(false);
    expect(needsCallName(null, null, true)).toBe(false);
    expect(needsCallName({ is_anonymous: true, created_at: NEW }, null, true)).toBe(false);
  });
});
