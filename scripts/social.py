"""Generate the gallery's 1200 x 630 social cards. Requires Pillow."""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


root = Path(__file__).resolve().parent.parent
assets = root / "assets"
output = assets / "social"
catalog = json.loads((root / "catalog.json").read_text())
backgrounds = catalog["backgrounds"]
featured = next((entry for entry in backgrounds if entry.get("featured")), backgrounds[0])
canvas = (31, 31, 31)
text = (227, 227, 227)
muted = (166, 166, 166)
accent = (130, 191, 255)


def font(size):
    return ImageFont.load_default(size=size)


def art(entry):
    variant = entry["variants"][0]
    if "socialFrame" in variant:
        with Image.open(assets / variant["file"]) as image:
            image.seek(variant["socialFrame"])
            return image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
    with Image.open(assets / variant["preview"]) as image:
        return image.convert("RGB")


def backdrop(entry):
    image = ImageOps.fit(art(entry), (1200, 630), method=Image.Resampling.LANCZOS)
    overlay = Image.new("RGB", image.size, canvas)
    mask = Image.new("L", image.size)
    draw = ImageDraw.Draw(mask)
    for x in range(image.width):
        strength = 255 if x < 420 else max(0, round(255 * (1 - (x - 420) / 330)))
        draw.line((x, 0, x, 629), fill=strength)
    return Image.composite(overlay, image, mask)


def brand(draw):
    draw.text((60, 51), ">_", fill=accent, font=font(27), stroke_width=1)
    draw.text((100, 54), "awesome.agents.backgrounds", fill=text, font=font(22), stroke_width=0)


def title(draw, lines, x=60, y=135):
    for line, size in lines:
        draw.text((x, y), line, fill=text, font=font(size), stroke_width=2)
        y += size + 3


def wrap(draw, value, max_width, size):
    lines = []
    current = ""
    for word in value.split():
        candidate = f"{current} {word}".strip()
        if current and draw.textlength(candidate, font=font(size)) > max_width:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def copy(draw, value, y, size=27):
    for line in wrap(draw, value, 470, size):
        draw.text((60, y), line, fill=muted, font=font(size))
        y += size + 8


def footer(draw, value):
    draw.line((60, 540, 1140, 540), fill=(60, 60, 60), width=1)
    draw.text((60, 566), value, fill=accent, font=font(20))


def save(image, name):
    image.save(output / f"{name}.png", "PNG", optimize=True)


def landing():
    image = backdrop(featured)
    draw = ImageDraw.Draw(image)
    brand(draw)
    title(draw, [("AWESOME", 77), ("AGENTS", 77), ("BACKGROUNDS.", 58)])
    copy(draw, "A little atmosphere for the VS Code Agents window.", 405, 27)
    footer(draw, "ANIMATED ASCII WALLPAPERS / OPEN SOURCE")
    others = [entry for entry in backgrounds if entry is not featured]
    for index, entry in enumerate(others[:2]):
        x = 760 + index * 190
        thumbnail = ImageOps.fit(art(entry), (178, 100), method=Image.Resampling.LANCZOS)
        image.paste(thumbnail, (x, 427))
        draw.rectangle((x, 427, x + 177, 526), outline=(60, 60, 60), width=1)
    save(image, "landing")


def wallpaper(entry):
    image = backdrop(entry)
    draw = ImageDraw.Draw(image)
    brand(draw)
    name = entry["name"].upper()
    lines = name.split(" — ") if " — " in name else name.split(" ", 1)
    if len(lines) == 1:
        lines.append("")
    lines = [line.strip() for line in lines if line.strip()]
    sized = []
    for index, line in enumerate(lines):
        size = 82
        label = line if index != len(lines) - 1 or line[-1] in ".!?" else f"{line}."
        while draw.textlength(label, font=font(size)) > 485 and size > 45:
            size -= 1
        sized.append((label, size))
    title(draw, sized, y=177)
    copy(draw, entry["tagline"], 390, 27)
    footer(draw, f"VS CODE AGENTS WINDOW / BY @{entry['author'].upper()}")
    save(image, entry["id"])


output.mkdir(exist_ok=True)
landing()
for entry in backgrounds:
    wallpaper(entry)
print(f"Generated {len(backgrounds) + 1} social cards in assets/social/")
