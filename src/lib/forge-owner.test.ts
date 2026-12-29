import { describe, expect, it } from "vitest";
import { forgeOwner } from "./forge-songs.server";

const BOSS = "boss@example.com";
const user = (email: string, providers = ["google"]) => ({
  email,
  email_confirmed_at: "2026-01-01",
  app_metadata: { providers },
});
/** A stand-in for the Forge's sign-in: who the token belongs to, and what its database says about the device. */
const forge = (who: object, device: unknown, status = 200) => {
  const asked: string[] = [];
  const get = (async (url: string) => {
    asked.push(url);
    return url.endsWith("/auth/v1/user")
      ? new Response(JSON.stringify(who))
      : new Response(JSON.stringify(device), { status });
  }) as unknown as typeof fetch;
  return { get, asked };
};

describe("the owner's door from the Forge", () => {
  it("opens for the owner on an approved device only", async () => {
    expect(await forgeOwner("t", forge(user(BOSS), true).get, [BOSS])).toBe(true);
    for (const said of [false, null, "true", {}])
      expect(await forgeOwner("t", forge(user(BOSS), said).get, [BOSS])).toBe(false);
    expect(await forgeOwner("t", forge(user(BOSS), {}, 404).get, [BOSS])).toBe(false);
    expect(await forgeOwner("t", forge(user(BOSS), null, 503).get, [BOSS])).toBe("down");
  });
  it("never even asks about anyone else's device", async () => {
    for (const who of [user("someone@example.com"), user(BOSS, ["email"])]) {
      const f = forge(who, true);
      expect(await forgeOwner("t", f.get, [BOSS])).toBe(false);
      expect(f.asked).toHaveLength(1);
    }
  });
});
