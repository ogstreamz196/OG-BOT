import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZONE_RULES_VERSION } from "./battle-zone-rules";
import {
  answerReport,
  chaseZoneReports,
  checkTrack,
  forgetFacts,
  joinZone,
  postLine,
  reportLine,
  setZoneBlock,
  trackAbout,
  zoneReports,
  zoneState,
  type ZoneAi,
} from "./battle-zone.server";

const tell = vi.hoisted(() => vi.fn(async (_admin: unknown, _text: string) => true));
vi.mock("./report-alert.server", () => ({ tellStaffNow: tell }));

type Row = Record<string, any>;

/** Just enough of the database client for this file, held in memory. */
function db(ages: Record<string, string> = {}, installed = true) {
  const tables: Record<string, Row[]> = {};
  let id = 0;
  const table = (n: string) => (tables[n] ??= []);
  const orTest = (s: string) => {
    const parts = s.split(",").map((p) => p.match(/^(\w+)\.(eq|is|lt)\.(.*)$/)!.slice(1));
    return (r: Row) =>
      parts.some(([c, op, v]) =>
        op === "is" ? r[c!] == null : op === "lt" ? !!r[c!] && r[c!] < v! : r[c!] === v,
      );
  };
  const admin = {
    tables,
    auth: {
      admin: {
        getUserById: async (u: string) => ({
          data: {
            user: {
              app_metadata: ages[u]
                ? {
                    og_age:
                      ages[u] === "adult" ? { adult: true } : { m13: "2020-01", m18: "2099-01" },
                  }
                : {},
            },
          },
          error: null,
        }),
      },
    },
    from(name: string) {
      const tests: ((r: Row) => boolean)[] = [];
      let work: (rows: Row[]) => Row[] = (rows) => rows;
      let sort: { c: string; up: boolean } | null = null;
      let max = Infinity;
      let one = false;
      const run = () => {
        if (!installed && name.startsWith("zone_"))
          return { data: null, error: { code: "PGRST205" } };
        let rows = work(table(name).filter((r) => tests.every((t) => t(r))));
        if (sort) {
          const { c, up } = sort;
          rows = [...rows].sort(
            (a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : a.n - b.n) * (up ? 1 : -1),
          );
        }
        const count = rows.length;
        rows = rows.slice(0, max).map((r) => ({
          ...r,
          zone_lines: r.line_id ? table("zone_lines").find((l) => l.id === r.line_id) : undefined,
        }));
        return { data: one ? (rows[0] ?? null) : rows, count, error: null };
      };
      const add = (row: Row) => {
        const r = {
          id: `00000000-0000-4000-8000-${String(++id).padStart(12, "0")}`,
          n: id,
          created_at: new Date(Date.now() + id).toISOString(),
          ...(name === "zone_reports" ? { status: "open", told_at: null } : {}),
          ...row,
        };
        table(name).push(r);
        return r;
      };
      const by = (t: (r: Row) => boolean) => (tests.push(t), q);
      const q: any = {
        select: () => q,
        insert: (row: Row) => ((work = () => [add(row)]), q),
        upsert(row: Row, o?: { onConflict?: string; ignoreDuplicates?: boolean }) {
          const keys =
            o?.onConflict?.split(",") ??
            (name === "zone_players" ? ["user_id"] : ["blocker_id", "blocked_id"]);
          work = () => {
            const had = table(name).find((r) => keys.every((k) => r[k] === row[k]));
            if (!had) return [add(row)];
            if (o?.ignoreDuplicates) return [];
            return [Object.assign(had, row)];
          };
          return q;
        },
        update: (v: Row) => ((work = (rows) => rows.map((r) => Object.assign(r, v))), q),
        delete: () => (
          (work = (rows) => ((tables[name] = table(name).filter((r) => !rows.includes(r))), rows)),
          q
        ),
        eq: (c: string, v: unknown) => by((r) => r[c] === v),
        neq: (c: string, v: unknown) => by((r) => r[c] !== v),
        is: (c: string) => by((r) => r[c] == null),
        gte: (c: string, v: string) => by((r) => r[c] >= v),
        in: (c: string, v: unknown[]) => by((r) => v.includes(r[c])),
        or: (s: string) => by(orTest(s)),
        order: (c: string, o?: { ascending?: boolean }) => (
          (sort = { c, up: o?.ascending !== false }),
          q
        ),
        limit: (n: number) => ((max = n), q),
        single: () => ((one = true), q),
        maybeSingle: () => ((one = true), q),
        then: (ok: any, no: any) => Promise.resolve().then(run).then(ok, no),
      };
      return q;
    },
  };
  return admin;
}

