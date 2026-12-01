import { describe, expect, it } from "vitest";
import { DEFAULT_ENGINE_CONFIG } from "./engine-config";
import { allowedAction } from "./trading-switches.functions";

// Every button on the Boss's copy card must be accepted by the website's switch list, so the card and the
// website can never disagree about what a tap does.
describe("copy card wiring", () => {
  it("every card button is an action the website and Telegram both accept", async () => {
    const { panelKeyboard } = await import("./copy-settings-bot.server");
    const kb = panelKeyboard({}, DEFAULT_ENGINE_CONFIG.strategies, {
      group: DEFAULT_ENGINE_CONFIG.group,
      status: [],
    });
    const data = kb.inline_keyboard
      .flat()
      .map((b) => b.callback_data)
      .filter((d) => d !== "cs:noop" && d !== "cs:refresh");
    const refused = data.filter((d) => !allowedAction(d));
    expect(refused).toEqual([]);
  });
});
