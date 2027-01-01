import { expect, it } from "vitest";
import { messengerBots } from "./messenger-embed";
it("only opts the Bots page into Messenger presentation", () => {
  expect(messengerBots("/bots", "?embed=messenger")).toBe(true);
  expect(messengerBots("/bots", "")).toBe(false);
  expect(messengerBots("/bots", "?embed=unknown")).toBe(false);
  expect(messengerBots("/admin", "?embed=messenger")).toBe(false);
});
