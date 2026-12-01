import { describe, expect, it } from "vitest";
import { buildSystemPrompt, ensureMildFlavour } from "./og-persona.server";
import {
  NUDGE_MARK,
  awakeHours,
  chatNudgeDue,
  dueForNudge,
  lastOf,
  pickNudge,
  quietFor,
} from "./og-idle-nudge.server";

const user = { display_name: null, email: null, coin_balance: 0, is_admin: false, is_vip: false };
const base = { mode: "og" as const, bossScript: null, bossVoice: null, bossDictionary: null, user };

describe("medium Foul Mouth", () => {
  it("Foul Mouth on is full savage everywhere again (the Boss, 2026-12-01)", () => {
    const everyday = buildSystemPrompt({ ...base, foulMouth: true });
    expect(everyday).toContain("filthy British mouth");
    expect(everyday).not.toContain("turned to MEDIUM");
    expect(buildSystemPrompt({ ...base, foulMouth: true, level: 0 })).toContain(
      "filthy British mouth",
    );
    expect(buildSystemPrompt({ ...base, foulMouth: false })).not.toContain("filthy British mouth");
  });

  it("no polite first reply with Foul Mouth on", () => {
    expect(buildSystemPrompt({ ...base, foulMouth: true, firstReply: true })).not.toContain(
      "FIRST MESSAGE",
    );
  });

  it("adds a mild swear only now and then, never to a reply that already has one", () => {
    expect(ensureMildFlavour("Here you go.", () => 0.9)).toBe("Here you go.");
    expect(ensureMildFlavour("Here you go.", () => 0.1)).not.toBe("Here you go.");
    expect(ensureMildFlavour("Bloody hell, here.", () => 0.1)).toBe("Bloody hell, here.");
  });
});

describe("the I'm bored nudge", () => {
  const now = Date.parse("2026-11-03T14:00:00Z");
  const at = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

  it("goes once, an hour after the last message", () => {
    const rows = [
      { user_id: "a", role: "assistant", content: "hi", created_at: at(70) },
      { user_id: "b", role: "user", content: "yo", created_at: at(30) },
      { user_id: "c", role: "assistant", content: "bored" + NUDGE_MARK, created_at: at(90) },
      { user_id: "d", role: "user", content: "old", created_at: at(60 * 30) },
    ];
    expect(dueForNudge(rows, now)).toEqual(["a"]);
  });

  it("is polite: a Bitcoin fact and a question, no swearing, no gold", () => {
    for (let i = 0; i < 20; i++) {
      const n = pickNudge(() => i / 20, 75 * 60_000);
      expect(n).toMatch(/bitcoin|BTC|satoshi/i);
      expect(n).not.toMatch(/\bgold\b|XAU/i);
      expect(n).not.toMatch(/fuck|shit|dick|twat|bloody|roast/i);
    }
  });

  it("says how long it's really been quiet (31 minutes isn't an hour)", () => {
    expect(quietFor(31 * 60_000)).toBe("31 minutes");
    expect(quietFor(60 * 60_000)).toBe("an hour");
    expect(quietFor(63 * 60_000)).toBe("an hour");
    expect(quietFor(95 * 60_000)).toBe("1 hour 35 minutes");
    expect(quietFor(125 * 60_000)).toBe("2 hours 5 minutes");
    expect(quietFor(180 * 60_000)).toBe("3 hours");
    // The "nobody's said a word" opener (index 3 of 5) names the real time.
    const n = pickNudge(() => 0.6, 95 * 60_000);
    expect(n).toContain("Nobody's said a word for 1 hour 35 minutes");
    // Without a known quiet time, no opener names one.
    for (let i = 0; i < 20; i++) expect(pickNudge(() => i / 20)).not.toContain("{quiet}");
    expect(pickNudge(() => 0.6)).not.toMatch(/Nobody's said a word/);
  });

  it("group chat counts as activity, not just signal cards", () => {
    const at = Date.parse("2026-11-05T20:04:00Z");
    const card = Date.parse("2026-11-05T18:50:00Z");
    const chat = Date.parse("2026-11-05T19:33:00Z");
    // The screenshot: a card at 18:50, people chatting at 19:33, 20:04 now.
    expect(chatNudgeDue(lastOf([card, chat]), null, at)).toBe(false);
    expect(lastOf([card, NaN])).toBe(card);
    expect(lastOf([NaN])).toBeNaN();
  });

  it("only in the daytime, UK time", () => {
    expect(awakeHours(Date.parse("2026-11-03T14:00:00Z"))).toBe(true);
    expect(awakeHours(Date.parse("2026-11-03T23:30:00Z"))).toBe(false);
  });
});

describe("the signals chat's I'm bored message", () => {
  const now = Date.parse("2026-11-03T14:00:00Z");
  const ago = (m: number) => now - m * 60_000;
  it("goes after an hour of quiet, then at most once an hour", () => {
    expect(chatNudgeDue(ago(30), null, now)).toBe(false);
    expect(chatNudgeDue(ago(61), null, now)).toBe(true);
    expect(chatNudgeDue(ago(200), new Date(ago(20)).toISOString(), now)).toBe(false);
    expect(chatNudgeDue(ago(200), new Date(ago(61)).toISOString(), now)).toBe(true);
    expect(chatNudgeDue(NaN, null, now)).toBe(true);
  });
});

describe("the dictionary (the Boss, 2026-12-01)", () => {
  it("always carries OG B0T's own words: PRO not VIP, cuss not roast", async () => {
    const { OG_DICTIONARY } = await import("./og-persona.server");
    const p = buildSystemPrompt({ ...base, foulMouth: true });
    expect(p).toContain(OG_DICTIONARY);
    expect(OG_DICTIONARY).toContain('never "VIP"');
  });
  it("never sends a pasted code dump or the stale June dictionary", async () => {
    const { usableOverride } = await import("./og-persona.server");
    expect(usableOverride("OG BOT — CODE BACKUP\n# FILE: src/routes/og-bot.tsx")).toBeNull();
    expect(
      usableOverride('import a from "b";\nconst x = 1;\nexport const y = () => {\nreturn 2;'),
    ).toBeNull();
    expect(usableOverride("OG = the boss; Sonix = the platform")).toBeNull();
    expect(usableOverride("Foul-mouthed, confident, warm.")).toBe("Foul-mouthed, confident, warm.");
    const p = buildSystemPrompt({
      ...base,
      foulMouth: true,
      bossScript: "OG BOT — CODE BACKUP\n# FILE: x",
    });
    expect(p).not.toContain("CODE BACKUP");
  });
});
