import { describe, expect, it } from "vitest";
import { flushHeld, heldTable, isHeld, newHeldStore } from "./held-state";

// A tiny stand-in for the cloud's site_content table.
function fakeCloud(db: Map<string, { key: string; value: string; updated_at: string }>) {
  let calls = 0;
  const cloud = (): any => {
    calls++;
    const filters: [string, unknown[]][] = [];
    let op: { m: string; a: unknown[] } | null = null;
    const b: any = new Proxy(
      {},
      {
        get(_t, p: string) {
          if (p === "then")
            return (ok: (r: unknown) => unknown) => {
              if (op?.m === "upsert") {
                for (const r of ([] as any[]).concat(op.a[0])) db.set(r.key, r);
                return Promise.resolve({ data: null, error: null }).then(ok);
              }
              const k = filters.find(([m]) => m === "eq")?.[1][1] as string;
              const row = db.get(k) ?? null;
              const one = filters.some(([m]) => m === "maybeSingle");
              return Promise.resolve({ data: one ? row : row ? [row] : [], error: null }).then(ok);
            };
          return (...a: unknown[]) => {
            if (p === "upsert" || p === "select") op ??= { m: p, a };
            else filters.push([p, a]);
            return b;
          };
        },
      },
    );
    return b;
  };
  return { cloud, calls: () => calls };
}

describe("engine state held on the PC (the Boss, 2026-12-10)", () => {
  it("holds only the busy engine keys", () => {
    expect(isHeld("signals.hedge.lastTry.XAUUSD")).toBe(true);
    expect(isHeld("signals.hourly.lastTry")).toBe(true);
    expect(isHeld("signals.microlab.v2")).toBe(true);
    expect(isHeld("signals.learning.lastRun")).toBe(true);
    expect(isHeld("signals.learning")).toBe(false);
    expect(isHeld("signals.engine")).toBe(false);
    expect(isHeld("copy.settings")).toBe(false);
  });
  it("reads a held key from the cloud once, then keeps writes on the PC until a flush", async () => {
    const db = new Map([["signals.rapidlab", { key: "signals.rapidlab", value: "old", updated_at: "t0" }]]);
    const f = fakeCloud(db);
    const store = newHeldStore();
    const r1 = await heldTable(store, f.cloud).select("value").eq("key", "signals.rapidlab").maybeSingle();
    expect(r1.data).toEqual({ value: "old" });
    await heldTable(store, f.cloud).upsert({ key: "signals.rapidlab", value: "new", updated_at: "t1" });
    const r2 = await heldTable(store, f.cloud).select("value").eq("key", "signals.rapidlab").maybeSingle();
    expect(r2.data).toEqual({ value: "new" });
    expect(db.get("signals.rapidlab")?.value).toBe("old");
    expect(f.calls()).toBe(1);
    expect(await flushHeld(store, f.cloud)).toBe(1);
    expect(db.get("signals.rapidlab")?.value).toBe("new");
    expect(store.dirty.size).toBe(0);
  });
  it("sends every other key straight to the cloud", async () => {
    const db = new Map([["copy.settings", { key: "copy.settings", value: "S", updated_at: "t0" }]]);
    const f = fakeCloud(db);
    const store = newHeldStore();
    await heldTable(store, f.cloud).upsert({ key: "copy.settings", value: "S2", updated_at: "t1" });
    expect(db.get("copy.settings")?.value).toBe("S2");
    expect(store.rows.size).toBe(0);
  });
});
