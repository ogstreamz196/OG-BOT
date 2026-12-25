# OG B0T Music · portfolio promotion pack

**Source status:** owner-authorized static design pack for the existing OG B0T Music module of the OGSTREAMZ Hub. Not a separate product and not a website release. All poster typography remains editable, and the reel is silent motion graphics. No actual song, protected recording, lyric, playback, synthetic music, account data or customer content was requested or retrieved.

## Deliverables

| Filename | Bytes | Format / alt text |
|---|---:|---|
| `01-banner-1920x1080.jpg` | 347025 | 1920×1080. Dark navy/chrome-red OG B0T Music banner with existing TV-headed mascot and library visualizer art; Make a Track. Make it yours. OGSTREAMZ Hub. |
| `01-banner-1920x1080.svg` | 5504 | Editable 1920×1080 banner, live text, linked artwork and geometric shapes. |
| `02-story-1080x1920.jpg` | 346850 | 1080×1920. OG B0T Music story with original mascot, music visualization, headline Your idea. Your sound., hub identification and music domain. |
| `02-story-1080x1920.svg` | 5643 | Editable story layout, text and linked art. |
| `03-square-1080x1080.jpg` | 204359 | 1080×1080. Square OG B0T Music promo, original red mascot and abstract visualizer, Create. Keep. Share., music domain and hub identity. |
| `03-square-1080x1080.svg` | 5301 | Editable square social creative. |
| `ogbot-music-vertical-1080x1920-24s-silent.mp4` | 2968722 | 1080×1920, 24.000s, 30fps, 720 frames, H.264/yuv420p video-only. Silent motion graphics: make a track, select a style, library and share link; final brand CTA. |
| `decoded-contact-vertical.jpg` | 201689 | Six actual decoded frames at 2, 6, 10, 14, 18 and 22 seconds. |
| `PROMO-COPY.md` | 1124 | Three headlines, three captions, six-word end-card line. |
| `make_posters.py` | 4918 | Editable SVG generator for all three aspects. |
| `render_music_reel.py` | 4870 | Editable silent-reel timeline, typography, layout and source paths. |

### Source assets (included, not generated music)

| File | Bytes | Source |
|---|---:|---|
| `assets/og-bot-master-logo-900.webp` | 79794 | Exact `src/assets/og-bot-master-logo-900.webp` at commit `062cb8e0d0c6d986828edd7d35f1fd168da3c76f`, Git blob `d82593c7e463e0bdd4a3ed56b3afcd4d5dd72318` (verified hash). |
| `assets/og-bot-master-logo-900.png` | 616889 | Lossless PNG conversion of the same original for SVG renderer compatibility; original image unchanged. Only the mascot region is displayed, clipping away the legacy embedded lettering; new text uses OG B0T with the numerical zero. |
| `assets/musichub-hero.jpg` | 53644 | Exact existing `src/assets/musichub-hero.jpg` at same commit, Git blob `16931155e47ee26d4572e0046bb61286d88de779` (verified hash). Existing abstract sound-ring artwork, not any recording. |
| `assets/LilitaOne-Regular.ttf` | 28092 | Original OG-BOT display font family, obtained from [official Google Fonts open-source repository](https://github.com/google/fonts/tree/main/ofl/lilitaone). |
| `assets/LilitaOne-OFL.txt` | 4392 | Lilita One license. |
| `assets/Inter-Regular.ttf` | 342408 | Site sans font family, local installed Inter regular. |
| `assets/Inter-Bold.ttf` | 344072 | Site sans font family, local installed Inter bold. |
| `assets/Inter-OFL.txt` | 4377 | Inter license. |

The original Make a Track cover was inspected but excluded: it contains blue lettering. All new campaign text is white, muted silver or red and uses exact OG B0T spelling. No independent subscription price, performance or entitlement claims, no invented screenshots or user activity.

## Source verification and brand context

- Exact [`lovable-sync` source](https://github.com/ogstreamz196/OG-BOT/tree/062cb8e0d0c6d986828edd7d35f1fd168da3c76f): `CLAUDE.md` names OG B0T, OG B0T PRO and no blue text. `src/styles.css` sets Lilita One display, Inter sans, midnight/card backgrounds and silver foreground/accent. `src/sub-apps/registry.ts`, `OG_MUSIC`, confirms `music.ogbot.co.uk`, same main shell Music Hub, own `/manifests/og-music.webmanifest` and /library home. `src/sub-apps/MusicLanding.tsx` confirms Make a Track/style selection, Library and Share links and existing brand images used here. These are the only features promoted; the campaign does not claim free generation, model capability, vocal quality, paid benefits, faster creation, or product availability.
- Independent public GET checks: `https://music.ogbot.co.uk/` and `/welcome` returned 200; `/manifests/og-music.webmanifest` returned 200 with name **OG B0T Music**, start URL `/library`, scope `/`. Initial server-rendered root metadata shows generic main-site title and canonical `https://ogbot.co.uk/welcome`; source explicitly resolves the music host on client. No sign-in, playback or runtime media was attempted. This is public product/address mapping, not a verification of authenticated features.
- Shared index, `WHO-TOUCHED-WHAT.md`, `CLAUDE.md`, `AGENTS.md` and current handover read. No existing site source was edited or deployed.

## Reproduction / review

All SVG images use relative `assets/` paths. Install the supplied open-source fonts for exact type appearance. Run `python make_posters.py` to regenerate editable SVGs; render PNGs with Inkscape and convert to exact-size JPEG at high quality (original JPG exports verified). `python render_music_reel.py` creates the silent H.264 MP4 using Python, Pillow, NumPy and FFmpeg/libx264; the source imports no audio. Decorative animated bars are geometric, not a musical waveform analysis or audio recording.

All three rendered JPGs were visually inspected, and dimensions verified. The six decoded reel frames were visually checked for brand, structure, CTA and image layout; every frame passed FFmpeg decode. FFprobe confirms a single video stream, 24.000 seconds, 30 fps / 720 frames, yuv420p, H.264, and no audio stream. MP4 SHA-256 `429571e75e945f325286329f33e6b9fe16d2c1007c9c37c0b8979502933e450f`.
