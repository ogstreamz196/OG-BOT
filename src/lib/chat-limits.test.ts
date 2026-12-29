import { describe, expect, it, vi } from "vitest";
import { allowChat, CHAT_LIMITS, TOO_FAST } from "./chat-limits";
import { limitChat } from "./chat-limits.server";
import { ogErrorMessage } from "./og-error-message";

const adminWith = (role: string) => ({
  from: vi.fn(() => ({ select: () => ({ eq: async () => ({ data: [{ role }], error: null }) }) })),
});

describe("chat limits", () => {
  it("stops a burst, then lets them back in a minute later", () => {
    const t = 1_000_000;
    for (let i = 0; i < CHAT_LIMITS.ask.minute; i++) expect(allowChat("ask", "a", t)).toBe(true);
    expect(allowChat("ask", "a", t)).toBe(false);
    expect(allowChat("ask", "b", t)).toBe(true);
    expect(allowChat("forum", "a", t)).toBe(true);
    expect(allowChat("ask", "a", t + 60_001)).toBe(true);
  });
  it("stops the day's total and forgets it a day later", () => {
    let t = 1_000_000;
    for (let i = 0; i < CHAT_LIMITS.voice.day; i++) allowChat("voice", "d", (t += 20_000));
    expect(allowChat("voice", "d", t + 120_000)).toBe(false);
    expect(allowChat("voice", "d", t + 25 * 3_600_000)).toBe(true);
  });
  it("has no limit for the Boss", async () => {
    const boss = adminWith("boss");
    const member = adminWith("vip");
    for (let i = 0; i < 40; i++) await limitChat(boss, "ask", "the-boss");
    for (let i = 0; i < CHAT_LIMITS.ask.minute; i++) await limitChat(member, "ask", "member");
    expect(member.from).not.toHaveBeenCalled();
    await expect(limitChat(member, "ask", "member")).rejects.toThrow(TOO_FAST);
  });
  it("is told to the member in OG B0T's voice", () => {
    expect(ogErrorMessage(new Error(TOO_FAST))).toContain("Give me a minute");
  });
});
