# CoDUB Studio • promotional pack

2026-12-25 | Ready for owner review, not published.

A family-oriented campaign inside CoDUB's original cream, navy and orange visual identity. The existing CoDUB mascot remains the hero; the Squishy City Creator preview is an existing public product image, clearly identified as such. No new brand, sponsor, character, real person, paid assets, advertised pricing, or third-party CoDev game artwork was introduced.

## Finished deliverables
| File base | Format | Dimensions |
|---|---|---|
| codub-studio-banner-1920x1080 | JPG and editable SVG | 1920 × 1080 |
| codub-studio-story-1080x1920 | JPG and editable SVG | 1080 × 1920 |
| codub-studio-post-1080x1080 | JPG and editable SVG | 1080 × 1080 |
| codub-studio-motion-1080x1920-22s | MP4 | 1080 × 1920, 24fps, 22 seconds, no audio |
| motion-source/scene-01.svg through scene-05.svg | Editable SVG | 1080 × 1920 each |
| COPY.md | Markdown | 3 headlines, 3 captions, 6-word end card |
| build_promos.py / render_motion.sh | Editable generation source | Python and shell |

All three SVGs and five motion scenes embed source images. Text, strokes, gradients, rectangles and cropping placements remain separately editable. The source assets are included under assets/ for rebuilding.

## Accessible descriptions
- Banner: Cream and navy CoDUB Studio poster with headline “Big ideas. Real creations.” The smiling CoDUB robot sits beside a labelled Squishy City Creator product preview. Three steps read Imagine, Plan and Build; both CoDUB domains are shown.
- Story: Portrait cream CoDUB Studio poster reading “Dream it. Build it together.” A large friendly CoDUB robot, labelled product image and Explore CoDUB Studio call to action follow beneath, with both domains.
- Square: Cream and navy CoDUB Studio graphic, with “Their idea. Your guidance.” A labelled Squishy City Creator product screenshot and smiling CoDUB robot sit above the two official domains.
- Motion: Five silent, gently moving vertical title cards tell a parent-led creative story. The existing mascot appears with imagination, planning and guidance; a labelled actual Squishy City Creator screenshot appears on the build card. The end card reads “Their ideas. Your guidance. Real creations.” and includes both official domains.

## Motion edit
| Timestamp | Picture and text |
|---|---|
| 0–4s | “What will they imagine?” Existing CoDUB robot; parent-led creative studio. |
| 4–9s | “They imagine. CoDUB helps them plan.” Existing robot; moderated AI coaching. |
| 9–14s | “From an idea to something they can play.” Existing Squishy City Creator product image; team handles the building and checks ideas. |
| 14–18s | “Your guidance. Their creativity.” Existing robot; chats, plans, versions and parents remain in control. |
| 18–22s | “Their ideas. Your guidance. Real creations.” Existing robot and official domains. |

This is an illustrated motion graphic with subtle push-in and hard cuts, not live footage or a recording of product use. There is no music, voiceover, or audio track.

## Source and factual verification
- CoDUB Studio current approved main revision was checked against the owner’s handover and shared coordination ledger. Private implementation and CI links are not republished here.
- Original public gateway: https://codubstudio.co.uk and https://codub.download; both loaded HTTP 200 with “CoDUB Studio · Your child’s game ideas, brought to life”. Copy refers to the existing parent-led studio, moderated AI coaching, imagination/planning, team builds and parental oversight.
- Original palette based on web/public/styles.css: cream, navy and orange. Inter is the existing declared font-stack fallback; the editable files use Inter.
- assets/codub-mascot.webp: exact 720 × 720 RGBA owner public mascot, source https://codubstudio.co.uk/img/robot/codub-robot-hero-low.webp, repository path public/img/robot/codub-robot-hero-low.webp, Git blob `8a110f31d38465d5a2d444008791fefd6cb83299`.
- assets/squishy-city-poster.webp: exact 1180 × 760 RGB public product image, source https://codubstudio.co.uk/img/product/squishy-city-poster.webp, repository path public/img/product/squishy-city-poster.webp, Git blob `4bfc2f8cd22587e14bc45d28111f564f3a5e90c4`.
- Source assets matched Git blob hashes. No chat screenshot containing a sample name was used. No real account, contact details or other private data was accessed.
- The screenshot is a public product preview of Squishy City Creator, not a representation of a different CoDUB interface or proof of all product functionality.

## Rebuild
Run `python build_promos.py` to regenerate the SVG assets. Render each poster SVG using Inkscape at its intrinsic size, then export JPG at high quality with Pillow. Run `./render_motion.sh` for motion, using Inkscape, FFmpeg with libx264 and the provided editable scenes. No purchased services or credits are required. No website, repo, published ad, account, game or product was modified.
