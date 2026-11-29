import { describe, expect, it, vi } from "vitest";

const calls: string[] = [];
let status = "member";
let memberLookupFails = false;
let typingReply: { ok: boolean; description?: string } = { ok: true };
vi.mock("./telegram-api.server", () => ({
  telegramApi: async (method: string) => {
    calls.push(method);
    if (method === "getMe") return { ok: true, result: { id: 7 } };
    if (method === "getChatMember")
      return memberLookupFails
        ? { ok: false, description: "Bad Request" }
        : { ok: true, result: { status } };
    if (method === "sendChatAction") return typingReply;
    return null;
  },
}));

import { gafferInChat, managedGroup, memberStatusIn } from "./telegram-worker.server";

/** One telegram_managed_groups row. */
function fakeDb(row: Record<string, unknown>) {
  const from = () => {
    let patch: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.update = (p: Record<string, unknown>) => ((patch = p), q);
    q.eq = () => {
      if (patch) {
        Object.assign(row, patch);
        patch = null;
        return Promise.resolve({ error: null });
      }
      return q;
    };
    q.maybeSingle = async () => ({ data: { ...row }, error: null });
    return q;
  };
  return { from };
}

describe("OG B0T's place in a group", () => {
  it("a stale 'left' is put right when Telegram says it's still in", async () => {
    const row = {
      chat_id: -100,
      chat_type: "supergroup",
      og_bot_present: false,
      active_workers: [],
    };
    const g = await managedGroup(fakeDb(row), -100);
    expect(g?.og_bot_present).toBe(true);
    expect(row.og_bot_present).toBe(true);
    expect(calls).toContain("getChatMember");
  });

  it("really gone stays gone, and Telegram is asked at most every 5 minutes", async () => {
    status = "left";
    calls.length = 0;
    const row = {
      chat_id: -200,
      chat_type: "supergroup",
      og_bot_present: false,
      active_workers: [],
    };
    expect((await managedGroup(fakeDb(row), -200))?.og_bot_present).toBe(false);
    expect((await managedGroup(fakeDb(row), -200))?.og_bot_present).toBe(false);
    expect(calls.filter((c) => c === "getChatMember")).toHaveLength(1);
    expect(memberStatusIn("administrator")).toBe(true);
    expect(memberStatusIn("kicked")).toBe(false);
  });

  it("when Telegram's member lookup fails, a silent typing action proves it's in", async () => {
    memberLookupFails = true;
    expect(await gafferInChat(-300)).toBe(true);
    // A connection that won't do that call can't say either way: never "gone".
    typingReply = { ok: false, description: "Method not allowed" };
    expect(await gafferInChat(-300)).toBeNull();
    typingReply = {
      ok: false,
      description: "Forbidden: bot is not a member of the supergroup chat",
    };
    expect(await gafferInChat(-300)).toBe(false);
    typingReply = { ok: true };
    memberLookupFails = false;
    status = "kicked";
    expect(await gafferInChat(-300)).toBe(false);
  });
});
