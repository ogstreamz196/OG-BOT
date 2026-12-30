import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { bandFromMeta, bandOf, pickedRecord, savageAllowed } from "./age-mode";
import { passDays, passUntil } from "./savage-pass";
import { buySavagePass, passRef } from "./savage-pass.server";
import { saveAge } from "./age.server";
import { isExplicitSong } from "./explicit-songs";
import { adultMeta } from "../../supabase/functions/_shared/age";

const now = new Date("2026-12-27T12:00:00Z");

describe("the under-18 and 18+ versions", () => {
  it("one tap decides, and an under-18 is asked again after five years, never moved up", () => {
    expect(pickedRecord(true, now)).toEqual({ adult: true });
    const young = pickedRecord(false, new Date("2026-06-15T00:00:00Z"));
    expect(young).toEqual({ m13: "2026-06", m18: "9999-12" });
    expect(bandOf(young, new Date("2026-06-15T00:00:00Z"))).toBe("teen");
    expect(bandOf(young, new Date("2031-06-30T00:00:00Z"))).toBe("teen");
    for (const d of ["2031-07-01", "2060-01-01"]) {
      expect(bandOf(young, new Date(`${d}T00:00:00Z`))).toBeNull();
      expect(adultMeta({ og_age: young }, new Date(`${d}T00:00:00Z`))).toBe(false);
    }
    const firstDays = { m13: "2026-12", m18: "2032-01" }; // taps saved on 29 and 30 Dec 2026
    expect(bandOf(firstDays, new Date("2031-12-31T00:00:00Z"))).toBe("teen");
    expect(bandOf(firstDays, new Date("2032-01-01T00:00:00Z"))).toBeNull();
    expect(JSON.stringify(young)).toMatch(/^\{"m13":"\d{4}-\d{2}","m18":"\d{4}-\d{2}"\}$/); // what the database takes
  });
  it("answers from the old birthday screen still count", () => {
    expect(bandOf({ m13: "2024-01", m18: "2029-01" }, now)).toBe("teen");
    expect(bandOf({ m13: "2029-06", m18: "2034-06" }, now)).toBe("child");
  });
  it("nothing asks for a date of birth any more", () => {
    for (const f of [
      "components/age/AgeDialog.tsx",
      "components/age/VersionDialog.tsx",
      "components/settings/PreferencesPanel.tsx",
      "components/videos/MusicVideosPage.tsx",
      "lib/age.functions.ts",
      "routes/terms.tsx",
    ])
      expect(
        readFileSync(`src/${f}`, "utf8").replace(
          /Never a date of birth|never gives a date of birth/g,
          "",
        ),
      ).not.toMatch(/birthday|date of birth|bday/i);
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
    const updateUserById = vi.fn(async () => ({ error: null }));
    const saved = (og_age: unknown) => ({
      rpc,
      auth: {
        admin: {
          getUserById: async () => ({ data: { user: { app_metadata: { og_age } } }, error: null }),
          updateUserById,
        },
      },
    });
    // Still running: it can't be changed.
    rpc.mockResolvedValueOnce({ data: "locked", error: null });
    expect(await saveAge(saved(pickedRecord(false)), "u", { adult: true })).toBe("locked");
    expect(updateUserById).not.toHaveBeenCalled();
    // Run out: cleared, then the new answer counts.
    rpc.mockResolvedValueOnce({ data: "locked", error: null });
    const old = { m13: "2020-01", m18: "9999-12" };
    expect(await saveAge(saved(old), "u", { adult: true })).toBe("saved");
    expect(updateUserById).toHaveBeenCalledWith("u", { app_metadata: { og_age: null } });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    await expect(saveAge({ rpc }, "u", { adult: true })).rejects.toThrow("Try again");
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(saveAge({ rpc }, "u", { adult: true })).rejects.toThrow("Try again");
  });
  it("the server guards the shared room and never streams unchecked words to under-18s", () => {
    const room = readFileSync("src/lib/community.functions.ts", "utf8");
    expect(room.match(/await adultsOnly\(/g)?.length).toBe(5);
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
