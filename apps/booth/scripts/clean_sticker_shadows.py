"""Remove the paper-and-shadow band left under stickers cut from the supplied sheets.

Many supplied stickers have, below their own white die-cut border, a copy of their outline
shifted a few pixels down: the sheet's drop shadow (a thin grey line) plus a strip of
opaque sheet paper. Seen against a dark frame it reads as a white smear along the bottom.

If M is the sticker's alpha and the band is the sticker shape S moved down by d pixels,
then every pixel p of S has p + d inside M, while band pixels below S do not. So keeping
alpha = min(alpha(p), alpha(p + d)) removes the band and can never remove the sticker
itself. d is measured per sticker from the grey shadow line under its border; stickers
with no such line (borderless artwork) are copied unchanged.

The shadow is not an exact copy, so two passes tidy what is left: shadow-grey pixels on the
outside edge are peeled away, then anything farther from the artwork than the sticker's own
border width (measured along its top edge, where there is no shadow) is trimmed with a
soft, anti-aliased edge.

Needs numpy, Pillow and opencv-python.

usage: python3 -I scripts/clean_sticker_shadows.py IN_DIR OUT_DIR
"""
import sys
from pathlib import Path
from statistics import median

import cv2
import numpy as np
from PIL import Image

WHITE = 244


def neutral(p, lo, hi):
    r, g, b, a = (int(v) for v in p)
    return a > 0 and lo <= min(r, g, b) and max(r, g, b) <= hi and max(r, g, b) - min(r, g, b) <= 14


def band_depth(px: np.ndarray) -> int | None:
    """Median height of paper + shadow line under the border, over the columns that show one."""
    h, w, _ = px.shape
    runs = []
    for x in range(w):
        col = px[:, x]
        ys = np.nonzero(col[:, 3])[0]
        if not len(ys):
            continue
        y = bottom = ys[-1]
        paper = grey = 0
        while y >= 0 and paper <= 16 and neutral(col[y], WHITE, 255):
            paper += 1
            y -= 1
        while y >= 0 and grey <= 12 and neutral(col[y], 150, WHITE - 1):
            grey += 1
            y -= 1
        if paper <= 16 and 1 <= grey <= 12 and y >= 0 and neutral(col[y], WHITE, 255):
            runs.append(bottom - y)
    # only a sticker whose bottom edge mostly shows the band has one
    if len(runs) < 0.12 * w:
        return None
    return round(median(runs))


def shift_alpha(a: np.ndarray, dx: int, dy: int) -> np.ndarray:
    """alpha at (x + dx, y + dy), zero outside the image"""
    h, w = a.shape
    out = np.zeros_like(a)
    ys, yd = slice(max(dy, 0), h + min(dy, 0)), slice(max(-dy, 0), h + min(-dy, 0))
    xs, xd = slice(max(dx, 0), w + min(dx, 0)), slice(max(-dx, 0), w + min(-dx, 0))
    out[yd, xd] = a[ys, xs]
    return out


def clean(im: Image.Image) -> tuple[Image.Image, tuple[int, int] | None]:
    px = np.array(im.convert("RGBA"))
    d = band_depth(px)
    if not d:
        return Image.fromarray(px), None
    a = px[:, :, 3]
    rgb = px[:, :, :3].astype(int)
    # the shadow line: light, neutral grey pixels
    grey = (a > 0) & (rgb.min(2) >= 150) & (rgb.max(2) < WHITE) & (rgb.max(2) - rgb.min(2) <= 14)
    best = None
    for dy in range(max(1, d - 3), d + 4):
        for dx in range(-4, 5):
            kept = np.minimum(a, shift_alpha(a, dx, dy))
            removed = (a > 0) & (kept == 0)
            # leave as little shadow line as possible, removing as little as possible
            score = int((grey & ~removed).sum()) + 0.08 * int(removed.sum())
            if best is None or score < best[0]:
                best = (score, dx, dy, kept)
    _, dx, dy, kept = best
    # the shadow is not an exact copy: peel any shadow-line grey still on the outside edge
    # (the artwork itself sits inside the white border, so it is never on that edge)
    for _ in range(4):
        clear = kept == 0
        edge = np.zeros_like(clear)
        edge[1:] |= clear[:-1]
        edge[:-1] |= clear[1:]
        edge[:, 1:] |= clear[:, :-1]
        edge[:, :-1] |= clear[:, 1:]
        peel = grey & edge & (kept > 0)
        if not peel.any():
            break
        kept[peel] = 0
    # trim to the border width: the border is the same width all round the artwork
    strict_white = (rgb.min(2) >= 250) & (rgb.max(2) - rgb.min(2) <= 6)
    b = border_width(kept, strict_white)
    # artwork: anything that is not paper white or light grey, plus light grey well inside
    # the sticker (silver, white fur); light grey near the edge is shadow line
    light = (rgb.min(2) >= 150) & (rgb.max(2) - rgb.min(2) <= 14)
    inside = cv2.distanceTransform((kept > 0).astype(np.uint8), cv2.DIST_L2, 5)
    art = (kept > 0) & ~strict_white & (~light | (inside > (b or 0) + 1))
    if b and art.any():
        dist = cv2.distanceTransform((~art).astype(np.uint8), cv2.DIST_L2, 5)
        soft = np.clip(b + 1.5 - dist, 0, 1)
        kept = np.minimum(kept, (soft * 255).astype(np.uint8))
    px[:, :, 3] = kept
    return Image.fromarray(px), (dx, dy, b)


def border_width(a: np.ndarray, white: np.ndarray) -> int | None:
    """Median width of the white border along the top edge of the sticker."""
    widths = []
    for x in range(a.shape[1]):
        ys = np.nonzero(a[:, x] > 128)[0]
        if not len(ys):
            continue
        y = ys[0]
        n = 0
        while y + n < a.shape[0] and a[y + n, x] > 128 and white[y + n, x]:
            n += 1
        if 0 < n < 30:
            widths.append(n)
    return round(median(widths)) if len(widths) > 10 else None


if __name__ == "__main__":
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    dst.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.glob("*.png")):
        out, d = clean(Image.open(f))
        out.save(dst / f.name, optimize=True)
        print(f"{f.stem}:{d or '-'}", end="  ")
    print()
