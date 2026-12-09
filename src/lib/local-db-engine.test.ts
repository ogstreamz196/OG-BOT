import { mkdtempSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startLocalStore } from "../../tools/signal-engine/local-db";

/** A stand-in for the cloud: hands out `rows` a page at a time and records what was written. */
function fakeCloud(rows: Record<string, unknown>[]) {
  const writes: { rel: string; row: unknown }[] = [];
  const builder = (rel: string) => {
    let a = 0;
    let b = 999;
    const q = {
      select: () => q,
      gte: () => q,
      order: () => q,
      range: (x: number, y: number) => {
        a = x;
        b = y;
        return q;
      },
      upsert: (row: unknown) => {
        writes.push({ rel, row });
        return Promise.resolve({ data: null, error: null });
      },
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: rows.slice(a, b + 1), error: null }).then(ok),
    };
    return q;
  };
  class SupabaseClient {}
  (SupabaseClient.prototype as { from: unknown }).from = function (rel: string) {
    return builder(rel);
  };
  return { SupabaseClient: SupabaseClient as never, writes };
}

describe("OG SIGNAL ENGINE stage 2: learning data on the PC", () => {
  it("copies the cloud's shadows in, then answers shadow queries from the PC", async () => {
    const at = new Date(Date.now() - 3_600_000).toISOString();
    const rows = Array.from({ length: 1500 }, (_, i) => ({
      key: `k${i}`,
      market: "BTCUSD",
      label: "Bitcoin",
      reason: "below_alert",
      direction: "BUY",
      entry: 1,
      stop: 0.9,
      tp: 1.2,
      status: "tp1",
      outcome: "win",
      pips: 2,
      created_at: at,
      expires_at: at,
    }));
    const { SupabaseClient, writes } = fakeCloud(rows);
    const dir = mkdtempSync(path.join(tmpdir(), "og-engine-"));
    const lines: string[] = [];
    const admin = {};
    const store = await startLocalStore({
      dir,
      log: (l) => lines.push(l),
      SupabaseClient,
      admin: admin as never,
      periods: [7],
      retired: [],
    });
    expect(store).not.toBeNull();
    expect(store!.stats().shadows).toBe(1500);
    expect(lines.join("\n")).toMatch(/1500 shadow rows copied/);
    const from = (SupabaseClient as unknown as { prototype: { from: (r: string) => any } })
      .prototype.from;
    const { count } = await from.call(admin, "signal_shadows").select("key", {
      count: "exact",
      head: true,
    });
    expect(count).toBe(1500);
    // Everything else still goes to the cloud.
    expect(typeof from.call(admin, "trade_signals").range).toBe("function");
    await new Promise((r) => setTimeout(r, 50));
    const summary = writes.find((w) => w.rel === "site_content");
    expect(String((summary?.row as { key: string }).key)).toBe("signals.engine.shadows");
    expect(existsSync(path.join(dir, "data", "backups"))).toBe(true);
    expect(readdirSync(path.join(dir, "data", "backups")).length).toBe(1);
  });
});
