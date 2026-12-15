"""Clean the sticker PNGs supplied in the Townhouse x Fishbelly asset kit.

The PNGs were cut out of printed-style sticker sheets, which left two kinds of debris:

1. Die-cut stickers (the kit's "chic" and "playful" sets have a white border) carry a band
   of the sheet below them: the sheet's soft drop shadow and a strip of opaque paper. On a
   dark frame it reads as a white smear along the bottom edge.
   The sticker's own border is the same width all round, and along the top (where there is
   no shadow) it can be measured. Below the sticker, any paper-white or light shadow-grey
   pixel farther from the artwork than that width is sheet, not sticker, and is made
   transparent (with a soft edge). Removal is limited to those sheet colours on bottom-facing
   edges, within the depth of the band, so coloured or dark artwork and the sticker's real
   border are never touched.

2. Pieces of neighbouring stickers caught at the edge of the cut-out (bridal bouquet, baby
   bottle) or a stray shadow bar (croissant): separate pieces smaller than 10% of the main
   artwork are removed. Intentional separate parts (the second of the red hearts, champagne
   splashes) are much larger or too small to matter and stay.

Only transparency changes; no pixel colour is altered.

usage: python3 -I scripts/clean_sticker_shadows.py KIT_DIR OUT_DIR
  KIT_DIR holds sticker-manifest.json and stickers/*.png (public/brands/townhouse in the kit)
Needs numpy, Pillow and opencv-python.
"""
import json
import sys
from pathlib import Path
from statistics import median

import cv2
import numpy as np
from PIL import Image

BORDERED = {"chic", "playful"}


def masks(px: np.ndarray):
    rgb = px[:, :, :3].astype(int)
    lo, hi = rgb.min(2), rgb.max(2)
    neutral = hi - lo <= 12
    white = neutral & (lo >= 244)
    grey = neutral & (lo >= 140) & (lo < 244)
    return white, grey


def border_width(alpha: np.ndarray, white: np.ndarray) -> int | None:
    """Median width of the white border along the top of the sticker."""
    widths = []
    for x in range(alpha.shape[1]):
        ys = np.nonzero(alpha[:, x] > 128)[0]
        if not len(ys):
            continue
        y, n = ys[0], 0
        while y + n < alpha.shape[0] and alpha[y + n, x] > 128 and white[y + n, x]:
            n += 1
        if 0 < n < 30:
            widths.append(n)
    return round(median(widths)) if len(widths) > 10 else None


def shift_up(a: np.ndarray, d: int) -> np.ndarray:
    out = np.zeros_like(a)
    out[:-d] = a[d:]
    return out


def clean_band(px: np.ndarray) -> tuple[np.ndarray, str]:
    alpha = px[:, :, 3].copy()
    white, _ = masks(px)
    b = border_width(alpha, white)
    if not b:
        return alpha, "no border found"
    solid = alpha > 0
    rgb = px[:, :, :3].astype(int)
    # sheet colours: paper white and the light, neutral grey of its soft shadow
    sheet = (rgb.max(2) - rgb.min(2) <= 14) & (rgb.min(2) >= 200)
    art = solid & ~sheet
    dist = cv2.distanceTransform((~art).astype(np.uint8), cv2.DIST_L2, 5)
    keep = np.clip(b + 1.5 - dist, 0, 1)
    # where the band can be: the lowest part of every bottom-facing edge
    depth = 3 * b + 14
    zone = solid & sheet & ~(shift_up(solid.astype(np.uint8), depth) > 0)
    new = alpha.astype(np.float32)
    new[zone] = np.minimum(new[zone], keep[zone] * 255)
    new = new.astype(np.uint8)
    # grey shadow line left on the outside edge: peel it (the real border is pure white)
    rgbn = (rgb.max(2) - rgb.min(2) <= 14) & (rgb.min(2) >= 110) & (rgb.min(2) < 245)
    zone_wide = solid & ~(shift_up(solid.astype(np.uint8), depth) > 0)
    for _ in range(3):
        outside = cv2.dilate((new == 0).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        peel = rgbn & zone_wide & outside & (new > 0)
        if not peel.any():
            break
        new[peel] = 0
    # blobs of shadow hanging off the edge by a narrow neck
    shadowish = (rgb.max(2) - rgb.min(2) <= 16) & (rgb.min(2) >= 110)
    body = cv2.morphologyEx((new > 0).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(body, 8)
    if n > 2:
        main = st[1:, cv2.CC_STAT_AREA].max()
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] < 0.03 * main:
                blob = cv2.dilate((lab == i).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
                new[blob & zone_wide & shadowish] = 0
    # paper bumps on the outline: smooth them off, keeping the border next to the artwork
    opened = cv2.morphologyEx((new > 0).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))) > 0
    bump = (new > 0) & ~opened & zone_wide & sheet & (dist > 3)
    new[bump] = 0
    # never cut a narrow notch into the artwork (a white highlight on a glass foot is not paper)
    closed = cv2.morphologyEx(new, cv2.MORPH_CLOSE, np.ones((1, 9), np.uint8))
    restore = (closed > new) & (alpha > 0)
    new[restore] = np.minimum(closed, alpha)[restore]
    # thin slivers and grey specks still hanging off the outline, clear of the border
    body = cv2.morphologyEx((new > 0).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0
    sliver = (new > 0) & ~body & zone_wide & shadowish & (dist > b - 0.5)
    new[sliver] = 0
    # crumbs of the band left floating under the sticker go too
    new, _ = drop_fragments(new, 0.1, min_area=0, level=0)
    return new, f"border {b}px, {int(((alpha > 0) & (new == 0)).sum())} px cleared"


def drop_fragments(alpha: np.ndarray, share: float = 0.1, min_area: int = 15, level: int = 40) -> tuple[np.ndarray, int]:
    n, lab, st, _ = cv2.connectedComponentsWithStats((alpha > level).astype(np.uint8), 8)
    if n <= 2:
        return alpha, 0
    areas = st[1:, cv2.CC_STAT_AREA]
    main = areas.max()
    dropped = 0
    out = alpha.copy()
    for i, area in enumerate(areas, start=1):
        if area < share * main and area > min_area:
            # include the faint edge pixels around the fragment
            frag = cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            out[frag & (alpha <= level) | (lab == i)] = 0
            dropped += 1
    return out, dropped


if __name__ == "__main__":
    kit, dst = Path(sys.argv[1]), Path(sys.argv[2])
    dst.mkdir(parents=True, exist_ok=True)
    for m in json.loads((kit / "sticker-manifest.json").read_text()):
        src = kit / m["asset"]
        px = np.array(Image.open(src).convert("RGBA"))
        notes = []
        if m["category"] in BORDERED:
            px[:, :, 3], note = clean_band(px)
            notes.append(note)
        px[:, :, 3], frags = drop_fragments(px[:, :, 3])
        if frags:
            notes.append(f"{frags} stray piece(s) removed")
        Image.fromarray(px).save(dst / src.name, optimize=True)
        if notes:
            print(f"{m['id']}: {'; '.join(notes)}")
