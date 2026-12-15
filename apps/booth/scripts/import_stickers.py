"""Import the approved Townhouse sticker PNGs into the booth.

The files are copied byte for byte (checked by SHA-256). Nothing about the artwork is
changed: no resizing, no alpha edits, no re-encoding. Only the file name changes, to the
sticker id, which also gives the library a fresh URL so no browser serves an old cached file.

For each sticker the script also measures, without touching the file:
  - `content`: the box around the visible artwork, as fractions of the canvas. Some PNGs
    carry wide transparent margins (and an invisible residue of alpha < 16 left by their
    background removal), so the editor sizes and selects a sticker by this box instead of
    by its canvas. The whole PNG is still drawn; nothing outside the box is clipped.
  - `coverage`: how much of that box is solid artwork. Sparse shapes (the chrome sparkle)
    are drawn a little larger so they don't look undersized next to solid ones.

usage: python3 -I scripts/import_stickers.py SOURCE_DIR
  SOURCE_DIR is the folder of supplied PNGs ("NEW STICKERS"). Run from apps/booth.
Writes public/brands/townhouse/sticker-library/*.png, sticker-manifest.json and
src/brands/townhouse/stickers.ts. Needs numpy and Pillow (reading only).
"""
import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# (id, display name, category, supplied file). The brief's list, in its order.
STICKERS = [
    # Everyday
    ("cherries", "Cherries", "everyday", "Glossy Cherry Pair with Leaf Sticker.png"),
    ("winking-cat", "Winking cat", "everyday", "winking-cat.png"),
    ("cat-in-sunglasses", "Cat in sunglasses", "everyday", "White Cat in Red Cat-Eye Sunglasses.png"),
    ("dachshund", "Dachshund", "everyday", "dachshund.png"),
    ("martini", "Martini", "everyday", "Martini Glass with Olive Garnish Sticker.png"),
    ("sunglasses", "Sunglasses", "everyday", "sunglasses.png"),
    ("nail-polish", "Nail polish", "everyday", "Glossy Red Nail Polish Sticker.png"),
    ("takeaway-coffee", "Takeaway coffee", "everyday", "takeaway-coffee.png"),
    ("espresso", "Espresso", "everyday", "espresso.png"),
    ("croissant", "Croissant", "everyday", "croissant.png"),
    ("digital-camera", "Digital camera", "everyday", "digital-camera.png"),
    ("dice", "Dice", "everyday", "dice.png"),
    ("eight-ball", "Eight ball", "everyday", "eight-ball.png"),
    ("lipstick-kiss", "Lipstick kiss", "everyday", "lipstick-kiss.png"),
    # supplied but not on the brief's list: a distinct design, kept
    ("strawberry", "Strawberry", "everyday", "Glossy Realistic Strawberry Sticker.png"),
    # Decorate
    ("townhouse-wordmark", "Townhouse wordmark", "decorate", "townhouse-wordmark.png"),
    ("chrome-sparkle", "Chrome sparkle", "decorate", "chrome-sparkle.png"),
    ("chrome-heart", "Chrome heart", "decorate", "Shiny Chrome Heart Sticker.png"),
    # two revisions supplied; pink-heart.png is the later one ("Glossy Pink Heart Sticker.png" is superseded)
    ("glossy-pink-heart", "Glossy pink heart", "decorate", "pink-heart.png"),
    ("crystal-heart", "Crystal heart", "decorate", "crystal-heart.png"),
    ("pearl-heart", "Pearl heart", "decorate", "pearl-heart.png"),
    ("graphic-flower", "Graphic flower", "decorate", "graphic-flower.png"),
    ("disco-ball", "Disco ball", "decorate", "disco-ball.png"),
    ("fresh-set", "Fresh Set", "decorate", "fresh-set.png"),
    ("ten-out-of-ten", "10/10", "decorate", "ten-out-of-ten.png"),
    ("red-hearts", "Red hearts", "decorate", "red-hearts.png"),
    ("satin-bow", "Satin bow", "decorate", "satin-bow.png"),
    ("four-leaf-clover", "Four-leaf clover", "decorate", "four-leaf-clover.png"),
    ("silver-star-balloon", "Silver star balloon", "decorate", "silver-star-balloon.png"),
    # supplied but not on the brief's list: different designs from the sparkle and the ivory bow, kept
    ("chrome-star", "Chrome star", "decorate", "chrome-star.png"),
    ("pink-satin-bow", "Pink satin bow", "decorate", "Glossy Pink Satin Bow Sticker.png"),
    # Occasions
    ("wedding-rings", "Wedding rings", "occasions", "wedding-rings.png"),
    ("engagement-ring", "Engagement ring", "occasions", "engagement-ring.png"),
    ("champagne-glasses", "Champagne glasses", "occasions", "champagne.png"),
    ("bridal-veil", "Bridal veil", "occasions", "bridal-veil.png"),
    ("wedding-cake", "Wedding cake", "occasions", "cherry-wedding-cake.png"),
    ("flight-polaroid", "Flight Polaroid", "occasions", "flight-polaroid.png"),
    ("aeroplane", "Aeroplane", "occasions", "aeroplane.png"),
    ("luggage-tag", "Luggage tag", "occasions", "luggage-tag.png"),
    ("silver-suitcase", "Silver suitcase", "occasions", "silver-suitcase.png"),
    ("palm-tree", "Palm tree", "occasions", "palm-tree.png"),
    ("beach-umbrella", "Beach umbrella", "occasions", "beach-umbrella.png"),
    ("coastal-stamp", "Coastal postage stamp", "occasions", "coastal-stamp.png"),
    ("sunset-polaroid", "Sunset Polaroid", "occasions", "sunset-polaroid.png"),
    ("new-home-keys", "New home keys", "occasions", "new-home-keys.png"),
    ("graduation-cap", "Graduation cap", "occasions", "graduation-cap.png"),
    ("diploma", "Diploma", "occasions", "diploma.png"),
    ("birthday-cake", "Birthday cake", "occasions", "birthday-cake.png"),
    ("baby-bottle", "Baby bottle", "occasions", "baby-bottle.png"),
]

