import { BOLD, CAP_HEIGHT, REGULAR, STARBURST, type GlyphSet } from "./artwork";
import type { Flavour } from "./catalogue";

// The can label as flat polygons, in millimetres. The browser preview paints these and the
// print file cuts them into the can, so what the customer sees is what gets printed.
//
// s = distance around the can from the centre of the front, positive to the viewer's right.
// z = height above the table.

/** Fixed by the MOTH prototype. */
export const CAN = {
  radius: 14,
  /** Label colours start and stop here; below and above is silver. */
  labelBottom: 3.5,
  labelTop: 44.6,
  inlayDepth: 1.16,
} as const;
export const CIRCUMFERENCE = 2 * Math.PI * CAN.radius;

export type LabelColour = "white" | "silver" | "accent";
export interface LabelShape {
  part: "trim" | "stripe" | "title" | "details" | "starburst" | "personal_text";
  colour: LabelColour;
  /** Flat [s, z, s, z, ...] rings, filled with the non-zero rule. */
  rings: number[][];
}

const rect = (s0: number, s1: number, z0: number, z1: number) => [s0, z0, s1, z0, s1, z1, s0, z1];

const LINE = { left: -12.1, firstBaseline: 38.59, pitch: 3.42, cap: 2.98, stretch: 0.895, tracking: -0.17 };
/** Clear black panel to the right of the starburst, away from the lever pocket at the back. */
export const TEXT_AREA = { centreS: 25.7, bottom: 8, top: 41, maxCap: 7 } as const;

/** Outlines for one line of text on a baseline at the origin, and its inked width. */
function setLine(text: string, font: GlyphSet, cap: number, stretch = 1, tracking = 0) {
  const em = cap / CAP_HEIGHT / 1000;
  const rings: number[][] = [];
  let pen = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const char of text) {
    const glyph = font[char];
    if (!glyph) throw new Error(`The label font has no "${char}".`);
    for (const outline of glyph[1]) {
      const ring = outline.map((n, i) => (i % 2 === 0 ? pen + n * em * stretch : n * em));
      for (let i = 0; i < ring.length; i += 2) {
        lo = Math.min(lo, ring[i]!);
        hi = Math.max(hi, ring[i]!);
      }
      rings.push(ring);
    }
    pen += glyph[0] * em * stretch + tracking;
  }
  return { rings, left: rings.length ? lo : 0, right: rings.length ? hi : 0 };
}

/** The customer's text, running up the side of the can, as large as the panel allows. */
export function personalTextRings(text: string): { rings: number[][]; capMm: number } {
  if (!text) return { rings: [], capMm: 0 };
  const unit = setLine(text, BOLD, 1);
  const run = TEXT_AREA.top - TEXT_AREA.bottom;
  const cap = Math.min(TEXT_AREA.maxCap, run / Math.max(unit.right - unit.left, 0.001));
  const line = setLine(text, BOLD, cap);
  const start = TEXT_AREA.bottom + (run - (line.right - line.left)) / 2 - line.left;
  return {
    capMm: cap,
    // A quarter turn anticlockwise: along the line becomes up the can.
    rings: line.rings.map((ring) => {
      const out: number[] = [];
      for (let i = 0; i < ring.length; i += 2) {
        out.push(TEXT_AREA.centreS + cap / 2 - ring[i + 1]!, start + ring[i]!);
      }
      return out;
    }),
  };
}

export function hasGlyph(char: string): boolean {
  return char in BOLD;
}

export function labelLayout(flavour: Flavour, text: string): LabelShape[] {
  const { labelBottom: b, labelTop: t } = CAN;
  const half = CIRCUMFERENCE / 2;
  const lines = (rows: string[], firstRow: number) =>
    rows.flatMap((row, i) => {
      const line = setLine(row, REGULAR, LINE.cap, LINE.stretch, LINE.tracking);
      const base = LINE.firstBaseline - (firstRow + i) * LINE.pitch;
      return line.rings.map((r) => r.map((n, k) => (k % 2 === 0 ? n + LINE.left - line.left : n + base)));
    });
  const title = ["MOTH:", ...flavour.titleLines];
  const shapes: LabelShape[] = [
    {
      part: "trim",
      colour: "white",
      rings: [
        rect(-half, half, b, 5),
        rect(-half, half, 42.8, t),
        rect(-27.18, -26.4, 5, 42.8),
        rect(-15.48, -13.34, 5, 42.8),
      ],
    },
    { part: "stripe", colour: "accent", rings: [rect(-26.4, -15.48, 5, 42.8)] },
    { part: "title", colour: "white", rings: lines(title, 0) },
    { part: "details", colour: "silver", rings: lines(flavour.detailLines, title.length) },
    { part: "starburst", colour: "white", rings: STARBURST },
  ];
  if (text) shapes.push({ part: "personal_text", colour: "white", rings: personalTextRings(text).rings });
  return shapes;
}
