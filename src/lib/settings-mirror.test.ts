import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { likeRe, MAX_AGE_MS, mergeSetting, newMirror } from "./settings-mirror";

type Row = { key: string; value: string; updated_at: string };
const T = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();

/** A stand-in for the cloud's settings table that counts its requests. */
function fakeCloud(start: Row[]) {
  const db = new Map(start.map((r) => [r.key, r]));
  const s = { calls: 0, down: false };
  const cloud = (): any => {
    const calls: [string, any[]][] = [];
    const run = async () => {
      s.calls++;
      if (s.down) return { data: null, error: { message: "down" } };
      const [op, args] = calls[0];
      if (op === "upsert") {
        for (const r of ([] as Row[]).concat(args[0])) db.set(r.key, r);
        return { data: null, error: null };
      }
      let rows = [...db.values()];
      for (const [m, a] of calls.slice(1)) {
        if (m === "eq") rows = rows.filter((r) => (r as any)[a[0]] === a[1]);
        if (m === "in") rows = rows.filter((r) => a[1].includes(r.key));
      }
      if (op === "delete") for (const r of rows) db.delete(r.key);
      if (op === "update") for (const r of rows) db.set(r.key, { ...r, ...args[0] });
      const one = calls.some(([m]) => m === "maybeSingle");
      const copy = rows.map((r) => ({ ...r }));
      return { data: one ? (copy[0] ?? null) : copy, error: null };
    };
    const b: any = new Proxy(
      {},
      {
        get: (_t, p: string) =>
          p === "then"
            ? (ok: any, bad: any) => run().then(ok, bad)
            : (...a: any[]) => (calls.push([p, a]), b),
      },
    );
    return b;
  };
  return { db, cloud, s };
}

async function setup(rows: Row[]) {
  const f = fakeCloud(rows);
  const clock = { now: 0 };
  const m = newMirror(f.cloud, () => clock.now);
  await m.refresh();
  f.s.calls = 0;
  const read = async (key: string) =>
    (await m.table(f.cloud).select("value").eq("key", key).maybeSingle()).data?.value ?? null;
  return { ...f, clock, m, read };
}

describe("settings kept on the PC (the Boss, 2026-12-27)", () => {
  it("answers reads by key without the cloud", async () => {
    const { m, cloud, s, read } = await setup([
      { key: "a.1", value: "one", updated_at: T(1) },
      { key: "a.2", value: "two", updated_at: T(1) },
      { key: "b", value: "x", updated_at: T(1) },
    ]);
    expect(await read("a.1")).toBe("one");
    expect(await read("gone")).toBe(null);
    expect((await m.table(cloud).select("key, value").like("key", "a.%")).data).toHaveLength(2);
    expect((await m.table(cloud).select("key").in("key", ["b", "a.2"])).data).toEqual([
      { key: "a.2" },
      { key: "b" },
    ]);
    expect(s.calls).toBe(0);
  });

  it("picks up a switch tapped on the website or Telegram, and a removed row", async () => {
    const { db, m, read } = await setup([
      { key: "sw", value: "on", updated_at: T(1) },
      { key: "old", value: "1", updated_at: T(1) },
    ]);
    db.set("sw", { key: "sw", value: "off", updated_at: T(2) });
    db.delete("old");
    await m.refresh();
    expect(await read("sw")).toBe("off");
    expect(await read("old")).toBe(null);
  });

  it("asks the cloud again when the check stops working", async () => {
    const { clock, db, s, m, read } = await setup([{ key: "sw", value: "on", updated_at: T(1) }]);
    s.down = true;
    expect(await m.refresh()).toBe(false);
    s.down = false;
    db.set("sw", { key: "sw", value: "off", updated_at: T(2) });
    expect(await read("sw")).toBe("off"); // straight away, not when the last good check gets old
    expect(await m.refresh()).toBe(true);
    clock.now = MAX_AGE_MS + 1;
    db.set("sw", { key: "sw", value: "on", updated_at: T(3) });
    expect(await read("sw")).toBe("on");
  });

  it("never undoes a switch the Boss tapped a moment ago", async () => {
    const { db, m, cloud, read } = await setup([
      { key: "copy", value: '{"paused":false,"lots":1}', updated_at: T(1) },
    ]);
    db.set("copy", { key: "copy", value: '{"paused":true,"lots":1}', updated_at: T(2) });
    await m.table(cloud).upsert({ key: "copy", value: '{"paused":false,"lots":2}', updated_at: T(3) });
    expect(JSON.parse(db.get("copy")!.value)).toEqual({ paused: true, lots: 2 });
    expect(JSON.parse((await read("copy"))!)).toEqual({ paused: true, lots: 2 });
  });

  it("sees its own writes, claims and removals straight away", async () => {
    const { m, cloud, read } = await setup([{ key: "a", value: "1", updated_at: T(1) }]);
    await m.table(cloud).upsert({ key: "new", value: { n: 1 }, updated_at: T(2) });
    expect(await read("new")).toBe('{"n":1}');
    await m.table(cloud).update({ value: "2", updated_at: T(3) }).eq("key", "a");
    expect(await read("a")).toBe("2");
    await m.table(cloud).delete().eq("key", "a");
    expect(await read("a")).toBe(null);
  });

  it("keeps a write made while a check was running", async () => {
    const { m, cloud, read } = await setup([{ key: "a", value: "1", updated_at: T(1) }]);
    const checking = m.refresh();
    await m.table(cloud).upsert({ key: "b", value: "mine", updated_at: T(5) });
    await checking;
    expect(await read("b")).toBe("mine");
  });

  it("likeRe and mergeSetting", () => {
    expect(likeRe("mt5.announce.%").test("mt5.announce.12")).toBe(true);
    expect(likeRe("mt5.announce.%").test("mt5xannounce.12")).toBe(false);
    expect(mergeSetting('{"a":1,"b":1}', '{"a":1}', '{"a":2,"b":1}')).toBe('{"a":2}');
    expect(mergeSetting("x", "mine", "theirs")).toBe("mine");
  });

  it("every settings write stamps its time, or the PC wouldn't notice it", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && !e.name.includes(".test.")) files.push(p);
      }
    };
    walk("src");
    const bad: string[] = [];
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      for (const m of s.matchAll(/from\("site_content"[^)]*\)\s*\.(upsert|update|insert)\(/g)) {
        let i = m.index! + m[0].length;
        const from = i;
        for (let d = 1; d && i < s.length; i++) d += s[i] === "(" ? 1 : s[i] === ")" ? -1 : 0;
        const arg = s.slice(from, i);
        // A list or variable built elsewhere can't be judged here.
        if (/^\s*\{/.test(arg) && !arg.includes("updated_at")) bad.push(f);
      }
    }
    expect(bad).toEqual([]);
  });
});
