import { describe, expect, it } from "vitest";
import { resetPanel } from "./purge-bot.server";

// The Boss, 2026-12-02: "keep it simple: purge to balance or purge to 500, then confirm".
describe("purge card with a connected real account", () => {
  it("offers purge to the account balance first, then purge to $500", () => {
    const p = resetPanel(4321, null, { realBalance: 4321 });
    const rows = p.reply_markup.inline_keyboard;
    expect(rows[0]?.[0]).toMatchObject({
      text: "💰 Purge to balance $4,321",
      callback_data: "rs:ask:4321",
    });
    expect(rows[1]?.[0]).toMatchObject({ text: "🧹 Purge to $500", callback_data: "rs:ask:500" });
    expect(rows[0]?.[0]?.text).not.toMatch(/real account/i);
  });
  it("only purge to $500 when no account is connected", () => {
    const p = resetPanel(1000, null);
    const texts = p.reply_markup.inline_keyboard.flat().map((b) => b.text);
    expect(texts).toEqual(["🧹 Purge to $500", "✖️ Close"]);
  });
});
