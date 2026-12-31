import { beforeEach, describe, expect, it, vi } from "vitest";

const it_ = vi.hoisted(() => ({
  role: "admin",
  run: async (_t: string[]) =>
    ({ reply: "hi", coin_balance: 0 }) as { reply: string; coin_balance: number },
}));
vi.mock("@/lib/og-chat.server", () => ({
  runOgChat: (_d: unknown, _c: unknown, _o: unknown, trace: string[]) => it_.run(trace),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({ eq: async () => ({ data: [{ role: it_.role }], error: null }) }),
    }),
  },
}));
import { runOgChatNoted } from "@/lib/hidden-note.server";

const ask = () => runOgChatNoted({} as never, { userId: "u" });

describe("the Hidden note in Ask OG B0T", () => {
  beforeEach(() => {
    it_.role = "admin";
  });
  it("says nothing when the reply went fine", async () => {
    it_.run = async () => ({ reply: "alright", coin_balance: 0 });
    expect((await ask()).hidden).toBeUndefined();
  });
  it("tells the Boss who failed, and nobody else", async () => {
    it_.run = async (t) => {
      t.push("openrouter/x: error 503");
      throw new Error("All AI providers are busy");
    };
    const boss = await ask().catch((e) => e);
    expect(boss.message).toBe("All AI providers are busy");
    expect(boss.hidden).toContain("openrouter/x: error 503");
    it_.role = "member";
    const member = await ask().catch((e) => e);
    expect(member.message).toBe("All AI providers are busy");
    expect(member.hidden).toBeNull();
  });
  it("notices an empty answer", async () => {
    it_.run = async () => ({ reply: "…", coin_balance: 0 });
    expect((await ask()).hidden).toContain("came back empty");
    it_.role = "vip";
    expect((await ask()).hidden).toBeUndefined();
  });
});
