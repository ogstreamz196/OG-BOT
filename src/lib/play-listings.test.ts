import { describe, expect, it } from "vitest";
import { checkListings, listingNews, readListing, PLAY_APPS, type Listing } from "./play-listings";

const app = PLAY_APPS[1];
const page = (title: string, updated: string, extra = "") =>
  `<title id="main-title">${title} – Apps on Google Play</title><div>Updated on</div><div class="x">${updated}</div>${extra}`;
const live: Listing = { live: true, title: "OG Carrom", updated: "28 Oct 2026" };

describe("Google Play listing news", () => {
  it("reads a store page, and doubts anything odd", () => {
    expect(readListing(200, page("Cat &amp; Dog", "28 Oct 2026", 'aria-label="Rated 4.5 stars out of five stars"'))).toEqual({
      live: true,
      title: "Cat & Dog",
      updated: "28 Oct 2026",
      rating: "4.5",
    });
    expect(readListing(404, "Not found")).toEqual({ live: false });
    expect(readListing(503, "")).toBeNull();
    expect(readListing(200, "<title>Before you continue</title>")).toBeNull();
  });
  it("is quiet the first time and when nothing changed", () => {
    expect(listingNews(app, undefined, live).text).toBeNull();
    expect(listingNews(app, live, { ...live }).text).toBeNull();
    expect(listingNews(app, { ...live, rating: "4.5" }, live)).toEqual({ keep: { ...live, rating: "4.5" }, text: null });
  });
  it("tells of going live, updates, a new name and ratings", () => {
    expect(listingNews(app, { live: false }, live).text).toContain("is live on Google Play");
    expect(listingNews(app, live, { ...live, updated: "26 Dec 2026" }).text).toContain("Updated on 26 Dec 2026");
    expect(listingNews(app, live, { ...live, title: "New" }).text).toContain("New name: New");
    expect(listingNews(app, { ...live, rating: "4.1" }, { ...live, rating: "4.3" }).text).toContain("4.1 → 4.3");
  });
  it("needs two missing answers in a row before saying an app is gone", () => {
    const one = listingNews(app, live, { live: false });
    expect(one.text).toBeNull();
    expect(listingNews(app, one.keep, { live: false }).text).toContain("no longer on Google Play");
    expect(listingNews(app, one.keep, live).keep.missing).toBeUndefined();
  });
  it("tries again when Telegram didn't take the message", async () => {
    const get = async (u: string) =>
      u.includes(app.id) ? { status: 200, html: page("OG Carrom", "26 Dec 2026") } : { status: 404, html: "" };
    const lost = await checkListings({ [app.id]: live }, get, async () => false);
    expect(lost.told).toBe(0);
    expect(lost.book[app.id]).toEqual(live);
    const said: string[] = [];
    const ok = await checkListings(lost.book, get, async (t) => (said.push(t), true));
    expect(said).toHaveLength(1);
    expect(ok.book[app.id].updated).toBe("26 Dec 2026");
  });
});
