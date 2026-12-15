"""Regenerate stills and thumbnails from catalog animations. Requires Pillow."""

import json
from pathlib import Path

from PIL import Image


root = Path(__file__).resolve().parent.parent
assets = root / "assets"
catalog = json.loads((root / "catalog.json").read_text())

for background in catalog["backgrounds"]:
    for variant in background["variants"]:
        with Image.open(assets / variant["file"]) as image:
            if getattr(image, "n_frames", 1) > 1:
                image.seek(image.n_frames // 4)
            frame = image.convert("RGB")
            frame.save(assets / variant["still"], "WEBP", lossless=True, method=6)
            frame.resize((960, 540), Image.Resampling.LANCZOS).save(
                assets / variant["preview"], "WEBP", quality=88, method=6
            )

cover = Image.new("RGB", (1200, 360), (31, 31, 31))
for index, background in enumerate(catalog["backgrounds"][:2]):
    with Image.open(assets / background["variants"][0]["preview"]) as image:
        cover.paste(image.resize((600, 338), Image.Resampling.LANCZOS), (index * 600, 11))
cover.save(assets / "cover.webp", "WEBP", quality=90, method=6)
