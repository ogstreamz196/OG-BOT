# Sub app web addresses: the one change CoDUB needs

Every `*.ogbot.co.uk` address is answered by the `codub-apps` Cloudflare worker. For a name it doesn't
know, it asks `codub-api?action=app_site&slug=<name>`; when the answer has a `target_url`, the worker
forwards the whole request there (keeping the address in `x-forwarded-host`). The website then sees it's
on `roasttracks.ogbot.co.uk` and runs as Roast Tracks.

`appSite()` in codub-api (CoDUB-Launchpad repo, `supabase/functions/codub-api/index.ts`) only looks at
`codub.children`. The hub table `public.hub_subdomains` (slug, target_url, app_name, accent) holds the sub
apps' addresses; `roasttracks → https://ogbot.co.uk/` is already in it. The change: when no CoDUB app has
the slug, answer from that table.

```ts
async function appSite(slug: string) {
  if (!SLUG_RE.test(slug)) fail(404, "Unknown app");
  const [c] = await sql`select ... from codub.children c ... where c.app_slug = ${slug}`;
  if (!c || c.status === "cancelled" || !c.app_pushed_at) {
    // OG B0T's sub apps (OG-BOT/SUB-APPS): forwarded to their site.
    const [h] = await sql`select app_name, accent, target_url from public.hub_subdomains where slug = ${slug}`;
    if (h) return { app_name: h.app_name, short_name: null, icon: null, background: null, accent: h.accent,
      target_url: h.target_url, paused: false, app_key: null, version: null, released_at: null, config_url: null };
    fail(404, "Unknown app");
  }
  ...
}
```

Nothing else changes: CoDUB's own apps answer first, and a slug in neither place is still "Unknown app".
After it's deployed, `https://roasttracks.ogbot.co.uk` opens Roast Tracks (the worker caches answers for
30 seconds).
