import { beforeEach, describe, expect, test, vi } from "vitest";

const closed = vi.hoisted(() => ({ modes: [] as string[] }));
vi.mock("./mt5-autotrade.server", () => ({
  openMt5Positions: async () => [{ id: "a", ticket: "1", profit: 2 }],
  closeMt5Positions: async (_a: unknown, mode: string) => (closed.modes.push(mode), 1),
  realBalance: async () => null,
}));
vi.mock("./signal-chat.server", () => ({ signalsChatId: async () => null }));

import { boardFor, bossKeyboard, tradingRights, type Board } from "./copy-settings-bot.server";
import { closeTradesReply, closeTradesTap } from "./close-trades.server";
import { copierKeysReply, copierKeysTap } from "./copier-keys.server";
import { pcReply, pcTap } from "./pc-engine-bot.server";
import { resetReply, resetTap } from "./purge-bot.server";

const BOSS = 41,
  ADMIN = 42,
  MEMBER = 43,
  UNLINKED = 44;

function fakeDb(
  list: unknown = [
    { telegramId: ADMIN, userId: "admin", name: "helper" },
    { telegramId: UNLINKED, userId: "gone" },
  ],
) {
  const tables: Record<string, Record<string, unknown>[]> = {
    site_content: [{ key: "telegram.bot_admins", value: JSON.stringify(list) }],
    profiles: [
      { id: "boss", telegram_chat_id: BOSS },
      { id: "admin", telegram_chat_id: ADMIN, telegram_username: "helper" },
      { id: "member", telegram_chat_id: MEMBER, telegram_username: "helper" },
    ],
    user_roles: [{ user_id: "boss", role: "admin" }],
  };
  const audit: Record<string, unknown>[] = [];
  const from = (t: string) => {
    let rows = tables[t] ?? [];
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      insert: async (r: Record<string, unknown>) => (t === "boss_audit_log" && audit.push(r), {}),
      then: (done: (v: unknown) => void) => done({ data: rows, error: null }),
    };
    for (const m of ["in", "not", "like", "gte", "order", "limit"]) q[m] = () => q;
    return q;
  };
  return { db: { from }, tables, audit };
}

beforeEach(() => void (closed.modes = []));

describe("the trading buttons", () => {
  test("the Boss and a listed account number, nobody else", async () => {
    const { db } = fakeDb();
    expect(await tradingRights(db, BOSS)).toEqual({ ok: true, boss: true, userId: "boss" });
    expect(await tradingRights(db, ADMIN)).toEqual({ ok: true, boss: false, userId: "admin" });
    // The same @name on another account, and a listed number with no linked member.
    expect((await tradingRights(db, MEMBER)).ok).toBe(false);
    expect((await tradingRights(db, UNLINKED)).ok).toBe(false);
    const other = fakeDb([{ telegramId: MEMBER, userId: "admin" }]);
    expect((await tradingRights(other.db, MEMBER)).ok).toBe(false);
  });

  test("taking someone off the list counts at once", async () => {
    const { db, tables } = fakeDb();
    expect((await tradingRights(db, ADMIN)).ok).toBe(true);
    tables.site_content[0].value = "[]";
    expect((await tradingRights(db, ADMIN)).ok).toBe(false);
  });

  test("a database that can't be read gives nobody but the Boss anything", async () => {
    const broken = {
      from: () => {
        throw new Error("down");
      },
    };
    expect(await tradingRights(broken, ADMIN)).toEqual({ ok: false, boss: false });
  });

  test("a bot admin closes trades and the log names them; a member can't", async () => {
    const { db, audit } = fakeDb();
    expect(await closeTradesReply(db, MEMBER, "/close")).toBeNull();
    expect((await closeTradesTap(db, MEMBER, "ct:go:all")).panel).toBeNull();
    expect(closed.modes).toEqual([]);
    expect(await closeTradesReply(db, ADMIN, "/close")).not.toBeNull();
    await closeTradesTap(db, ADMIN, "ct:go:all");
    expect(closed.modes).toEqual(["all"]);
    expect(audit[0]).toMatchObject({ actor_id: "admin", action: "close_all" });
  });

  test("the PC, the purge and members' keys stay with the Boss", async () => {
    const { db } = fakeDb();
    expect(await pcReply(db, ADMIN, "/pc")).toBeNull();
    expect(await pcTap(db, ADMIN, "pc:do:shutdown")).toEqual({ toast: "Boss only.", panel: null });
    expect(await resetReply(db, ADMIN, "/reset")).toBeNull();
    expect((await resetTap(db, ADMIN, "rs:go:1000")).toast).toContain("Only the Boss");
    expect(await copierKeysReply(db, ADMIN, "/users")).toBeNull();
    expect((await copierKeysTap(db, ADMIN, "ck:list")).toast).toContain("Only the Boss");
    const labels = (boss: boolean) =>
      bossKeyboard("go", boss)
        .keyboard.flat()
        .map((b) => b.text)
        .join();
    expect(labels(false)).not.toMatch(/Purge|users/);
    expect(labels(false)).toContain("Close trades");
    expect(labels(true)).toMatch(/users.*Purge/);
  });

  test("the rebate and month costs show to the Boss only", () => {
    const board = {
      status: [],
      account: { balance: 1, rebate: { gbp: 1, lots: 1 }, month: {} },
    } as unknown as Board;
    expect(boardFor(board, true)).toBe(board);
    expect(boardFor(board, false)?.account).toEqual({ balance: 1 });
  });
});
