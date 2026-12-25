#!/usr/bin/env node
/**
 * Check crawler-visible HTML and browser navigation for public/private SEO.
 * Start a loopback preview with a synthetic backend before running.
 * No authenticated accounts, uploads, purchases or production requests.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const base = new URL(process.env.BASE_URL ?? "http://127.0.0.1:8080");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "Use an isolated loopback preview");
const site = "https://ogbot.co.uk";
const privatePages = ["/", "/library", "/settings", "/admin", "/messenger", "/buy-coins", "/change-password"];
const publicPages = ["/welcome", "/styles/rap", "/policy", "/terms", "/trust", "/delete-account"];
const viewportSizes = [
  { name: "portrait", width: 390, height: 844 },
  { name: "landscape", width: 844, height: 390 },
  { name: "desktop", width: 1440, height: 900 },
];
const screenshots = process.env.SEO_SCREENSHOT_DIR;

const tags = (html, tag, attribute, value) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "gi"))].map((m) => m[0]).filter(
    (t) => new RegExp(`\\b${attribute}=["']${value}["']`, "i").test(t),
  );
const attr = (tag, name) => tag?.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1];
const directives = (value) => value?.split(",").map((part) => part.trim()) ?? [];
const href = (path) => new URL(path, base).href;

for (const path of [...privatePages, ...publicPages]) {
  const response = await fetch(href(path), {
    redirect: "manual",
    signal: AbortSignal.timeout(90_000),
  });
  assert.equal(response.status, 200, `${path}: unexpected document status`);
  const html = await response.text();
  const robots = tags(html, "meta", "name", "robots");
  const canonical = tags(html, "link", "rel", "canonical");
  assert.equal(robots.length, 1, `${path}: expected one robots tag in server HTML`);
  const values = directives(attr(robots[0], "content"));
  if (privatePages.includes(path)) {
    assert(values.includes("noindex") && values.includes("nofollow"), `${path}: robots allow indexing/following`);
    assert(!values.includes("index") && !values.includes("follow"), `${path}: contradictory robots`);
    if (path === "/") {
      assert.equal(canonical.length, 1);
      assert.equal(attr(canonical[0], "href"), `${site}/welcome`);
    } else {
      assert.equal(canonical.length, 0, `${path}: private route has a public canonical`);
    }
  } else {
    assert(values.includes("index") && values.includes("follow"), `${path}: public robots changed`);
    assert(!values.includes("noindex") && !values.includes("nofollow"), `${path}: contradictory public robots`);
    assert.equal(canonical.length, 1, `${path}: expected exactly one canonical`);
    assert.equal(attr(canonical[0], "href"), `${site}${path}`);
    assert(/<h1[\s>]/i.test(html), `${path}: missing public heading in server HTML`);
  }
  console.log(`SSR OK ${path}`);
}

// A track that doesn't exist: the friendly "Track unavailable" page, kept out of search (no soft 404s).
{
  const path = "/track/not-a-real-track";
  const html = await (await fetch(href(path), { signal: AbortSignal.timeout(90_000) })).text();
  const robots = tags(html, "meta", "name", "robots");
  assert.equal(robots.length, 1, `${path}: expected one robots tag in server HTML`);
  assert(directives(attr(robots[0], "content")).includes("noindex"), `${path}: a missing track can be indexed`);
  assert.equal(tags(html, "link", "rel", "canonical").length, 0, `${path}: a missing track has a canonical`);
  console.log(`SSR OK ${path} (noindex)`);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  if (screenshots) await mkdir(screenshots, { recursive: true });
  for (const { name, width, height } of viewportSizes) {
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
    // Keep browser checks isolated. Only the local app is allowed, no real backend.
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    try {
      for (const path of ["/welcome", "/styles/rap"]) {
        await page.goto(href(path), { waitUntil: "domcontentloaded" });
        await page.locator("h1").first().waitFor({ state: "visible", timeout: 60_000 });
        if (path === "/welcome") {
          // A heading can be present in the SSR fallback behind the loading screen.
          // Wait for a real hydrated CTA before treating screenshots as visual evidence.
          await page.getByRole("button", { name: "Create a Track", exact: true }).first().waitFor({
            state: "visible", timeout: 90_000,
          });
        }
        await page.waitForFunction(() =>
          [...document.querySelectorAll('meta[name="robots"]')].some((tag) => tag.content.startsWith("index, follow")),
        );
        assert.equal(await page.locator('meta[name="robots"]').count(), 1);
        assert.equal(await page.locator('link[rel="canonical"]').count(), 1);
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), `${site}${path}`);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
          `${name} ${path}: horizontal overflow`);
        if (screenshots) await page.screenshot({ path: join(screenshots, `${name}-${path.slice(1).replaceAll("/", "-")}.png`), animations: "disabled" });
      }
      // A signed-out guest can still enter the public site from a private route.
      await page.goto(href("/settings"), { waitUntil: "domcontentloaded" });
      await page.waitForURL((url) => url.pathname === "/welcome", { timeout: 30_000 });
      await page.locator("h1").first().waitFor({ state: "visible" });
      await page.waitForFunction(() =>
        document.querySelector('meta[name="robots"]')?.content.startsWith("index, follow"),
      );
      assert.equal(await page.locator('meta[name="robots"]').count(), 1);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), `${site}/welcome`);
      console.log(`Browser OK ${name}: public metadata + guest redirect`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