const OK = '{"ok":true}';
/** An AI that says yes, answers with `reply`, and has nothing to remember. */
const ai =
  (
    over: Partial<
      Record<
        "zone_check" | "zone_reply" | "zone_facts",
        string | null | ((u: string) => string | null)
      >
    > = {},
  ): ZoneAi =>
  async (_system, user, feature) => {
    const v = {
      zone_check: OK,
      zone_reply: "Nice try, Jay.",
      zone_facts: '{"remember":[]}',
      ...over,
    }[feature];
    return typeof v === "function" ? v(user) : v;
  };

let n = 0;
let me: { userId: string; anonymous: boolean };
let other: typeof me;
let admin: ReturnType<typeof db>;
const person = () => ({
  userId: `00000000-0000-4000-9000-${String(++n).padStart(12, "0")}`,
  anonymous: false,
});
const join = (who = me, name = "Jay", targetOk = false) =>
  joinZone(admin, who, { name, agreed: true, targetOk }, ai());

beforeEach(() => {
  tell.mockClear();
  tell.mockResolvedValue(true);
  me = person();
  other = person();
  admin = db({ [me.userId]: "adult", [other.userId]: "adult" });
});

describe("who gets in", () => {
  it("adults with an account only, whatever the page says", async () => {
    const teen = person();
    const unasked = person();
    admin = db({ [me.userId]: "adult", [teen.userId]: "teen" });
    expect((await zoneState(admin, teen)).state).toBe("adults");
    expect((await zoneState(admin, unasked)).state).toBe("adults");
    expect((await zoneState(admin, { ...me, anonymous: true })).state).toBe("adults");
    await expect(join(teen)).rejects.toThrow("18 and over");
    await expect(postLine(admin, { ...me, anonymous: true }, "hi", ai())).rejects.toThrow(
      "18 and over",
    );
    expect(admin.tables.zone_lines ?? []).toEqual([]);
  });

  it("nobody posts before agreeing to today's rules", async () => {
    expect((await zoneState(admin, me)).state).toBe("join");
    await expect(postLine(admin, me, "hello", ai())).rejects.toThrow(
      "Agree to the Battle Zone rules",
    );
    expect(
      await joinZone(admin, me, { name: "Jay", agreed: false, targetOk: true }, ai()),
    ).toMatchObject({ ok: false });
    expect(await join()).toEqual({ ok: true });
    expect(admin.tables.zone_players![0]).toMatchObject({
      rules_version: ZONE_RULES_VERSION,
      target_ok: false,
    });
    expect((await zoneState(admin, me)).state).toBe("open");
    admin.tables.zone_players![0]!.rules_version = "old";
    await expect(postLine(admin, me, "hello", ai())).rejects.toThrow(
      "Agree to the Battle Zone rules",
    );
  });

  it("the name is checked too, and a clean one is needed", async () => {
    expect(await join(me, "Fucker")).toMatchObject({ ok: false });
    const no = await joinZone(
      admin,
      me,
      { name: "Jay", agreed: true, targetOk: false },
      ai({ zone_check: null }),
    );
    expect(no).toMatchObject({ ok: false });
    expect(admin.tables.zone_players ?? []).toEqual([]);
  });

  it("stays shut, without crashing, until the tables are in", async () => {
    admin = db({ [me.userId]: "adult" }, false);
    expect(await zoneState(admin, me)).toEqual({ state: "closed" });
    expect(await chaseZoneReports(admin)).toBe(0);
  });
});

