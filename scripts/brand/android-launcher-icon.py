"""Makes the OG BOT Android launcher icons and opening screens from the Google Play store icon, so the installed app matches the listing.

Google rejected the 9 October 2026 update because they differed. Run from the repo's root (needs Pillow):
    python scripts/brand/android-launcher-icon.py scripts/brand/og-bot-store-icon-512.png
"""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

RES = Path("android/app/src/main/res")
BACKGROUND = (4, 8, 18)  # the store icon's own edge colour; also values/ic_launcher_background.xml
SCALE = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
ART = 0.63  # of the 108dp canvas: phones show the middle 72dp, and a round mask keeps the whole name

store = Image.open(sys.argv[1]).convert("RGB")
# The last few columns of the store file are a grey sliver; a phone would show it as a line.
art = store.crop((0, 4, 504, 508))


def feathered(size: int) -> Image.Image:
    """The art with soft edges, so it melts into the background colour."""
    im = art.resize((size, size), Image.LANCZOS)
    edge = max(2, round(size * 0.05))
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rectangle((edge, edge, size - edge - 1, size - edge - 1), fill=255)
    im.putalpha(mask.filter(ImageFilter.GaussianBlur(edge / 2)))
    return im


for name, k in SCALE.items():
    out = RES / f"mipmap-{name}"
    canvas = round(108 * k)
    size = round(canvas * ART)
    fg = Image.new("RGBA", (canvas, canvas), BACKGROUND + (255,))
    at = (canvas - size) // 2
    fg.alpha_composite(feathered(size), (at, at))
    fg.convert("RGB").save(out / "ic_launcher_foreground.png", optimize=True)

    side = round(48 * k)
    big = art.resize((side * 4, side * 4), Image.LANCZOS)
    for file, radius in (("ic_launcher.png", 0.18), ("ic_launcher_round.png", 0.5)):
        shape = Image.new("L", big.size, 0)
        ImageDraw.Draw(shape).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), radius=side * 4 * radius, fill=255)
        icon = big.copy().convert("RGBA")
        if radius == 0.5:  # shrink the art so the round edge doesn't cut the name
            inner = feathered(round(side * 4 * 0.94))
            icon = Image.new("RGBA", big.size, BACKGROUND + (255,))
            o = (side * 4 - inner.width) // 2
            icon.alpha_composite(inner, (o, o))
        icon.putalpha(ImageChops.multiply(icon.getchannel("A"), shape))
        icon.resize((side, side), Image.LANCZOS).save(out / file, optimize=True)

# The opening screens (they were Capacitor's blue placeholder on white): the art in the middle of the same dark colour.
for file in RES.glob("drawable*/splash.png"):
    w, h = Image.open(file).size
    screen = Image.new("RGBA", (w, h), BACKGROUND + (255,))
    logo = feathered(round(min(w, h) * 0.5))
    screen.alpha_composite(logo, ((w - logo.width) // 2, (h - logo.height) // 2))
    screen.convert("RGB").save(file, optimize=True)
