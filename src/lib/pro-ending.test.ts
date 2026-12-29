import { beforeEach, describe, expect, it, vi } from "vitest";
import { bossText, proEnding, reminderStep } from "./pro-ending";
import { planRanOut } from "./stripe-events.server";

const telegram = vi.hoisted(() => vi.fn(async (_m: string, _b: any) => ({ ok: true })));
vi.mock("./telegram-api.server", async (real) => ({
  ...(await real<typeof import("./telegram-api.server")>()),
  telegramApi: telegram,
}));
import { remindProEnding } from "./pro-ending.server";

const now = Date.parse("2027-09-20T12:00:00Z");
const inDays = (d: number) => new Date(now + d * 86_400_000).toISOString();
const sub = (user_id: string, d: number, stops = true, status = "active") => ({
  user_id,
  status,
  cancel_at_period_end: stops,
  current_period_end: inDays(d),
  environment: "live",
});

describe("who is ending", () => {
  it("lists a dated PRO and a plan that won't renew, once per member", () => {
    const roles = [
      { user_id: "a", expires_at: inDays(20) },
      { user_id: "b", expires_at: null },
    ];
    expect(proEnding(roles, [sub("a", 20), sub("b", 10)], now)).toEqual([
      { userId: "a", endsAt: inDays(20) },
      { userId: "b", endsAt: inDays(10) },
    ]);
  });
  it("leaves out renewing plans, lifetime PRO, later dates set by the Boss, and people without PRO", () => {
    const life = { user_id: "x", expires_at: null };
    expect(proEnding([life], [], now)).toEqual([]);
    expect(proEnding([life], [sub("x", 10, false)], now)).toEqual([]);
    expect(proEnding([life], [sub("x", 10), sub("x", 300, false)], now)).toEqual([]);
    expect(proEnding([life], [sub("x", 10), sub("x", 300)], now)).toEqual([]);
    expect(proEnding([{ user_id: "x", expires_at: inDays(300) }], [sub("x", 10)], now)).toEqual([]);
    expect(proEnding([], [sub("x", 10)], now)).toEqual([]);
    expect(proEnding([life], [sub("x", 31)], now)).toEqual([]);
    expect(proEnding([life], [sub("x", -1)], now)).toEqual([]);
  });
  it("steps weekly, then the last day", () => {
    expect([30, 21, 14, 7, 0.5].map((d) => reminderStep(inDays(d), now).kind)).toEqual([
      "w4", "w3", "w2", "w1", "1d",
    ]);
  });
  it("tells the Boss when a member can't be reminded", () => {
    const base = { name: "A", when: "in 7 days", endsAt: inDays(7) };
    expect(bossText({ ...base, linked: false })).toContain("You'll need to tell them");
    expect(bossText({ ...base, linked: true })).toContain("27 September 2027");
  });
});

it("knows a plan that ran out from one cancelled early", () => {
  const end = now / 1000;
  expect(planRanOut({ items: { data: [{ current_period_end: end }] } }, now)).toBe(true);
  expect(planRanOut({ current_period_end: end + 90 * 86_400 }, now)).toBe(false);
  expect(planRanOut({}, now)).toBe(false);
});

/** A small stand-in for the database: enough of the query builder for this job. */
function fakeDb(tables: Record<string, any[]>) {
  const keys = new Set<string>();
  return {
    from(table: string) {
      let rows = tables[table] ?? [];
      const q: any = {
        select: () => q,
        limit: () => q,
        eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
        is: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
        in: (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q),
        gt: (c: string, v: string) => ((rows = rows.filter((r) => r[c] && r[c] > v)), q),
        lte: (c: string, v: string) => ((rows = rows.filter((r) => r[c] && r[c] <= v)), q),
        insert: async (r: any) => {
          const k = JSON.stringify(r);
          if (keys.has(k)) return { error: { code: "23505" } };
          keys.add(k);
          return { error: null };
        },
        then: (ok: any) => ok({ data: rows, error: null }),
      };
      return q;
    },
  };
}

describe("sending", () => {
  beforeEach(() => telegram.mockClear());
  const db = () =>
    fakeDb({
      user_roles: [
        { user_id: "m1", role: "vip", expires_at: null },
        { user_id: "m2", role: "vip", expires_at: inDays(6) },
        { user_id: "boss", role: "boss", expires_at: null },
        { user_id: "boss", role: "admin", expires_at: null },
      ],
      subscriptions: [sub("m1", 13)],
      profiles: [
        { id: "m1", display_name: "<Ann>", telegram_username: "ann", telegram_chat_id: 11 },
        { id: "m2", display_name: "Bob", telegram_username: null, telegram_chat_id: null },
        { id: "boss", display_name: "Boss", telegram_username: null, telegram_chat_id: 99 },
      ],
    });
  it("reminds the member and the Boss once, and only again at the next step", async () => {
    const admin = db();
    expect(await remindProEnding(admin, now)).toBe(3);
    const to = telegram.mock.calls.map((c) => c[1].chat_id).sort();
    expect(to).toEqual([11, 99, 99]);
    const boss = telegram.mock.calls.map((c) => c[1]).filter((b) => b.chat_id === 99);
    const ann = boss.find((b) => b.text.includes("&lt;Ann&gt;"));
    expect(ann.reply_markup.inline_keyboard[0][0].url).toMatch(/\/admin\/users\/m1$/);
    expect(await remindProEnding(admin, now + 300_000)).toBe(0);
    expect(await remindProEnding(admin, now + 5.6 * 86_400_000)).toBeGreaterThan(0);
  });
});
