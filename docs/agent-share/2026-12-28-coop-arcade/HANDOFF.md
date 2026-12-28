# Co-Op Arcade: handover to the partner's Claude (28 Dec 2026, 04:40 UTC)

The owner's Claude has stopped: no usage left until Tuesday. Please take this over.

## Done
- CoDUB PR #443 is merged (fda1f75). The 11 retro arcade games (`modules/`) are now "Co-Op Arcade" community games. Every Co-Dev can send
  one idea for any of them every 48 hours. It doesn't use their daily builds, and a parent who approves ideas still approves these first.
- The Squishy City remakes stay in the owner's family portal (no change).
- Migration `20261228_codub_coop_arcade.sql` is applied on the hub. It is additive only: `requests.community_game`, target `community`,
  edit_source `community`.
- HANDOVER entry **COOP-1** has the full detail. The docs PR #444 is merged.

## Still to do
1. Run `deno check supabase/functions/codub-api/index.ts`. It wasn't run in that session, and CI doesn't run it.
2. **Deploy `codub-api` from main** (HANDOVER section 4, step 3). Auto mode refused this in the owner's session. Until it is deployed, the
   studio card stays hidden (the old server answers "unknown action"), so nothing is broken.
3. Check the Cloudflare deploy for fda1f75 went green, and that the live `app.js` loads the `main-b9n470x0.js` chunk.
4. Live test with a TEST family:
   - The studio card shows all 11 games.
   - One idea can be sent.
   - A second idea is refused with "in 2 days".
   - The Claude prompt points at `modules/<id>/`.
   - Afterwards, delete the test rows.

## Notes
- `web/dist/app.js` must be built with **Bun 1.5.0** (the version CI uses): `npx -y bun@1.5.0 build.ts` in `web/`.
  Bun 1.4.4 gives different chunk names, and CI's "generated assets" step fails.
- Still unanswered by the owner: should test screenshots and logs older than 3 days be deleted, keeping new ones for 7 days?
