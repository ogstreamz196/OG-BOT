import { describe, expect, it } from "vitest";
import { floodNewsCurrencies, floodNewsPause } from "./flood-rules";

const T = Date.UTC(2026, 11, 10, 13, 30);
const cpi = { title: "CPI (MoM) (Nov)", currency: "USD", at: T, impact: "High" };
const claims = { title: "Initial Jobless Claims", currency: "USD", at: T, impact: "High" };

describe("flood news pause", () => {
  it("knows which currencies move each market", () => {
    expect(floodNewsCurrencies("XAUUSD").sort()).toEqual(["USD", "XAU"]);
    expect(floodNewsCurrencies("XAUEUR")).toContain("USD");
    expect(floodNewsCurrencies("BTCUSD")).toContain("USD");
    expect(floodNewsCurrencies("GBPJPY").sort()).toEqual(["GBP", "JPY"]);
    expect(floodNewsCurrencies("US30")).toEqual(["USD"]);
  });
  it("pauses 15 minutes before to 90 after CPI, 60 after other releases", () => {
    expect(floodNewsPause("XAUUSD", [cpi], T - 16 * 60_000)).toBeNull();
    expect(floodNewsPause("XAUUSD", [cpi], T - 10 * 60_000)).toMatch(/in 10 min/);
    expect(floodNewsPause("XAUUSD", [cpi], T + 80 * 60_000)).toMatch(/80 min ago/);
    expect(floodNewsPause("XAUUSD", [cpi], T + 91 * 60_000)).toBeNull();
    expect(floodNewsPause("XAUUSD", [claims], T + 59 * 60_000)).not.toBeNull();
    expect(floodNewsPause("XAUUSD", [claims], T + 61 * 60_000)).toBeNull();
  });
  it("ignores other currencies and lower impact", () => {
    expect(floodNewsPause("GBPJPY", [cpi], T)).toBeNull();
    expect(floodNewsPause("XAUUSD", [{ ...cpi, impact: "Medium" }], T)).toBeNull();
  });
});