describe("posting", () => {
  it("saves a line that passed, and OG B0T's checked answer", async () => {
    await join();
    const r = await postLine(admin, me, "  Your wifi has   wifi problems ", ai());
    expect(r).toMatchObject({
      ok: true,
      line: { content: "Your wifi has wifi problems", mine: true },
      reply: { content: "Nice try, Jay.", userId: null },
    });
    const s = await zoneState(admin, me);
    expect(s.state === "open" && s.lines.map((l) => l.role)).toEqual(["user", "bot"]);
  });

  it("saves nothing when the check says no, is unclear or can't be reached", async () => {
    await join();
    for (const zone_check of ['{"ok":false,"why":"hate"}', "looks fine to me", null])
      expect(await postLine(admin, me, "something sly", ai({ zone_check }))).toMatchObject({
        ok: false,
      });
    expect(await postLine(admin, me, "you shit robot", ai())).toMatchObject({
      ok: false,
      why: "swearing",
    });
    expect(admin.tables.zone_lines ?? []).toEqual([]);
  });

  it("stops a line aimed at another player by name", async () => {
    await join();
    await join(other, "Kez");
    await postLine(admin, other, "Hello robot", ai());
    expect(await postLine(admin, me, "Kez is rubbish", ai())).toMatchObject({
      ok: false,
      why: "person",
    });
  });

  it("swaps OG B0T's answer for a safe one when it fails the check or no AI answers", async () => {
    await join();
    for (const over of [
      { zone_reply: "you shit" },
      { zone_reply: null },
      {
        zone_check: (u: string) =>
          JSON.parse(u).from === "bot" ? '{"ok":false,"why":"other"}' : OK,
      },
    ]) {
      const r = await postLine(admin, me, "Beep boop", ai(over));
      expect(r.ok && r.reply.content).toContain("Jay");
      expect(r.ok && r.reply.content).not.toBe("Nice try, Jay.");
    }
  });

  it("tells the writer and the checker when the player hasn't said he may be teased", async () => {
    await join();
    const seen: string[] = [];
    const spy: ZoneAi = async (s, u, f) => (seen.push(f === "zone_reply" ? s : u), ai()(s, u, f));
    await postLine(admin, me, "Beep boop", spy);
    expect(seen.join()).toContain("has NOT agreed to be teased");
    expect(seen.join()).toContain('"may_tease":false');
  });

  it("never pays or charges O.G CA$H", async () => {
    await join();
    await postLine(admin, me, "Beep boop", ai());
    expect(Object.keys(admin.tables).filter((t) => /coin|profile|ledger/.test(t))).toEqual([]);
  });

  it("keeps clean notes only, which the player can delete, and offers a track", async () => {
    await join();
    const learn = ai({ zone_facts: '{"remember":["Supports Spurs","Has diabetes"]}' });
    let r;
    for (let i = 0; i < 3; i++)
      r = await postLine(admin, me, "I support Spurs and I love it", learn);
    expect(r).toMatchObject({ ok: true, offerTrack: true });
    expect((await trackAbout(admin, me)).facts).not.toContain("Has diabetes");
    expect(await trackAbout(admin, me)).toMatchObject({ name: "Jay" });
    expect((await trackAbout(admin, me)).facts).toContain("Supports Spurs");
    await forgetFacts(admin, me, null);
    expect((await trackAbout(admin, me)).facts).toEqual([]);
  });
});

describe("the track", () => {
  it("is only ever about the player, and checked first", async () => {
    await join();
    const words = "Burns his toast";
    expect(await checkTrack(admin, me, { subjectName: "jay ", words }, ai())).toEqual({ ok: true });
    expect(await checkTrack(admin, me, { subjectName: "Kez", words }, ai())).toMatchObject({
      ok: false,
    });
    expect(
      await checkTrack(
        admin,
        me,
        { subjectName: "Jay", words },
        ai({ zone_check: '{"ok":false,"why":"person"}' }),
      ),
    ).toMatchObject({ ok: false, message: expect.stringContaining("Keep it about you") });
    expect(
      await checkTrack(admin, me, { subjectName: "Jay", words }, ai({ zone_check: null })),
    ).toMatchObject({ ok: false });
  });
});

