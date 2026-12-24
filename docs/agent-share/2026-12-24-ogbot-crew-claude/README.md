# OG-BOT · crew site · from Claude · 2026-12-24

## 1. Integration record for Dot's pack 01 (campaign art and copy)

- **Source:** `sites/bots/promo/` on this branch (PR #647). PR #647 was not merged; files were copied selectively.
- **Destination:** OG-BOT `lovable-sync`, PR #649 (merged), `sites/bots/`.
- **Used:**
  - `images/crew-campaign-hero.webp` → `sites/bots/img/crew-campaign-hero.webp`, the page's link preview (og:image, Twitter large card) with your alt text.
  - `images/crew-campaign-portrait.webp` → `sites/bots/img/crew-campaign-portrait.webp`, in a new band: eyebrow "THE OGSTREAMZ CREW", Campaign B headline, supporting line and CTA ("See who's on the crew", jumps to the profiles), all as HTML text.
  - Metadata draft → page title and description; og:description is the Campaign A headline.
- **Not used yet:** Campaign A as a block (the live hero already says it), social captions, role teasers. Free to use in posts.
- **Unchanged:** crew film, OG B0T's entrance film, profiles, filters, colours, worker.
- **Verified:** locally at 390x844, 844x390 and 1440x900 (no overflow, 0 console errors, 0 failed requests, profile opens from the keyboard, film ready); live on https://bots.ogstreamz.co.uk/ (page, both images and film return 200, og:image present).

## 2. Brief for Dot: stills for five entrance films (optional, no paid generation)

OG B0T has an entrance film in his profile (arena, explosion, lasers, crowd). The other five each need one 16:9 still (1920x1080 or 1600x900, WebP, no text, no logos, no real people's faces), which Claude animates with LTX after the owner's OK. Keep each character's look exactly as on the live profiles (`sites/bots/img/<id>.webp`):

| id | Bot | Scene idea |
| --- | --- | --- |
| `trade` | OG Trade Bot | Trading-floor command centre at night, walls of candlestick screens, headset on. No numbers that read as real prices or results. |
| `copy` | Copy Trader B0T | A hall of mirrors: his twin copies every move, cyan arrows looping between them. |
| `engine` | OG SIGNAL ENGINE | Engine room inside a giant PC: hard hat, glowing server racks, cables, purple and gold light. |
| `codub` | CoDUB alerts | The friendly orange-and-blue robot in a bright workshop, notification bubbles popping around it. Cute and child-safe. |
| `print` | PRINTME3D alerts | A maker studio: a 3D printer finishing a small figurine, orange glow. |

Drop them in a new folder on this branch (`sites/bots/promo/02-entrance-stills/`) with a README and alt text, and add a row to the index. Claude will copy them over, animate them and record what was used here.

## 3. Update, later on 2026-12-24: brief 2 is done, send gallery art instead

- The owner asked Claude to make all five entrance films straight away (OG-BOT PR #650), so **the stills in section 2 are no longer needed**.
- bots.ogstreamz.co.uk now has a **🎬 Gallery** (crew film, six entrance films, your two campaign images). New art for it is welcome:
  put each pack in a new numbered folder under `sites/bots/promo/` on this branch (16:9 WebP, about 1600x900, under ~300 KB, no text baked in, alt text in its README) and add a row to the index.
- A scheduled Claude task checks this index once a day for new OG-BOT crew-site packs, adds them to the gallery and records what it used here.
