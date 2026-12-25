# Squishy City — December 25 native promo pack

**Draft creative files for owner/release-coordinator review; not published or sent.** Product: [squishy.city](https://squishy.city). Owner’s original Squishy City colours, mascot artwork and native game visuals are retained. No other CoDev games, real children, faces, real player account data, advertising trackers, paid services, gameplay changes or audio were used. Illustrative title art is specifically labelled; game pictures are actual synthetic verification screenshots (not gameplay footage or live user sessions).

## Campaign copy

| Creative | Original headline | Suggested caption |
| --- | --- | --- |
| Landscape | **Small Squishy. Big City.** | Meet your Squishy and explore a colourful 3D town. Discover native mini-games and build your own adventure. Play free in your browser at squishy.city. |
| Portrait | **Your next adventure starts here.** | From Tower Builder to Squishy Glide and Bubble Blast, discover different ways to play at your own pace. Made for ages 5–12. No ads. squishy.city. |
| Square | **Build. Explore. Play.** | Stack buildings, glide through rainbow hoops and steer through Bubble Blast. Little adventures, big smiles. Play free at squishy.city. |

**Six-word end card:** Little Squishys. Big adventures. Play free.

The site/domain is displayed separately from the six-word end card. The verified public manifest, homepage metadata and project README support the stated free browser play, no ads and target ages 5–12. This pack does not claim physical-device performance, certified safety, absolute privacy guarantees, app-store availability or features from unmerged work.

## Deliverables and accessibility text

| Filename | Target size / duration | Suggested alt text |
| --- | --- | --- |
| `squishy-city-landscape-1920x1080.svg` / `.jpg` | 1920 × 1080 (16:9) | Squishy City campaign poster reading “Small Squishy. Big City.” in violet on a pastel candy-coloured background. Official illustrated Squishy characters above real 3D city and Tower Builder game screenshots; play free at squishy.city. |
| `squishy-city-portrait-1080x1920.svg` / `.jpg` | 1080 × 1920 (9:16) | Vertical Squishy City poster with original illustrated title art and four labelled game screenshots: city exploration, Tower Builder, Squishy Glide and Bubble Blast. Headline “Your next adventure starts here.” No ads, ages 5–12; squishy.city. |
| `squishy-city-square-1080x1080.svg` / `.jpg` | 1080 × 1080 (1:1) | Square candy-colour campaign graphic reading “Build. Explore. Play.” with actual construction, kite-gliding and bubble game views and the original Squishy City mascot icon. Play free at squishy.city. |
| `squishy-city-silent-promo-1080x1920.mp4` | 1080 × 1920, 24 fps, 22 s, silent | A short vertical motion montage of official illustrated title art and native game screenshots: explore the city, build and bounce, take to the skies, then the end card “Little Squishys. Big adventures. Play free.” squishy.city. |
| `motion/scene-01.svg` … `scene-05.svg`, `motion/timeline.json`, `build-promo.py` | Editable source | Standalone SVG scenes with editable vector text and embedded original image assets; timeline and reproducible FFmpeg still-image renderer. |
| `assets/` | Source image copies | Exact authorized product artwork and verified gameplay screenshots, with Tower Builder cropped to exclude synthetic player nickname panels. |

The three poster SVGs use editable standalone text, vector shape groups and embedded raster assets. Text uses **Nunito**, matching the actual site's font family; export at the existing dimensions for consistent results. JPG exports use quality 94 with no chroma subsampling. Motion is a still-image promotion (soft push-ins and crossfades, no game recording). To rebuild the pack, run `python build-promo.py` with Pillow, Nunito fonts, Inkscape, and FFmpeg available; the source does not download or generate any art/audio.

## Source evidence

Reference: Squishy City verified release at https://squishy.city. Native Glide, Tower Builder, Bubble Blast, Day/Night and HUD releases were verified. All screenshots below originate from owner-authorized project verification artifacts, captured with isolated synthetic saves. No live player accounts or actual financial actions involved.

* `assets/official-title-art.jpg` — official title art, 1200×630, SHA-256 `34468ff4c14dfac5d22b5f5b2a845b7e414276f5106942b3e37abdac19caed90`. The official homepage uses this as the owner’s title picture. Illustrative, not a game screenshot. Exact bytes.
* `assets/official-mascot-icon.png` — official icon, 512×512, manifest icon, SHA-256 `1b807ebf74e162c44a2e00fe69f328bc43c21de0a63f3f3a33379449f414f6c9`. Exact bytes.
* `assets/city-live-check.png` — actual **synthetic** city screenshot, 1440×900, exact file `1440x900-light-original-city.png` from final Glide full verification. SHA-256 `7aad5135cd7e1d40002e535aad9230b68582270c7cefa20b5bba223ba3da79de`. Name refers to the release verification source, not a live player session.
* `assets/glide-gameplay.png` — 1440×900 `1440x900-original-05-course.png`, Glide final native verification. SHA-256 `6bf44084d16ecd92ca799f37100de8faf56ecf9c8d551ee88a3a2807fb6df0f7`. Exact native game screenshot.
* `assets/bubble-blast-gameplay.png` — 1440×900 `1440x900-original-03-play.png`, Bubble Blast final native. SHA-256 `48d1b129883dcb46cbf75bd9f7892b4dc0ffba2a57e8b00e9aa0b836bf26239b`. Exact native game screenshot.
* `assets/tower-builder-gameplay-crop.png` — central 1120×700 crop (source box x=190,y=150,x=1310,y=850) of exact source `1440x900-original-02-play.png` from Tower Builder, final native. Original SHA-256 `331af36976a9e2ee307bcfe6d6ddbc6ab88fb8f33eece1ef3f8d2099803d8186`, crop SHA-256 `b8a54b62207e011f80f977ff9341402e592c88401bc04a3d4917202b195a412f`. Crop removes synthetic nickname panels; no invented imagery.

## Review

Review the exported poster layouts at intended display size and video on a vertical device before external publication. The artwork and stills are promotional assets only; they do not represent an actual interactive button or a live child account. No external publication, ads or website/repository changes are part of this pack.

## Export QA (reviewed 25 December)

- All three JPGs decoded and were visually reviewed; the portrait decoration remains clear of the headline, and the URL and subline use a solid dark-violet background. Calculated nominal contrast: white #FFFFFF on #39206C is **13.15:1**; cream #FFF0D7 on #39206C is **11.71:1** (both exceed 4.5:1).
- All eight SVG files parsed as XML and their raster image references are embedded data URIs. No private source links or external dependencies in the SVGs. Original source images decoded successfully.
- MP4 independently probed: **1080 × 1920, H.264, yuv420p, 24 fps, 528 frames, exactly 22.000 seconds**, single video stream and **no audio stream**. Full FFmpeg decode succeeded. Sample frames from all five scenes reviewed at 1, 5.5, 10, 14.5, 18.5 and 21.5 seconds. This is a motion montage of genuine verification stills and expressly labelled title illustration, not recorded gameplay footage.
- No real player information, synthetic player nicknames, generated media, audio or personal data are shown. The Tower Builder central crop specifically avoids the synthetic nickname panel.

### Export integrity (bytes and SHA-256)

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `assets/bubble-blast-gameplay.png` | 134,976 | `48d1b129883dcb46cbf75bd9f7892b4dc0ffba2a57e8b00e9aa0b836bf26239b` |
| `assets/city-live-check.png` | 1,141,148 | `7aad5135cd7e1d40002e535aad9230b68582270c7cefa20b5bba223ba3da79de` |
| `assets/glide-gameplay.png` | 162,315 | `6bf44084d16ecd92ca799f37100de8faf56ecf9c8d551ee88a3a2807fb6df0f7` |
| `assets/official-mascot-icon.png` | 182,488 | `1b807ebf74e162c44a2e00fe69f328bc43c21de0a63f3f3a33379449f414f6c9` |
| `assets/official-title-art.jpg` | 211,967 | `34468ff4c14dfac5d22b5f5b2a845b7e414276f5106942b3e37abdac19caed90` |
| `assets/tower-builder-gameplay-crop.png` | 90,332 | `b8a54b62207e011f80f977ff9341402e592c88401bc04a3d4917202b195a412f` |
| `build-promo.py` | 13,935 | `4ac2d562892f0db3207e2b8264074dfc13baa8b011d125fa983fe51502c7656b` |
| `motion/scene-01.svg` | 774,675 | `655a2c1ac49707aceeae521accd3097cb1b33ab053ac05858d77f01c17aa478d` |
| `motion/scene-02.svg` | 2,013,591 | `79fffaa35b43ffc3280c1566f342d5778f0fe90717cecab819505d4490d26af1` |
| `motion/scene-03.svg` | 549,127 | `bf1a63af18cc8c678cdf287184ef0530f373ac50b78ad7f5dccbb1d25e5d6e87` |
| `motion/scene-04.svg` | 708,487 | `e46a45276d0d6ab649d11532f1240bf465ea81919c5e1d2d79a45d68c35f03b5` |
| `motion/scene-05.svg` | 491,270 | `57ea57128e11b5cc4e4b287dc1ace7cc3e4fdd2c51f3ca2069a7800c3931e4d6` |
| `motion/timeline.json` | 443 | `a0c7d5e6a11581fc4fdeb2ab0cc21a05bbba507615099522aa341657a2cad0dc` |
| `squishy-city-landscape-1920x1080.jpg` | 720,448 | `90addc167ac510e4a15838b0d4e56ff0c8948039822819509c103910a23e24cd` |
| `squishy-city-landscape-1920x1080.svg` | 2,174,253 | `2935020c721e2388853d5fcc02a081fc764006b2e579655488d6c1beafeeebf6` |
| `squishy-city-portrait-1080x1920.jpg` | 730,099 | `acf364c9c3bdeebe87c33921c160bc8f593cc3be4c26e992f158f6375440964f` |
| `squishy-city-portrait-1080x1920.svg` | 2,571,287 | `13e3e1d2e9b6a804d868ce7e7020e793d14014afd0d37f4f174add92f7a6693f` |
| `squishy-city-silent-promo-1080x1920.mp4` | 9,303,456 | `c66b7e4dd2d5ec9f83b797e8dbad83bb89e3bd6f443ac0686c9ff1451c4ee47c` |
| `squishy-city-square-1080x1080.jpg` | 304,414 | `0f98b3c7fd30ba5b791bf468314631844c205c6e81820ad6e681e17b4d4f3264` |
| `squishy-city-square-1080x1080.svg` | 765,817 | `fb78b5b3e5fa85ba6472e31aeca7093971b09a1952693692fc4940446b5a3fa3` |
