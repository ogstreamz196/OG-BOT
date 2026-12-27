// Faults Dot found on 27 Dec 2026 (SCAN-48, 56, 57, 59, 61): each one's failure, so it can't come back.
import { afterEach, describe, expect, it, vi } from "vitest";
import { guestPass, guestPassOk, GUEST_PASS_MS } from "./guest-age.server";
import { engineState, sendEngineOrder, setEngineStopped } from "./signal-engine.server";
import { eventInstant } from "./sports-guide.server";
import {
  consumeLinkToken,
  linkTokenFresh,
  LINK_TOKEN_MS,
  newLinkToken,
} from "./telegram-link-token";
import { detectSubApp } from "@/sub-apps/detect";

afterEach(() => vi.unstubAllEnvs());

describe("a visitor's 18+ pass", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  it("is only good for that visitor, unchanged and in date", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
    const now = Date.now();
    const pass = guestPass(id, now);
    expect(guestPassOk(id, pass, now)).toBe(true);
    expect(guestPassOk("22222222-2222-4222-8222-222222222222", pass, now)).toBe(false);
    expect(guestPassOk(id, pass, now + GUEST_PASS_MS)).toBe(false);
    const [until, sig] = pass.split(".");
    expect(guestPassOk(id, `${Number(until) + 1}.${sig}`, now)).toBe(false);
    for (const v of [true, "true", "", null, undefined, {}, "1.2"])
      expect(guestPassOk(id, v, now)).toBe(false);
  });
  it("is never good when the server has no key", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(guestPassOk(id, guestPass(id))).toBe(false);
  });
});

describe("connecting Telegram", () => {
  function profiles(token: string | null) {
    const row = { telegram_link_token: token, telegram_chat_id: null as number | null };
    const admin = {
      from: () => ({
        update: (v: Partial<typeof row>) => {
          let want: unknown;
          const q: any = {
            eq: (k: string, x: unknown) => (k === "telegram_link_token" ? (want = x) : 0, q),
            select: async () => {
              if (row.telegram_link_token !== want) return { data: [], error: null };
              Object.assign(row, v);
              return { data: [{ id: "u" }], error: null };
            },
          };
          return q;
        },
      }),
    };
    return { row, admin };
  }
  it("a link works once, even when tapped twice at the same moment", async () => {
    const token = newLinkToken();
    const { row, admin } = profiles(token);
    const both = await Promise.all(
      [1, 2].map((id) => consumeLinkToken(admin, "u", token, { id, username: null })),
    );
    expect(both).toEqual([true, false]);
    expect(row.telegram_chat_id).toBe(1);
  });
  it("unlinking or a new link while Telegram is checked stops the old one", async () => {
    for (const now of [null, newLinkToken()]) {
      const { row, admin } = profiles(now);
      expect(await consumeLinkToken(admin, "u", newLinkToken(), { id: 1, username: null })).toBe(
        false,
      );
      expect(row).toEqual({ telegram_link_token: now, telegram_chat_id: null });
    }
  });
  it("links stop after a day, and keep the shape the bot reads", () => {
    const now = Date.now();
    const t = newLinkToken(now);
    expect(t).toMatch(/^t_[a-f0-9]{32}$/);
    expect(linkTokenFresh(t, now)).toBe(true);
    expect(linkTokenFresh(t, now + LINK_TOKEN_MS + 1000)).toBe(false);
    expect(linkTokenFresh(`t_${"ab".repeat(16)}`, now)).toBe(false);
    expect(linkTokenFresh(null)).toBe(false);
  });
});

describe("the PC's controls on the website", () => {
  const db = (fail: { read?: boolean; write?: boolean }, value = "true") => ({
    from: () => ({
      upsert: async () => ({ error: fail.write ? { message: "down" } : null }),
      select: () => ({
        eq: (_: string, key: string) => ({
          maybeSingle: async () =>
            fail.read
              ? { data: null, error: { message: "down" } }
              : { data: key.includes("stop") ? { value } : null, error: null },
        }),
      }),
    }),
  });
  it("a switch or an order that didn't save says so", async () => {
    await expect(setEngineStopped(db({ write: true }), true)).rejects.toThrow(/didn't save/);
    await expect(sendEngineOrder(db({ write: true }), "scan", "website")).rejects.toThrow(
      /didn't save/,
    );
    await expect(setEngineStopped(db({}), true)).resolves.toBeUndefined();
  });
  it("a switch that can't be read is unknown, never on", async () => {
    expect(await engineState(db({ read: true }))).toMatchObject({ stopKnown: false });
    expect(await engineState(db({}))).toMatchObject({ stopKnown: true, stopped: true });
    expect(await engineState(db({}, "false"))).toMatchObject({ stopKnown: true, stopped: false });
  });
});

describe("a kick-off on the next day", () => {
  it.each([
    ["2026-07-01T20:00:00Z", "12:30", "2026-07-02T11:30:00.000Z"],
    ["2026-03-28T20:00:00Z", "12:30", "2026-03-29T11:30:00.000Z"], // clocks go forward
    ["2026-10-24T20:00:00Z", "12:30", "2026-10-25T12:30:00.000Z"], // clocks go back
    ["2026-12-31T20:00:00Z", "12:30", "2027-01-01T12:30:00.000Z"],
  ])("posted %s for %s", (posted, at, want) =>
    expect(eventInstant(posted, at).toISOString()).toBe(want),
  );
  it.each([
    ["nonsense", "12:30"],
    ["2026-07-01T20:00:00Z", "25:00"],
    ["2026-07-01T20:00:00Z", "x"],
  ])("refuses %s %s", (posted, at) => expect(() => eventInstant(posted, at)).toThrow(/kick-off/));
});

it("a damaged preview cookie opens OG B0T itself", () => {
  for (const v of ["%", "%E0%A4%A", "%zz", "og-music%"])
    expect(detectSubApp({ cookie: `a=1; og_subapp=${v}` })).toBeNull();
});
