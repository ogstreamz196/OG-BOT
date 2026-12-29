import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("@/lib/savage-pass.functions", () => ({ mySavagePass: vi.fn() }));

const box = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
const { answeredHere, saveGuestAge } = await import("./use-age");
const child = { m13: "2023-06", m18: "2099-06" } as Parameters<typeof saveGuestAge>[0];
const adult = { adult: true } as Parameters<typeof saveGuestAge>[0];
const KEY = "og:guest-age";

describe("a visitor's age answer", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", box());
    vi.stubGlobal("sessionStorage", box());
    vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  });

  it("forgets an under-18 answer from the version pop-up once the tab is closed", () => {
    saveGuestAge(child, null, "g1", true);
    expect(answeredHere()).toBe(true);
    expect(localStorage.getItem(KEY)).toBeNull();
    vi.stubGlobal("sessionStorage", box());
    expect(answeredHere()).toBe(false);
  });

  it("can't be swapped for an adult one in the same visit", () => {
    saveGuestAge(child, null, "g1", true);
    saveGuestAge(adult, "99999999999999.x", "g1", true);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("remembers an adult from the pop-up, and an under-18 answer from the birthday screen", () => {
    saveGuestAge(adult, "99999999999999.x", "g1", true);
    expect(localStorage.getItem(KEY)).toContain("adult");
    vi.stubGlobal("localStorage", box());
    saveGuestAge(child, null, "g1");
    expect(localStorage.getItem(KEY)).toContain("m18");
  });
});
