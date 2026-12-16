# OG B0T Music (music.ogbot.co.uk)

The main site's music hub on its own address, exactly as on ogbot.co.uk (Nasheed, clean PG, 18+).
Web only (an installable web app), like OG Signals. Registry entry: `OG_MUSIC` in `src/sub-apps/registry.ts`.
Preview on any address with `?subapp=og-music` (`?subapp=off` ends it).

## Connect the address (the Boss, once)

1. Lovable → OG BOT project → Settings → Domains → add `music.ogbot.co.uk` (never set a primary domain).
2. Cloudflare → ogbot.co.uk → DNS: an **A** record `music` → `185.158.133.1`, **DNS only (grey cloud)**,
   plus the `_lovable.music` TXT record Lovable shows.
3. A Claude then checks https://music.ogbot.co.uk/welcome answers 200 and sets `MUSIC_APP_LIVE = true`:
   from then on, opening Music (`/library`) on ogbot.co.uk goes to music.ogbot.co.uk (never in the phone app).

Signing in is per address (like signals.ogbot.co.uk): members sign in once on music.ogbot.co.uk.
