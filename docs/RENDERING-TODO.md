# To-do: AI image, 3D and video rendering for the game (work to complete)

Last updated: 2026-11-29. Owner: the Boss. Status: to do, not started. Anyone picking this up, read the whole file first, then add your own line under "In progress" before you start.

## Goal

Render the game's images with Meshy (3D) and LTX Studio (video), then improve the graphics across the app, one asset at a time. The Boss wants to see each result before it replaces anything live.

## Keys

The Boss's API keys are stored in the OGSTREAMZ hub (Supabase project zqwngcndkxgxuwqyxihi), as Edge Function secrets named `LTX_API_KEY` (LTX Studio) and `MESHY_API_KEY` (Meshy). Use them only from inside an Edge Function in the hub. Never read them into chat, a commit, a PR, a log, a doc or the app. Don't use the hub's Vault for them, because they aren't stored there. Those two Vault entries are `codub_cron_key` and `dev_b055_pin`, and they're unrelated.

The other Supabase project in the account, "AI FORGE OFFLINE" (hukxeaewihywbkstkgyf), is paused. Don't restore it without the Boss's go-ahead.

## Tasks

1. Inventory the game's images. List every image the game and its screens use, with its size, where it appears, and which ones are placeholders or weak. Write the list into this file.
2. Build the render function. Create an Edge Function in the hub, named after the app (for example `padel-rival-render`), that calls Meshy and LTX using `MESHY_API_KEY` and `LTX_API_KEY`. It should take an asset name and a prompt, return only the rendered file's storage path, and never return or log a key.
3. Store the results. Save each render to Supabase Storage under a clear name, and keep the original image so it can be restored.
4. Record every render. Add a table that logs the asset, prompt, service, date, output path and cost, so every render can be traced.
5. Render one asset first. Pick one image from the inventory, generate it, and show the Boss the before and after.
6. Switch live only on approval. Put the new image behind a feature flag, and switch it on only after the Boss approves. The flag must turn it back off quickly.
7. Work through the rest. Go through the remaining game images one at a time, then other graphics in the app.
8. Video last, or in parallel if the Boss asks. Use LTX for short clips once the 3D and image work is working.

## Rules

- Padel Rival is a store app. Anything that makes store approval harder stays on the website only. Check `native-policy` before shipping any render feature to the apps.
- Never break the website. If a render fails, the old image stays.
- No AI model names in commits, PRs or code.
- Keep costs visible. Both services have paid tiers, so set a per-run limit and log the cost of each render.
- Don't delete the originals or any stored renders.

## Open questions for the Boss

- Which game images come first?
- What is the budget per render or per week?
- Should video (LTX) come after the 3D work, or in parallel?

## In progress

- 2026-12-01 (Boss's Claude, OG B0T): LTX promo videos. The hub function `ogstreamz-ltx` (source in
  OG B0T's repo, supabase/hub/functions/ogstreamz-ltx) renders every app's LTX videos from the job list
  `public.hub_ltx_jobs` (RLS on, no policies: only an admin adds rows, so calling the function never starts
  new spending). Each call sends queued jobs to LTX (async v2 text-to-video), checks running ones, and when
  one is done puts the MP4 in OG VAULT's download storage (files/og-hub/<app>-media-promo-<portrait|landscape>/)
  and lists it in its OG VAULT folder (staff only), logging the link and cost on the row. First batch: one
  TikTok (1080x1920) and one YouTube (1920x1080) clip, 20 s with sound, for OG B0T, Why and CoDUB (6 clips,
  about $15.60). New OG VAULT folders: OG B0T > MEDIA and Why > MEDIA > Promo videos (portrait / landscape).
  To make more: insert rows into public.hub_ltx_jobs (prompt, model, resolution, duration, r2_key,
  category_id, usd_per_second), then POST the function with the hub's anon key until every row is stored.
