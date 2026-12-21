import { describe, expect, it, vi } from "vitest";
import { isHubAdminKey } from "./hub-key-check.server";

const hub = "https://hub.example.supabase.co/";

describe("isHubAdminKey", () => {
  it("accepts a key the hub lets list users, and remembers it", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await isHubAdminKey("k".repeat(40), hub, f as unknown as typeof fetch, 1000)).toBe(true);
    expect(f).toHaveBeenCalledWith(
      "https://hub.example.supabase.co/auth/v1/admin/users?per_page=1",
      expect.objectContaining({ headers: expect.objectContaining({ apikey: "k".repeat(40) }) }),
    );
    expect(await isHubAdminKey("k".repeat(40), hub, f as unknown as typeof fetch, 2000)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("refuses a key the hub turns down, a short key and a network failure", async () => {
    const no = vi.fn(async () => new Response("{}", { status: 401 }));
    expect(await isHubAdminKey("p".repeat(40), hub, no as unknown as typeof fetch)).toBe(false);
    expect(await isHubAdminKey("short", hub, no as unknown as typeof fetch)).toBe(false);
    const down = vi.fn(async () => {
      throw new Error("down");
    });
    expect(await isHubAdminKey("q".repeat(40), hub, down as unknown as typeof fetch)).toBe(false);
  });
});
