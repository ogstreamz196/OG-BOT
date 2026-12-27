import { describe, expect, it } from "vitest";
import { cleanCursor, memberHash, proofRow } from "./cash-proof";

const row = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  amount: 5,
  type: "stripe_purchase",
  reference: "cs_live_secret",
  created_at: "2026-12-01T10:00:00+00:00",
};
describe("cash proof", () => {
  it("never lets a member id or a payment reference out", () => {
    const out = JSON.stringify(proofRow(row));
    expect(out).not.toContain(row.user_id);
    expect(out).not.toContain("cs_live");
    expect(proofRow(row).member).toBe(memberHash(row.user_id));
  });
  it("gives the same reference the same hash, and none an empty one", () => {
    expect(proofRow(row).ref).toBe(proofRow({ ...row, amount: 9 }).ref);
    expect(proofRow({ ...row, reference: null, user_id: null })).toMatchObject({
      ref: "",
      member: "none",
    });
  });
  it("only takes a record id as a cursor", () => {
    expect(cleanCursor(row.id)).toBe(row.id);
    for (const v of ["", null, 5, "x),id.gt.(", `${row.id} `]) expect(cleanCursor(v)).toBeNull();
  });
});
