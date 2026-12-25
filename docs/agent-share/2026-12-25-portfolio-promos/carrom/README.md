# O.G Carrom Board — promotional pack

Prepared 25 Dec 2026. **Ready for review; not published.** Official Carrom branding and a custom, explicitly labelled board illustration; no claims about wagers, virtual currency or cash prizes. The board is an illustrative layout, not a screenshot or gameplay recording.

## Deliverables

| Files | Size / format | Alt description |
|---|---|---|
| `carrom-wide.svg`, `carrom-wide.jpg` | 1920 × 1080; editable SVG + RGB JPG | Navy and royal-blue O.G Carrom Board poster. Original official square OG art at upper left, silver text “Strike. Pocket. Play.”, an illustrated rosewood and brass carrom board, and free-browser-play call to action. |
| `carrom-story.svg`, `carrom-story.jpg` | 1080 × 1920; editable SVG + RGB JPG | Portrait “Your shot. Your table.” poster with original Carrom brand, illustrative board, a blue striker, and 1v1, 2v2 and OG B0T choices. |
| `carrom-square.svg`, `carrom-square.jpg` | 1080 × 1080; editable SVG + RGB JPG | Square “The board is calling.” poster with original icon, illustrated carrom board and free browser play URL. |
| `carrom-motion-vertical.mp4` | 1080 × 1920, 24fps, 22.000s, H.264/yuv420p; **video-only, no audio stream** | Four short motion-graphic scenes with animated aiming cue, labelled illustrated board, original icon, friend play and practice options, and a six-word end card. This is not gameplay footage. |

Each SVG has editable text, shapes, layout and illustration, with the original icon embedded as PNG. Body/headlines use locally installed Inter; heavyweight Inter is used for the editable render (the official site uses Lilita One / Archivo Black / Inter). No new brand art or mascot replacement.

### Headlines
- Strike. Pocket. Play.
- Your shot. Your table.
- The board is calling.

### Captions
1. Line up your next shot. Play O.G Carrom Board free in your browser, or sharpen your aim against OG B0T. https://carrom.ogbot.co.uk
2. Set up a friendly 1v1 or 2v2 match and meet at the board. Play O.G Carrom Board: https://carrom.ogbot.co.uk
3. The board is calling. From your first shot to your next challenge, enjoy classic carrom online. https://carrom.ogbot.co.uk

All posts using the illustrated board retain “BOARD ILLUSTRATION · NOT A SCREENSHOT.”

### Six-word end card
**Take your shot. Play carrom free.**

## Authentic source evidence

- Public official site https://carrom.ogbot.co.uk/ returned HTTP 200; observed deployment 3df68847-7f1a-5f8a-92d2-c9b80b3c2439. The public meta description verifies free browser play, its bot opponent (listed there literally as “OG BOT”), and player 1v1/2v2. Campaign copy follows the owner’s brand spelling “OG B0T” with a zero; original icon artwork is unchanged. No signed-in data was accessed.
- `source/icon-512.png`: official public https://carrom.ogbot.co.uk/icons/icon-512.png, HTTP 200 image/png, 512², Git-style content hash e2caf7ea003aaabb1644b8bdbb1614d0c0603772. Embedded unchanged in the posters.
- `source/og-image.jpg`: official social share reference at https://carrom.ogbot.co.uk/brand/og-image.jpg, HTTP 200 image/jpeg, Git-style content hash 903f1aa0dc7ba0811d483e7236fa235c84f1e43a. Used only as brand reference.
- `source/og-bot-face.webp` and `source/icon-192.png`: official brand reference files, unchanged, not embedded.
- Owner-authorized original Carrom source snapshot 2d9baef03882583295f6b6a32f7bbc4a959e707c: AGENTS.md describes the original rosewood bevel, brass corner caps, sunken surface, brass-lipped pockets and engraved coins. `src/components/carrom/canvas/boardArt.ts` supplies the default warm wood (#dea35a/#c0813a), frame (#5a2414/#2e0f07), ivory, black, red queen and blue striker colors. `src/components/carrom/game/config.ts` supplies dimensions (900-square, 60 frame, 34 pocket/20 coin/26 striker radii and baseline positions). The vector illustration references these authentic dimensions and colors, but is not an app capture or actual game state. `src/styles.css` establishes midnight navy, royal blue and polished silver.
- No third-party photos, stock imagery, paid tools, real accounts, player names, online transactions, wager/reward claims or music used.

## Editable source and re-render

`source/generate.py` generates the three editable poster SVGs, JPGs and four individual motion-scene SVGs (01-aim, 02-challenge, 03-bot, 04-end) and intermediate PNGs using Inkscape/Pillow. `source/render_motion.py` renders the 22s MP4 from the scene PNGs with moving aiming glint, pulse, progress strip and crossfades. Run these scripts in sequence. The temporary PNG render intermediates are intentionally not included; regenerate on demand. FFmpeg requires libx264. Fonts: Inter local installation; no paid font service.

## Verification

Opened the three final rendered JPGs and eight decoded MP4 frames at 1, 4, 6, 10, 12, 15, 17 and 21 seconds; all three layouts retain the entire board, visible labels, actual URL, original icon, and free-play CTA. JPG dimensions decoded as specified. FFprobe confirms 1080 × 1920 H.264 24fps, 22.000000 seconds and only one video stream. Visual and file checks complete; this is promotional material, not a native gameplay test.

Final SHA256:
- wide JPG `46595cc40eb191ddc4d9da1dd546a1f5ce70856b460e53d9d3db681aee36eef7`
- story JPG `13d98f3659a2d163172ea000c799cedcff2a7327cb6459512afdd55ef5b5562c`
- square JPG `b04bb69ab337b67912200b6799dcffe0710a40cf94b223d9af4640e0f11c0cfa`
- motion MP4 `eec818e8b40d3301fed2f0096ef3e58a737285d486dd932727dfa2377e947a14`
