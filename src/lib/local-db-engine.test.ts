import { mkdtempSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startLocalStore } from "../../tools/signal-engine/local-db";
import { startCloudCopy } from "../../tools/signal-engine/cloud-copy";
import { dataPaths, oldCopies, readSettings } from "./signal-engine-layout";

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
      paths: dataPaths(dir, path.join),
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
    expect(existsSync(path.join(dir, "Database", "signals.db"))).toBe(true);
    expect(readdirSync(path.join(dir, "Backups", "Daily"))).toHaveLength(1);
    expect(readdirSync(path.join(dir, "Backups", "Weekly"))).toHaveLength(1);
  });

  it("keeps a live copy of the cloud's signal tables, without secret settings", async () => {
    const tables: Record<string, Record<string, unknown>[]> = {
      trade_signals: [
        {
          id: "a",
          market: "BTCUSD",
          status: "open",
          created_at: new Date().toISOString(),
          feeds: { x: 1 },
        },
        {
          id: "b",
          market: "ETHUSD",
          status: "tp1",
          created_at: new Date().toISOString(),
          feeds: null,
        },
      ],
      site_content: [
        { key: "signals.scanlog", value: "{}", updated_at: new Date().toISOString() },
        { key: "copy.feedToken", value: "secret", updated_at: new Date().toISOString() },
      ],
    };
    const cloud = (rel: string) => {
      let a = 0;
      let b = 999;
      let lim: number | undefined;
      const q: any = {
        select: () => q,
        gte: () => q,
        gt: () => q,
        order: () => q,
        limit: (n: number) => ((lim = n), q),
        range: (x: number, y: number) => ((a = x), (b = y), q),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({
            data: (tables[rel] ?? []).slice(a, lim ?? b + 1),
            error: null,
          }).then(ok),
      };
      return q;
    };
    const dir = mkdtempSync(path.join(tmpdir(), "og-copy-"));
    const copy = await startCloudCopy({
      paths: dataPaths(dir, path.join),
      log: () => undefined,
      cloud,
      isSecretKey: (k) => /token/i.test(k),
    });
    await new Promise((r) => setTimeout(r, 100));
    const rows = await (copy!.from("trade_signals") as any)
      .select("*", { count: "exact" })
      .or("market.ilike.%btc%")
      .order("created_at", { ascending: false, nullsFirst: false })
      .range(0, 99);
    expect(rows.error?.message ?? null).toBeNull();
    expect(rows.count).toBe(1);
    expect(rows.data[0].feeds).toBe('{"x":1}');
    const settings = await (copy!.from("site_content") as any).select("key");
    expect(settings.data.map((r: { key: string }) => r.key)).toEqual(["signals.scanlog"]);
    expect(copy!.from("never_copied")).toBeNull();
  });

  it("knows the data folder's places", () => {
    expect(readSettings('\uFEFF{"dataDir":"D:\\\\OG-SIGNAL-DATA"}').dataDir).toBe(
      "D:\\OG-SIGNAL-DATA",
    );
    expect(readSettings("nope")).toEqual({});
    const p = dataPaths("/d", path.posix.join);
    expect(p.daily).toBe("/d/Backups/Daily");
    expect(p.cloudNightly).toBe("/d/Backups/Cloud-Nightly");
    expect(
      oldCopies(
        ["signals-2026-12-01.db", "signals-2026-12-03.db", "signals-2026-12-02.db", "x"],
        /^signals-/,
        2,
      ),
    ).toEqual(["signals-2026-12-01.db"]);
  });
});
