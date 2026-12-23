import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { failedRunRef, owedForRun, refundFailedRun } from "./run-refund";

const ID = "11111111-2222-3333-4444-555555555555";
const edit = `edit:${ID}:2026-12-21T10:00:00.000Z`;
const at = (m: number) => new Date(Date.UTC(2026, 11, 21, 10, m)).toISOString();
const charge = { reference: edit, amount: -2, created_at: at(0) };

describe("refunding a run that finally failed", () => {
  it("gives back the newest edit or sample fee", () => {
    expect(owedForRun(ID, [charge])).toEqual({ amount: 2, reference: `cancel:${edit}` });
    const sample = { reference: `sample:${ID}:x`, amount: -2, created_at: at(5) };
    expect(owedForRun(ID, [charge, sample])?.reference).toBe(`cancel:sample:${ID}:x`);
  });

  it("never pays twice, whichever way it was given back", () => {
    for (const reference of [`failed:${edit}`, `cancel:${edit}`, ID])
      expect(owedForRun(ID, [charge, { reference, amount: 2, created_at: at(1) }])).toBeNull();
  });

  it("uses the reference the Stop button's refund looks for, so it can't pay again", () => {
    const sql = readFileSync(
      "supabase/migrations/20261012020000_6a1e9d3b-2f57-4c8a-b0e4-9d3c7f15a2b8.sql",
      "utf8",
    );
    expect(sql).toContain("refund_ref := 'cancel:' || charge.reference;");
    expect(failedRunRef(edit)).toBe(`cancel:${edit}`);
  });

  it("ignores an older run's refund, free runs and other charges", () => {
    expect(
      owedForRun(ID, [charge, { reference: ID, amount: 2, created_at: at(-30) }]),
    ).not.toBeNull();
    expect(owedForRun(ID, [])).toBeNull();
    expect(owedForRun(ID, [{ reference: ID, amount: -10, created_at: at(0) }])).toBeNull();
  });

  it("a database problem never breaks the caller", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      await refundFailedRun(
        {
          from: () => {
            throw new Error("down");
          },
        },
        "u",
        ID,
      ),
    ).toBe(0);
  });

  it("the edge function copy is identical, and both failure paths use it", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    expect(read("supabase/functions/_shared/run-refund.ts")).toBe(read("src/lib/run-refund.ts"));
    expect(read("supabase/functions/suno-callback/index.ts")).toContain("refundFailedRun(");
    expect(read("src/lib/suno-auto-retry.server.ts")).toContain("refundFailedRun(");
    // A new run starts with a fresh set of automatic retries.
    expect(read("supabase/functions/suno-generate/index.ts")).toContain("retry_count: 0");
  });

  it("the short-thinking setting follows the renamed keys", () => {
    const src = readFileSync("supabase/functions/generate-lyrics/index.ts", "utf8");
    expect(src).not.toMatch(/env\.startsWith\("(GROQ|OPENROUTER)"\)/);
    expect(src).toContain('provider === "GROQ"');
  });
});
