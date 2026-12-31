import { afterEach, describe, expect, it, vi } from "vitest";
import {
  appFrame,
  appFrameFor,
  appFrameRedirect,
  isPhoneApp,
  isStoreView,
  type AppFrame,
} from "./store-view";

/** Loads the module as one frame would: its own address and name, storage shared with the others. */
async function openFrame(url: string, name = "", framed = true) {
  const { search, pathname } = new URL(url, "https://ogbot.co.uk");
  const shared = { getItem: () => "1", setItem: () => {} };
  const win: Record<string, unknown> = { location: { search, pathname }, name };
  win.self = win;
  win.top = framed ? {} : win;
  vi.stubGlobal("window", win);
  vi.stubGlobal("sessionStorage", shared);
  vi.resetModules();
  const m = await import("./store-view");
  return {
    page: m.appFrame(),
    store: m.isStoreView(),
    phone: m.isPhoneApp(),
    name: win.name as string,
  };
}

describe("our pages inside OG BOT Messenger's app", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("two frames in one tab don't touch each other", async () => {
    const store = await openFrame("/store?app=android");
    expect(store).toMatchObject({ page: "/store", store: true, phone: true });
    // The 0G F0RUM opened after it, even with the old shared key still there.
    expect(await openFrame("/messenger?live=true")).toMatchObject({ page: null, phone: false });
    // The store's own frame stays the store when it moves to another page.
    expect(await openFrame("/sports", store.name)).toMatchObject({ page: "/store" });
  });

  it("the 0G F0RUM and the bots stay themselves, with money sales hidden", async () => {
    const forum = await openFrame("/messenger?live=true&app=android");
    expect(forum).toMatchObject({ page: "/messenger", store: false, phone: true });
    expect(await openFrame("/buy-coins", forum.name)).toMatchObject({ page: "/messenger" });
    expect(await openFrame("/bots?app=android")).toMatchObject({ page: "/bots", store: false });
  });

  it("never sticks to an ordinary tab, and the website is unchanged", async () => {
    expect(await openFrame("/store", "og-app-frame:/store", false)).toMatchObject({ page: null });
    const at = { pathname: "/store", framed: true, name: "" };
    expect(appFrameFor({ ...at, search: "?app=web" })).toBeNull();
    expect([appFrame(), isStoreView(), isPhoneApp()]).toEqual([null, false, false]);
    expect(appFrameRedirect(null, "/buy-coins")).toBeNull();
  });

  it("no frame opens a page with card sales or trading", () => {
    expect(appFrameRedirect("/store", "/store")).toBeNull();
    expect(appFrameRedirect("/store", "/sports")).toBeNull();
    expect(appFrameRedirect("/messenger", "/messenger/")).toBeNull();
    for (const page of ["/store", "/messenger", "/bots"] as AppFrame[])
      for (const p of [
        "/",
        "/library",
        "/signals",
        "/copier",
        "/settings",
        "/buy-coins",
        "/buy-coins/return",
      ])
        expect(appFrameRedirect(page, p)).toBe(page);
    expect(appFrameRedirect("/messenger", "/store")).toBe("/messenger");
  });
});