# Supplied files deliberately not imported, with the reason.
SKIPPED = {"Glossy Pink Heart Sticker.png": "earlier revision of pink-heart.png (same design)"}

# On the brief's list, but no file was supplied.
MISSING = ["Tortoiseshell hair clip", "White lily", "Bridal bouquet"]

VISIBLE_ALPHA = 16  # below this a pixel is invisible residue, not artwork (6% opacity)


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def measure(p: Path):
    im = Image.open(p)
    assert im.format == "PNG" and im.mode == "RGBA", f"{p.name}: expected an RGBA PNG"
    a = np.asarray(im)[:, :, 3]
    h, w = a.shape
    ys, xs = np.nonzero(a >= VISIBLE_ALPHA)
    x0, x1 = max(0, xs.min() - 1), min(w, xs.max() + 2)
    y0, y1 = max(0, ys.min() - 1), min(h, ys.max() + 2)
    coverage = float((a[y0:y1, x0:x1] >= 128).mean())
    return w, h, (x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h), coverage


def main(src: Path):
    root = Path(__file__).resolve().parent.parent
    out_dir = root / "public/brands/townhouse/sticker-library"
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)
    supplied = sorted(p.name for p in src.glob("*.png"))
    used = {s[3] for s in STICKERS}
    unaccounted = [f for f in supplied if f not in used and f not in SKIPPED]
    assert not unaccounted, f"supplied files with no entry: {unaccounted}"
    ids = [s[0] for s in STICKERS]
    assert len(ids) == len(set(ids)), "duplicate ids"
    digests = {}
    manifest = []
    for sid, name, cat, file in STICKERS:
        source = src / file
        dest = out_dir / f"{sid}.png"
        shutil.copyfile(source, dest)
        assert sha(dest) == sha(source), f"{file}: copy differs from the supplied file"
        d = sha(source)
        assert d not in digests, f"{file} is byte-identical to {digests[d]}"
        digests[d] = file
        w, h, content, coverage = measure(source)
        manifest.append(
            {
                "id": sid,
                "name": name,
                "category": cat,
                "file": f"sticker-library/{sid}.png",
                "source": file,
                "sha256": d,
                "width": w,
                "height": h,
                "content": [round(v, 5) for v in content],
                "coverage": round(coverage, 3),
            }
        )
    (root / "public/brands/townhouse/sticker-manifest.json").write_text(
        json.dumps({"skipped": SKIPPED, "missing": MISSING, "stickers": manifest}, indent=2) + "\n"
    )
    lines = [
        "// Generated by scripts/import_stickers.py from the approved Townhouse sticker PNGs. Do not edit.",
        "// The PNGs in public/brands/townhouse/sticker-library are the supplied files, byte for byte.",
        "",
        'export type TownhouseStickerCategory = "everyday" | "decorate" | "occasions";',
        "",
        "export interface TownhouseStickerAsset {",
        "  id: string;",
        "  name: string;",
        "  category: TownhouseStickerCategory;",
        "  url: string;",
        "  /** canvas size of the supplied PNG, px */",
        "  width: number;",
        "  height: number;",
        "  /** box around the visible artwork, as fractions of the canvas: x, y, w, h */",
        "  content: [number, number, number, number];",
        "  /** share of that box that is solid artwork */",
        "  coverage: number;",
        "}",
        "",
        "export const TOWNHOUSE_STICKER_ASSETS: TownhouseStickerAsset[] = [",
    ]
    for m in manifest:
        c = ", ".join(str(v) for v in m["content"])
        lines.append(
            f'  {{ id: "{m["id"]}", name: {json.dumps(m["name"])}, category: "{m["category"]}", '
            f'url: "/brands/townhouse/{m["file"]}", width: {m["width"]}, height: {m["height"]}, '
            f'content: [{c}], coverage: {m["coverage"]} }},'
        )
    lines += ["];", "", f"/** On the approved list, but no artwork was supplied. */", f"export const TOWNHOUSE_STICKERS_MISSING = {json.dumps(MISSING)};", ""]
    (root / "src/brands/townhouse/stickers.ts").write_text("\n".join(lines))
    counts = {c: sum(1 for m in manifest if m["category"] == c) for c in ("everyday", "decorate", "occasions")}
    print(f"imported {len(manifest)} of {len(supplied)} supplied files; {counts}; skipped {list(SKIPPED)}; missing {MISSING}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
