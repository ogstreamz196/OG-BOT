import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { ageOn, bandFromMeta, bandOf, cleanBirthday, recordFor, savageAllowed } from "./age-mode";
import { passDays, passUntil } from "./savage-pass";
import { buySavagePass, passRef } from "./savage-pass.server";
import { saveAge } from "./age.server";
import { isExplicitSong } from "./explicit-songs";
import { adultMeta } from "../../supabase/functions/_shared/age";

const now = new Date("2026-12-27T12:00:00Z");

describe("the under-18 and 18+ versions", () => {
  it("turns 18 on the birthday, not the day before", () => {
    expect(ageOn({ y: 2008, m: 12, d: 27 }, now)).toBe(18);
    expect(ageOn({ y: 2008, m: 12, d: 28 }, now)).toBe(17);
  });
  it("refuses dates that don't exist, the future and nonsense", () => {
    expect(cleanBirthday(2010, 2, 30, now)).toBeNull();
    expect(cleanBirthday(2027, 1, 1, now)).toBeNull();
    expect(cleanBirthday(1800, 1, 1, now)).toBeNull();
    expect(cleanBirthday(NaN, 1, 1, now)).toBeNull();
  });
  it("keeps no birthday and never moves anyone up early", () => {
    const teen = recordFor({ y: 2010, m: 12, d: 5 }, now);
    expect(teen).toEqual({ m13: "2024-01", m18: "2029-01" });
    expect(bandOf(teen, now)).toBe("teen");
    expect(bandOf(teen, new Date("2028-12-31T00:00:00Z"))).toBe("teen");
    expect(bandOf(teen, new Date("2029-01-01T00:00:00Z"))).toBe("adult");
    expect(bandOf(recordFor({ y: 2016, m: 5, d: 1 }, now), now)).toBe("child");
    expect(recordFor({ y: 1990, m: 5, d: 1 }, now)).toEqual({ adult: true });
  });
  it("nobody asked, or a broken record, is never 18+", () => {
    for (const v of [null, undefined, {}, { og_age: "adult" }, { og_age: { adult: "yes" } }]) {
      expect(bandFromMeta(v, now)).toBeNull();
      expect(adultMeta(v, now)).toBe(false);
    }
    expect(savageAllowed(null, false)).toBe(false);
  });
  it("the phone app never gets the 18+ version", () => {
    expect(savageAllowed("adult", true)).toBe(false);
    expect(savageAllowed("adult", false)).toBe(true);
    expect(savageAllowed("teen", false)).toBe(false);
  });
  it("the song functions agree with the website", () => {
    for (const r of [
      { adult: true },
      { m13: "2020-01", m18: "2026-12" },
      { m13: "2024-01", m18: "2029-01" },
    ])
      expect(adultMeta({ og_age: r }, now)).toBe(bandOf(r, now) === "adult");
  });
  it("saves in one database step, and never says saved when it isn't", async () => {
    const rpc = vi.fn(async (): Promise<unknown> => ({ data: "saved", error: null }));
    expect(await saveAge({ rpc }, "u", { adult: true })).toBe("saved");
    expect(rpc).toHaveBeenCalledWith("save_age_once", { p_user: "u", p_record: { adult: true } });
    rpc.mockResolvedValueOnce({ data: "locked", error: null });
    expect(await saveAge({ rpc }, "u", { adult: true })).toBe("locked");
    rpc.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    await expect(saveAge({ rpc }, "u", { adult: true })).rejects.toThrow("Try again");
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(saveAge({ rpc }, "u", { adult: true })).rejects.toThrow("Try again");
  });
  it("the server guards the shared room and never streams unchecked words to under-18s", () => {
    const room = readFileSync("src/lib/community.functions.ts", "utf8");
    expect(room.match(/await adultsOnly\(/g)?.length).toBe(3);
    expect(room.match(/await guestAdult\(data\.guestId, data\.pass\);/g)?.length).toBe(3);
    expect(readFileSync("src/lib/og-chat.server.ts", "utf8")).toContain(
      "if (!savage) onDelta = undefined",
    );
  });
});

describe("18+ songs stay out of the under-18 version", () => {
  it("goes by the rating, the lyrics and the title", () => {
    expect(isExplicitSong({ foul_mouth: true })).toBe(true);
    expect(isExplicitSong({ foul_mouth: false, lyrics: "what the fuck" })).toBe(true);
    expect(isExplicitSong({ title: "Shit Talk", lyrics: null })).toBe(true);
    expect(isExplicitSong({ foul_mouth: null, title: "Biscuits", lyrics: "soggy chip" })).toBe(
      false,
    );
  });
});

describe("Savage Pass", () => {
  const t = now.getTime();
  it("lasts 24 hours", () => {
    expect(passUntil("2026-12-26T12:00:01Z", t)).toBeGreaterThan(t);
    expect(passUntil("2026-12-26T12:00:00Z", t)).toBeNull();
    expect(passUntil(null, t)).toBeNull();
    expect(passDays(t)).toEqual(["2026-12-27", "2026-12-26"]);
  });
  it("uses a pure ID so a double tap pays once, and never charges while one runs", async () => {
    expect(passRef("u", "2026-12-27")).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    const rpc = vi.fn(async () => ({ error: null }));
    const q = (rows: unknown[]) => {
      const c: Record<string, unknown> = {};
      for (const k of ["select", "eq", "in", "order"]) c[k] = () => c;
      c.limit = async () => ({ data: rows });
      return { from: () => c, rpc };
    };
    await buySavagePass(q([{ created_at: "2026-12-27T11:00:00Z" }]), "u", t);
    expect(rpc).not.toHaveBeenCalled();
    await buySavagePass(q([]), "u", t);
    expect(rpc).toHaveBeenCalledWith("deduct_coins", {
      p_user: "u",
      p_amount: 5,
      p_reference: passRef("u", "2026-12-27"),
    });
  });
});
