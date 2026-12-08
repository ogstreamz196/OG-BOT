import { describe, expect, it } from "vitest";
import { capRoom, cashForPence, cleanAppId, cleanOrderId, parseApps, uuidFromHex } from "./og-cash";

describe("O.G CA$H for apps", () => {
  it("prices 5 O.G CA$H per £0.99, rounded up", () => {
    expect(cashForPence(99)).toBe(5);
    expect(cashForPence(100)).toBe(10);
    expect(cashForPence(499)).toBe(30);
    expect(cashForPence(0)).toBe(0);
  });
  it("cleans ids", () => {
    expect(cleanAppId("Squishi")).toBe("squishi");
    expect(cleanAppId("bad id")).toBeNull();
    expect(cleanOrderId("order_123:a")).toBe("order_123:a");
    expect(cleanOrderId("x".repeat(81))).toBeNull();
  });
  it("keeps each app's daily cap", () => {
    expect(capRoom({ day: "2026-12-08", spent: 90 }, "2026-12-08", 20, 100)).toEqual({
      ok: false,
      spent: 90,
    });
    expect(capRoom({ day: "2026-12-07", spent: 90 }, "2026-12-08", 20, 100).ok).toBe(true);
  });
  it("makes a UUID the ledger treats as one order", () => {
    const u = uuidFromHex("a".repeat(64));
    expect(u).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidFromHex("a".repeat(64))).toBe(u);
  });
  it("reads only well-formed apps", () => {
    const apps = parseApps(
      JSON.stringify({ squishi: { hash: "h", name: "S" }, "bad id": { hash: "x" } }),
    );
    expect(Object.keys(apps)).toEqual(["squishi"]);
    expect(apps.squishi.dailyCap).toBe(2000);
  });
});
