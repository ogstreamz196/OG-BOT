import { describe, expect, it } from "vitest";
import { balancePush, closedPush, daysPush, outcomePush, prefsFrom, signalPush } from "./push";
import { balanceAlert, daysWarning, newKey } from "./copier-keys";

describe("app notifications", () => {
  it("turns every switch on unless the member turned it off", () => {
    expect(prefsFrom(null)).toEqual({
      signal: true,
      tp: true,
      stop: true,
      closed: true,
      days: true,
      balance: true,
    });
    expect(prefsFrom({ signal: false, junk: 1 }).signal).toBe(false);
    expect(prefsFrom({ balance: false }).balance).toBe(false);
  });

  it("words the low-balance notification by whether trading has stopped", () => {
    const under = balancePush(12.5, 20);
    expect(under.kind).toBe("balance");
    expect(under.title).toBe("⚠️ Trading paused: low balance");
    expect(under.body).toContain("under 20");
    const near = balancePush(23, 20);
    expect(near.title).toBe("⚠️ Your balance is getting low");
    expect(near.body).toContain("stops opening trades under 20");
    // One tag for the whole low spell, so repeats replace rather than stack.
    expect(under.tag).toBe(near.tag);
  });

  it("words each notification", () => {
    expect(
      signalPush({ id: "x", label: "Bitcoin", direction: "BUY", entry: 1, stop: 0.9, tp1: 1.2 }),
    ).toMatchObject({
      kind: "signal",
      title: "🟢 BUY Bitcoin",
      body: "Entry 1 · Stop 0.9 · TP 1.2",
    });
    expect(outcomePush({ id: "x", label: "Gold", direction: "SELL", status: "tp2" })?.title).toBe(
      "🎯 Gold hit take profit 2",
    );
    expect(
      outcomePush({ id: "x", label: "Gold", direction: "SELL", status: "stopped" })?.kind,
    ).toBe("stop");
    expect(outcomePush({ id: "x", label: "Gold", direction: "SELL", status: "open" })).toBeNull();
    expect(closedPush({ id: "1", symbol: "XAUUSD", direction: "BUY", net: -2.5 }).title).toBe(
      "🔻 XAUUSD buy closed −$2.50",
    );
    expect(daysPush(1, "2026-12-08T00:00:00Z").title).toBe("⏳ 1 day of bot access left");
    expect(daysPush(0, "2026-12-08T00:00:00Z").title).toBe("⛔ Your bot access has run out");
  });

  it("warns about days once at 3 or fewer and once more at the end", () => {
    const now = Date.parse("2026-12-05T00:00:00Z");
    const key = {
      ...newKey("abcdef0123456789", "Sam", 2, now),
      userId: "00000000-0000-0000-0000-000000000001",
    };
    const first = daysWarning(key, now);
    expect(first).toEqual({ days: 2, mark: key.expiresAt });
    expect(daysWarning({ ...key, daysWarned: first!.mark }, now)).toBeNull();
    const after = daysWarning({ ...key, daysWarned: first!.mark }, now + 3 * 86_400_000);
    expect(after).toEqual({ days: 0, mark: `${key.expiresAt}:0` });
    expect(
      daysWarning({ ...key, expiresAt: new Date(now + 10 * 86_400_000).toISOString() }, now),
    ).toBeNull();
    expect(daysWarning({ ...key, userId: undefined }, now)).toBeNull();
  });

  it("warns once when the balance goes low and re-arms when it recovers", () => {
    const now = Date.now();
    const key = {
      ...newKey("abcdef0123456789", "Sam", 30, now),
      userId: "00000000-0000-0000-0000-000000000001",
    };
    // No balance reported yet, or a zero reading: never warns.
    expect(balanceAlert(key)).toBeNull();
    expect(balanceAlert({ ...key, balance: 0 })).toBeNull();
    // First drop under the warn level.
    expect(balanceAlert({ ...key, balance: 18 })).toEqual({ action: "warn", balance: 18 });
    // Already warned for this spell: nothing.
    expect(balanceAlert({ ...key, balance: 15, balanceWarned: "low" })).toBeNull();
    // Recovered above the warn level: clear the mark so a later drop warns again.
    expect(balanceAlert({ ...key, balance: 40, balanceWarned: "low" })).toEqual({
      action: "clear",
    });
    // Healthy and never warned: nothing to do.
    expect(balanceAlert({ ...key, balance: 40 })).toBeNull();
    // A switched-off key is never notified.
    expect(balanceAlert({ ...key, balance: 10, userId: undefined })).toBeNull();
  });
});

import {
  memberOptionReply,
  isControlButton,
  COPY_ONLY_KEYBOARD,
  START_BUTTON,
  STOP_BUTTON,
  LOT_BUTTON,
} from "./copier-keys";

describe("Copy Trader B0T options", () => {
  it("offers the controls, website version, results, app alerts and unlink", () => {
    const texts = COPY_ONLY_KEYBOARD.keyboard.flat().map((b) => b.text);
    expect(texts).toEqual([
      "📈 Copy trading",
      START_BUTTON,
      STOP_BUTTON,
      LOT_BUTTON,
      "🌐 Site version",
      "📊 Results",
      "🔔 App alerts",
      "🔓 Unlink Telegram",
    ]);
    // The control buttons are recognised; other text isn't.
    expect(isControlButton(START_BUTTON)).toBe(true);
    expect(isControlButton(LOT_BUTTON)).toBe(true);
    expect(isControlButton("🌐 Site version")).toBe(false);
    expect(memberOptionReply("🌐 Site version")?.reply_markup.inline_keyboard[0][0].url).toBe(
      "https://signals.ogbot.co.uk/signals",
    );
    expect(memberOptionReply("/unlink")?.reply_markup.inline_keyboard[0][0].callback_data).toBe(
      "mc:unlinkyes",
    );
    expect(memberOptionReply("hello")).toBeNull();
  });
});
