import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import {
  SHADOWS_SPEC,
  ensureTable,
  localFrom,
  mergeRows,
  parseShadowSummary,
  shadowSummary,
  type SqlDb,
} from "./local-table";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: new (f: string) => SqlDb;
};

const NOW = Date.parse("2026-12-09T12:00:00Z");
function shadow(key: string, extra: Record<string, unknown> = {}) {
  return {
    key,
    market: "BTCUSD",
    label: "Bitcoin",
    timeframe: "5M",
    direction: "BUY",
    entry: 100,
    entry_type: "market",
    stop: 90,
    tp: 120,
    confidence_pct: 66,
    reason: "below_alert",
    decimals: 2,
    pip: 1,
    offset: 0,
    status: "open",
    created_at: new Date(NOW - 3_600_000).toISOString(),
    expires_at: new Date(NOW + 3_600_000).toISOString(),
    ...extra,
  };
}
function fresh() {
  const db = new DatabaseSync(":memory:");
  ensureTable(db, SHADOWS_SPEC);
  return { db, from: () => localFrom(db, SHADOWS_SPEC) };
}

describe("the PC's shadow table (OG SIGNAL ENGINE stage 2)", () => {
  it("answers the same queries the signal code sends the cloud", async () => {
    const { from } = fresh();
    await from().upsert(shadow("a"), { onConflict: "key", ignoreDuplicates: true });
    await from().upsert(shadow("a", { status: "pending" }), {
      onConflict: "key",
      ignoreDuplicates: true,
    });
    await from().upsert(shadow("b", { status: "pending", market: "ETHUSD" }), {
      onConflict: "key",
      ignoreDuplicates: true,
    });
    await from().upsert(shadow("c", { status: "tp1", outcome: "win", pips: 20 }), {
      onConflict: "key",
      ignoreDuplicates: true,
    });

    const running = await from()
      .select("key, market, status, entry")
      .in("status", ["pending", "open"])
      .order("created_at", { ascending: true })
      .limit(500);
    expect(running.error).toBeNull();
    expect((running.data as { key: string }[]).map((r) => r.key).sort()).toEqual(["a", "b"]);
    expect((running.data as { status: string }[]).find((r) => r.status === "open")).toBeTruthy();

    await from().update({ status: "stopped", outcome: "loss", pips: -10 }).eq("key", "a");
    const done = await from()
      .select("market, reason, outcome, pips, pip")
      .gte("created_at", new Date(NOW - 86_400_000).toISOString())
      .not("outcome", "is", null)
      .not("market", "in", "(__none__)")
      .order("created_at", { ascending: true })
      .range(0, 999);
    expect((done.data as unknown[]).length).toBe(2);

    const eth = await from().select("*").not("market", "in", "(BTCUSD)");
    expect((eth.data as { key: string }[]).map((r) => r.key)).toEqual(["b"]);

    const counted = await from().select("key", { count: "exact", head: true });
    expect(counted.count).toBe(3);
    expect(counted.data).toBeNull();

    const search = await from()
      .select("*", { count: "exact" })
      .or("market.ilike.%eth%,reason.ilike.%zzz%");
    expect(search.count).toBe(1);
  });

  it("keeps times comparable whatever form they arrive in", async () => {
    const { from } = fresh();
    await from().insert(shadow("x", { created_at: "2026-12-09T10:00:00.123456+00:00" }));
    const r = await from().select("key").gte("created_at", "2026-12-09T09:59:59Z");
    expect((r.data as unknown[]).length).toBe(1);
    const r2 = await from().select("key").gte("created_at", "2026-12-09T10:00:01Z");
    expect((r2.data as unknown[]).length).toBe(0);
  });

  it("never deletes, and refuses columns it doesn't keep", async () => {
    const { from } = fresh();
    await from().insert(shadow("x"));
    const del = await from().delete().eq("key", "x");
    expect(del.error?.message).toMatch(/not allowed/);
    expect((await from().select("key", { count: "exact", head: true })).count).toBe(1);
    const bad = await from().select("id");
    expect(bad.error).not.toBeNull();
  });

  it("copies the cloud's rows in without losing what the PC finished", () => {
    const { db } = fresh();
    expect(mergeRows(db, SHADOWS_SPEC, [shadow("a"), shadow("b")])).toBe(2);
    // The PC finished "a"; the cloud's older open copy must not undo it.
    db.prepare(`UPDATE signal_shadows SET status = 'tp1', outcome = 'win' WHERE key = 'a'`).run();
    // The cloud finished "b" while the PC was off: the PC takes the result.
    const n = mergeRows(db, SHADOWS_SPEC, [
      shadow("a"),
      shadow("b", { status: "stopped", outcome: "loss", pips: -10 }),
    ]);
    expect(n).toBe(1);
    const rows = db.prepare("SELECT key, outcome FROM signal_shadows ORDER BY key").all();
    expect(rows.map((r) => ({ ...(r as object) }))).toEqual([
      { key: "a", outcome: "win" },
      { key: "b", outcome: "loss" },
    ]);
  });

  it("sums the finished shadows for the website's report", () => {
    const { db } = fresh();
    mergeRows(db, SHADOWS_SPEC, [
      shadow("a", { outcome: "win", pips: 20 }),
      shadow("b", { outcome: "win", pips: 15 }),
      shadow("c", { outcome: "loss", pips: -10 }),
      shadow("d", {
        outcome: "win",
        pips: 5,
        created_at: new Date(NOW - 20 * 86_400_000).toISOString(),
      }),
      shadow("e"),
    ]);
    const s = shadowSummary(db, [7, 30], [], NOW);
    expect(s.total).toBe(5);
    const wins7 = s.periods["7"]!.find((g) => g.outcome === "win")!;
    expect(wins7).toMatchObject({ market: "BTCUSD", reason: "below_alert", n: 2, pips: 35 });
    expect(s.periods["30"]!.find((g) => g.outcome === "win")!.n).toBe(3);
    expect(parseShadowSummary(JSON.stringify(s), NOW)?.total).toBe(5);
    expect(parseShadowSummary(JSON.stringify(s), NOW + 8 * 86_400_000)).toBeNull();
    expect(parseShadowSummary("nope", NOW)).toBeNull();
  });
});