describe("reports and blocks", () => {
  const boss = "boss-1";
  async function line() {
    await join();
    await join(other, "Kez");
    const r = await postLine(admin, other, "Robots smell of pennies", ai());
    if (!r.ok) throw new Error("not posted");
    (admin.tables.user_roles ??= []).push({ user_id: boss, role: "boss" });
    return r.line;
  }

  it("a reported line leaves the reporter's screen and joins the staff queue", async () => {
    const l = await line();
    await reportLine(admin, me, { lineId: l.id, about: "line", reason: "Spam" });
    await reportLine(admin, me, { lineId: l.id, about: "line", reason: "Spam" });
    const s = await zoneState(admin, me);
    expect(s.state === "open" && s.lines.some((x) => x.id === l.id)).toBe(false);
    expect(tell).toHaveBeenCalledTimes(1);
    await expect(zoneReports(admin, me.userId)).rejects.toThrow("Forbidden");
    expect(await zoneReports(admin, boss)).toMatchObject([
      { status: "open", name: "Kez", showing: true },
    ]);
  });

  it("three different people hide it for everyone until staff have looked", async () => {
    const l = await line();
    for (const name of ["Ann", "Bob", "Cat"]) {
      const p = person();
      admin.auth.admin.getUserById = async () => ({
        data: { user: { app_metadata: { og_age: { adult: true } } } },
        error: null,
      });
      await join(p, name);
      await reportLine(admin, p, { lineId: l.id, about: "line", reason: "Spam" });
    }
    const hidden = () => admin.tables.zone_lines!.find((x) => x.id === l.id)!.hidden_at;
    expect(hidden()).toBeTruthy();
    await answerReport(admin, boss, admin.tables.zone_reports![0]!.id, "keep");
    expect(hidden()).toBeNull();
    expect(admin.tables.zone_reports!.every((r) => r.status === "kept")).toBe(true);
  });

  it("staff can suspend or ban, and that player can't post or rejoin", async () => {
    const l = await line();
    await reportLine(admin, me, {
      lineId: l.id,
      about: "player",
      reason: "Bullying or targeting someone",
    });
    const id = admin.tables.zone_reports![0]!.id;
    await expect(answerReport(admin, me.userId, id, "ban")).rejects.toThrow("Forbidden");
    await answerReport(admin, boss, id, "suspend");
    expect(await zoneState(admin, other)).toMatchObject({
      state: "suspended",
      until: expect.any(String),
    });
    await answerReport(admin, boss, id, "ban");
    expect(await zoneState(admin, other)).toEqual({ state: "suspended", until: null });
    await expect(postLine(admin, other, "hi", ai())).rejects.toThrow("can't post");
    await expect(join(other, "New")).rejects.toThrow("can't post");
    const s = await zoneState(admin, me);
    expect(s.state === "open" && s.lines).toEqual([]);
  });

  it("chases a report nobody was told about", async () => {
    const l = await line();
    tell.mockResolvedValueOnce(false);
    await reportLine(admin, me, { lineId: l.id, about: "line", reason: "Spam" });
    expect(await chaseZoneReports(admin)).toBe(1);
    expect(await chaseZoneReports(admin)).toBe(0);
  });

  it("blocking hides each from the other", async () => {
    await line();
    await postLine(admin, me, "Hello robot", ai());
    await setZoneBlock(admin, me, other.userId, true);
    for (const [who, hidden] of [
      [me, other],
      [other, me],
    ] as const) {
      const s = await zoneState(admin, who);
      expect(s.state === "open" && s.lines.some((x) => x.userId === hidden.userId)).toBe(false);
    }
    await setZoneBlock(admin, me, other.userId, false);
    const s = await zoneState(admin, me);
    expect(s.state === "open" && s.lines.some((x) => x.userId === other.userId)).toBe(true);
  });
});
