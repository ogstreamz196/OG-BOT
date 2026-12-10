import { describe, expect, it } from "vitest";
import type { Instrument } from "./trade-signal";
import {
  awaitingActual,
  marketSideFor,
  newsSurprise,
  newsVerdict,
  parseHubCalendar,
  releaseNumber,
  surpriseOf,
  type CalendarEvent,
} from "./trade-signal-extras";

const inst = (code: string, asset: Instrument["asset"]) => ({ code, asset, label: code }) as Instrument;
const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({ title: "CPI (MoM)", currency: "USD", at: 0, impact: "High", ...o });
const NOW = Date.UTC(2026, 11, 10, 14, 0);

describe("news surprise", () => {
  it("reads released numbers", () => {
    expect(releaseNumber("3.49M")).toBe(3.49);
    expect(releaseNumber("-0.1%")).toBe(-0.1);
    expect(releaseNumber("193K")).toBe(193);
    expect(releaseNumber(null)).toBeNaN();
    expect(releaseNumber("n/a")).toBeNaN();
  });
  it("hot CPI is good for the currency, a jobless-claims jump is bad, in-line and speeches say nothing", () => {
    expect(surpriseOf(ev({ actual: "0.4%", forecast: "0.3%" }))?.side).toBe(1);
    expect(surpriseOf(ev({ title: "Initial Jobless Claims", actual: "230K", forecast: "200K" }))?.side).toBe(-1);
    expect(surpriseOf(ev({ actual: "0.3%", forecast: "0.3%" }))).toBeNull();
    expect(surpriseOf(ev({ title: "Initial Jobless Claims", actual: "193K", forecast: "192K" }))).toBeNull(); // under 5%
    expect(surpriseOf(ev({ title: "Fed Chair Speaks", actual: "1", forecast: "0" }))).toBeNull();
    expect(surpriseOf(ev({ actual: null, forecast: "0.3%" }))).toBeNull();
  });
  it("maps a currency's news to each market", () => {
    expect(marketSideFor(inst("EURUSD", "forex"), "USD", 1)).toBe(-1);
    expect(marketSideFor(inst("USDJPY", "forex"), "USD", 1)).toBe(1);
    expect(marketSideFor(inst("XAUUSD", "metal"), "USD", 1)).toBe(-1);
    expect(marketSideFor(inst("BTCUSD", "crypto"), "USD", -1)).toBe(1);
    expect(marketSideFor(inst("US30", "index"), "USD", 1)).toBe(0);
    expect(marketSideFor(inst("GBPJPY", "forex"), "USD", 1)).toBe(0);
  });
  it("a hot US CPI 20 minutes ago is against a gold buy and with a gold sell; an hour and a half later it only informs", () => {
    const cpi = ev({ at: NOW - 20 * 60_000, actual: "0.5%", forecast: "0.3%" });
    const s = newsSurprise([cpi], inst("XAUUSD", "metal"), NOW);
    expect(s.push).toBe(-1);
    expect(newsVerdict("BUY", s.push)).toBe("against");
    expect(newsVerdict("SELL", s.push)).toBe("with");
    const later = newsSurprise([cpi], inst("XAUUSD", "metal"), NOW + 70 * 60_000);
    expect(later.push).toBe(0);
    expect(later.notes[0]).toMatch(/higher than expected, good for USD/);
    expect(newsVerdict("BUY", later.push)).toBeNull();
  });
  it("asks for the number only for a real release just out without one", () => {
    expect(awaitingActual([ev({ at: NOW - 5 * 60_000, actual: null, forecast: "0.3%" })], NOW)).toBe(true);
    expect(awaitingActual([ev({ at: NOW - 30_000, actual: null, forecast: "0.3%" })], NOW)).toBe(false);
    expect(awaitingActual([ev({ at: NOW - 5 * 60_000, actual: "0.3%", forecast: "0.3%" })], NOW)).toBe(false);
    expect(awaitingActual([ev({ title: "FOMC Press Conference", at: NOW - 5 * 60_000 })], NOW)).toBe(false);
  });
  it("parses the hub calendar and skips bad rows", () => {
    const out = parseHubCalendar({ events: [{ at: NOW, currency: "usd", title: "CPI", impact: "High", actual: "0.2%", forecast: "0.2%", previous: null }, { at: "x", currency: "USD", title: "Bad" }] });
    expect(out).toEqual([{ title: "CPI", currency: "USD", at: NOW, impact: "High", actual: "0.2%", forecast: "0.2%", previous: null }]);
    expect(parseHubCalendar(null)).toEqual([]);
  });
});
