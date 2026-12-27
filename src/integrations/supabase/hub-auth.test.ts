import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ oauth: vi.fn() }));
vi.mock("./client", () => ({ supabase: { auth: { signInWithOAuth: h.oauth } } }));
import { onHub, signInOnHub } from "./hub-auth";

describe("hub sign-in (leaving Lovable)", () => {
  beforeEach(() => {
    h.oauth.mockReset().mockResolvedValue({ error: null });
  });
  afterEach(() => {
    delete process.env.DB_SCHEMA;
  });
  it("is off on today's live site and on for the hub", () => {
    expect(onHub()).toBe(false);
    process.env.DB_SCHEMA = "og_bot";
    expect(onHub()).toBe(true);
  });
  it("sends Google sign-in to the hub and reports a refusal", async () => {
    expect(await signInOnHub("google", "https://beta.example/")).toEqual({ redirected: true });
    expect(h.oauth.mock.calls[0]![0].options.redirectTo).toBe("https://beta.example/");
    h.oauth.mockResolvedValue({ error: new Error("off") });
    expect((await signInOnHub("google", "x")).error?.message).toBe("off");
  });
});
