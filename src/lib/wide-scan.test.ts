import { describe, expect, it } from "vitest";
import { codeForVantage, nextBatch, practiceMarkets } from "./wide-scan";

const sym = (name: string, path = "Forex\\Majors", tradeMode = 4, description = "") => ({
  name,
  path,
  digits: 5,
  contract: 100000,
  tradeMode,
  description,
});
const BS = { US30: "DJ30.r", NATGAS: "NG-Cr", EURUSD: "EURUSD" };

describe("wide scan", () => {
  it("maps Vantage names to OG B0T codes", () => {
    expect(codeForVantage("DJ30.r", BS)).toBe("US30");
    expect(codeForVantage("NG-Cr", BS)).toBe("NATGAS");
    expect(codeForVantage("GBPCAD+", BS)).toBe("GBPCAD");
    expect(codeForVantage("x", BS)).toBeNull();
  });
  it("keeps understood, tradeable, non-share markets not already posted", () => {
    const list = practiceMarkets(
      [
        sym("GBPCAD"),
        sym("GBPCAD.r"),
        sym("EURUSD"),
        sym("AAPL", "Share CFDs\\US"),
        sym("CADCHF", "Forex\\Minors", 0),
        sym("ZZZZZZ"),
        sym("AUDCAD"),
      ],
      { brokerSymbols: BS, skip: new Set(["EURUSD"]), understood: (c) => c !== "ZZZZZZ" },
    );
    expect(list).toEqual(["AUDCAD", "GBPCAD"]);
  });
  it("walks the list in turn", () => {
    expect(nextBatch([1, 2, 3, 4, 5], 0, 2)).toEqual({ batch: [1, 2], cursor: 2 });
    expect(nextBatch([1, 2, 3, 4, 5], 4, 2)).toEqual({ batch: [5, 1], cursor: 1 });
    expect(nextBatch([1, 2], 0, 5)).toEqual({ batch: [1, 2], cursor: 0 });
    expect(nextBatch([], 3, 2)).toEqual({ batch: [], cursor: 0 });
  });
});
