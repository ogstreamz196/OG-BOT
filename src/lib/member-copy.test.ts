import { describe, expect, it } from "vitest";
import { connectProblem, memberLot, parseMemberCopy, publicView } from "./member-copy";

describe("memberLot (the Boss's bands, 2026-12-01)", () => {
  it("25%: 0.01 per $200, 0.01 to 0.05, gold always 0.01", () => {
    expect(memberLot(150, 25, "EURUSD")).toBe(0.01);
    expect(memberLot(650, 25, "EURUSD")).toBe(0.03);
    expect(memberLot(5000, 25, "GBPJPY")).toBe(0.05);
    expect(memberLot(5000, 25, "XAUUSD")).toBe(0.01);
  });
  it("50%: only over $500, 0.1 per $500, 0.1 to 0.5, gold always 0.1", () => {
    expect(memberLot(400, 50, "EURUSD")).toBe(0.02); // falls back to the 25% band
    expect(memberLot(500, 50, "EURUSD")).toBe(0.02); // not above $500
    expect(memberLot(1200, 50, "EURUSD")).toBe(0.2);
    expect(memberLot(9000, 50, "AUDNZD")).toBe(0.5);
    expect(memberLot(9000, 50, "XAUUSD")).toBe(0.1);
    expect(memberLot(9000, 50, "NAS100")).toBe(0.1);
  });
  it("nothing without a balance", () => {
    expect(memberLot(null, 25, "EURUSD")).toBeNull();
  });
});

describe("storage and the form", () => {
  it("never shows the key", () => {
    const c = parseMemberCopy(
      JSON.stringify({
        tok: "sealed",
        acct: "a1",
        login: "123",
        server: "S",
        on: true,
        risk: 50,
        balance: 800,
      }),
    );
    const v = publicView(c);
    expect(JSON.stringify(v)).not.toContain("sealed");
    expect(v.linked && v.lotNow.fx).toBe(0.1);
  });
  it("explains a bad form in plain words", () => {
    expect(connectProblem({ token: "x", login: "1", password: "p", server: "s" })).toMatch(
      /MetaApi token/,
    );
    const token = `${"a".repeat(40)}.${"b".repeat(60)}.${"c".repeat(40)}`;
    expect(
      connectProblem({
        token,
        login: "12345678",
        password: "secret1",
        server: "VantageInternational-Live 3",
      }),
    ).toBeNull();
  });
});

describe("the two ways to copy (paid cloud and free PC)", () => {
  it("shows both, the difference, and the PC steps for Python or the app", async () => {
    const { copyWaysText, memberCardButtons, publicView } = await import("./member-copy");
    const t = copyWaysText("https://ogbot.co.uk");
    expect(t).toContain("☁️ CLOUD (MetaApi, paid)");
    expect(t).toContain("🖥 FREE (on your own Windows PC)");
    expect(t).toContain("your computer can be OFF");
    expect(t).toContain("only copies while your PC is on");
    expect(t).toContain("START OG SIGNAL BOT.bat");
    expect(t).toContain("Connect this PC");
    expect(t).not.toContain("OGSignalBot.exe");
    const z = copyWaysText("https://ogbot.co.uk", true);
    expect(z).toContain("OGSignalBot.exe");
    expect(z).not.toContain("START OG SIGNAL BOT.bat");
    expect(t.length).toBeLessThan(4000);
    const b = memberCardButtons(publicView(null), "https://ogbot.co.uk");
    expect(b.inline_keyboard.flat().map((x) => ("url" in x ? x.url : ""))).toEqual([
      "https://ogbot.co.uk/copy",
      "https://ogbot.co.uk/copier",
    ]);
  });
});
