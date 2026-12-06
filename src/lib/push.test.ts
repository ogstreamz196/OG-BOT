import { describe, expect, it } from "vitest";
import { closedPush, daysPush, outcomePush, prefsFrom, signalPush } from "./push";
import { daysWarning, newKey } from "./copier-keys";

describe("app notifications", () => {
  it("turns every switch on unless the member turned it off", () => {
    expect(prefsFrom(null)).toEqual({ signal: true, tp: true, stop: true, closed: true, days: true });
    expect(prefsFrom({ signal: false, junk: 1 }).signal).toBe(false);
  });

  it("words each notification", () => {
    expect(signalPush({ id: "x", label: "Bitcoin", direction: "BUY", entry: 1, stop: 0.9, tp1: 1.2 })).toMatchObject({
      kind: "signal",
      title: "🟢 BUY Bitcoin",
      body: "Entry 1 · Stop 0.9 · TP 1.2",
    });
    expect(outcomePush({ id: "x", label: "Gold", direction: "SELL", status: "tp2" })?.title).toBe(
      "🎯 Gold hit take profit 2",
    );
    expect(outcomePush({ id: "x", label: "Gold", direction: "SELL", status: "stopped" })?.kind).toBe("stop");
    expect(outcomePush({ id: "x", label: "Gold", direction: "SELL", status: "open" })).toBeNull();
    expect(closedPush({ id: "1", symbol: "XAUUSD", direction: "BUY", net: -2.5 }).title).toBe(
      "🔻 XAUUSD buy closed −$2.50",
    );
    expect(daysPush(1, "2026-12-08T00:00:00Z").title).toBe("⏳ 1 day of bot access left");
    expect(daysPush(0, "2026-12-08T00:00:00Z").title).toBe("⛔ Your bot access has run out");
  });

  it("warns about days once at 3 or fewer and once more at the end", () => {
    const now = Date.parse("2026-12-05T00:00:00Z");
    const key = { ...newKey("abcdef0123456789", "Sam", 2, now), userId: "00000000-0000-0000-0000-000000000001" };
    const first = daysWarning(key, now);
    expect(first).toEqual({ days: 2, mark: key.expiresAt });
    expect(daysWarning({ ...key, daysWarned: first!.mark }, now)).toBeNull();
    const after = daysWarning({ ...key, daysWarned: first!.mark }, now + 3 * 86_400_000);
    expect(after).toEqual({ days: 0, mark: `${key.expiresAt}:0` });
    expect(daysWarning({ ...key, expiresAt: new Date(now + 10 * 86_400_000).toISOString() }, now)).toBeNull();
    expect(daysWarning({ ...key, userId: undefined }, now)).toBeNull();
  });
});

import { memberOptionReply, COPY_ONLY_KEYBOARD } from "./copier-keys";

describe("Copy Trader B0T options", () => {
  it("offers the website version, results, app alerts and unlink", () => {
    const texts = COPY_ONLY_KEYBOARD.keyboard.flat().map((b) => b.text);
    expect(texts).toEqual(["📈 Copy trading", "🌐 Site version", "📊 Results", "🔔 App alerts", "🔓 Unlink Telegram"]);
    expect(memberOptionReply("🌐 Site version")?.reply_markup.inline_keyboard[0][0].url).toBe(
      "https://signals.ogbot.co.uk/signals",
    );
    expect(memberOptionReply("/unlink")?.reply_markup.inline_keyboard[0][0].callback_data).toBe("mc:unlinkyes");
    expect(memberOptionReply("hello")).toBeNull();
  });
});
