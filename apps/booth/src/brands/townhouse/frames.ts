// Townhouse collectible frames, drawn as vectors from the frame overview supplied with the
// Townhouse × Fishbelly asset kit (docs/brands/townhouse/FRAME_OVERVIEW.jpg), adapted to
// the portrait 54 × 85.6 mm card.
//
// Each frame is composed in "units" on a 638 × 1011 grid (the card at 300 dpi) and scaled
// to millimetres at draw time, so it prints sharp at any resolution. A frame has:
//   window   the photo window (shape, position) — photos are cover-fitted into it
//   under    artwork behind the photo
//   over     artwork on top of the photo edge (torn paper, scribbles, type)
//   logo     the locked logo zone, drawn above the customer's stickers and text
//   meta     date / card ID positions, also locked
// The Townhouse wordmark is never drawn as text here: the logo zone shows the approved
// logo file, or a clearly labelled placeholder until it is supplied.

import type { CardLayout, PhotoSlot } from "../../config/card";
import { luminance, slotPath as windowPath, type BrandAssets, type CardMetaLike, type FrameColors, type FrameDef } from "../../studio/frames";

export const UW = 638;
export const UH = 1011;

export const TH = {
  ivory: "#F4EFE7",
  paper: "#F1ECE3",
  sand: "#E8DED2",
  ink: "#242321",
  burgundy: "#6E1F2A",
  pink: "#E9B8CB",
  olive: "#59653A",
  lavender: "#BCC2E4",
  lilac: "#CDB8E2",
  butter: "#F3E49C",
  film: "#171615",
} as const;

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "Arial, Helvetica, sans-serif";

type Ctx = CanvasRenderingContext2D;
type Win = { x: number; y: number; w: number; h: number; r?: number; shape?: PhotoSlot["shape"] };
type Variant = "dark" | "light";
type MetaItem = { text: string; x: number; y: number; align: CanvasTextAlign; size?: number; rotate?: number };

interface UnitFrame {
  id: string;
  number: string;
  name: string;
  defaults: FrameColors;
  colorable: boolean;
  /** whether the accent colour (secondary) is used by the artwork */
  accent?: boolean;
  window: Win;
  under: (ctx: Ctx, c: FrameColors) => void;
  over?: (ctx: Ctx, c: FrameColors) => void;
  logo: { x: number; y: number; w: number; h: number; rotate?: number; variant: Variant | ((c: FrameColors) => Variant) };
  meta: MetaItem[];
  metaColor: (c: FrameColors) => string;
  bleed: (c: FrameColors) => string;
}

// ---------- helpers ----------

const onLight = (bg: string): Variant => (luminance(bg) > 0.3 ? "dark" : "light");
const inkOn = (bg: string) => (onLight(bg) === "dark" ? TH.ink : TH.ivory);

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function fillAll(ctx: Ctx, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(-60, -60, UW + 120, UH + 120);
}

function setFont(ctx: Ctx, size: number, family: string, style = "") {
  ctx.font = `${style} ${size}px ${family}`.trim();
}

function tracked(ctx: Ctx, text: string, x: number, y: number, size: number, opts: { family?: string; style?: string; tracking?: number; align?: CanvasTextAlign; color: string }) {
  const c2 = ctx as Ctx & { letterSpacing?: string };
  ctx.save();
  setFont(ctx, size, opts.family ?? SANS, opts.style ?? "");
  const t = (opts.tracking ?? 0.28) * size;
  if ("letterSpacing" in c2) c2.letterSpacing = `${t}px`;
  ctx.fillStyle = opts.color;
  ctx.textBaseline = "alphabetic";
  // letter-spacing adds trailing space after the last glyph; compensate for alignment
  const align = opts.align ?? "left";
  ctx.textAlign = "left";
  const w = ctx.measureText(text).width - t;
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.fillText(text, left, y);
  ctx.restore();
}

/** deterministic pseudo-random numbers for patterns that must print identically every time */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function windowShadow(ctx: Ctx, w: Win, color = "rgba(0,0,0,0.16)", width = 2) {
  ctx.save();
  windowPath(ctx, { ...w, radius: w.r });
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

/** Faint paper grain so flat colours read as card stock rather than screen fills. */
function grain(ctx: Ctx, seed: number, alpha = 0.035) {
  const r = rng(seed);
  ctx.save();
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * 1.6})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(r() * UW, r() * UH, 1.2 + r() * 1.6, 1.2 + r() * 1.6);
  }
  ctx.restore();
}

// ---------- the twelve frames ----------

const W_STD: Win = { x: 64, y: 118, w: 510, h: 638, r: 4 };

// ---------- tortoiseshell ----------

let tortoiseCanvas: HTMLCanvasElement | null = null;

/**
 * Procedural tortoiseshell: domain-warped value noise, streaked along a diagonal, mapped
 * through honey → amber → chestnut → near-black. Seeded, so every card is identical; drawn
 * once and reused (it is soft by nature, so it scales up cleanly for print).
 */
export function tortoiseshellTexture(): HTMLCanvasElement {
  if (tortoiseCanvas) return tortoiseCanvas;
  const W = 300;
  const H = Math.round((W * (UH + 80)) / (UW + 80));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(W, H);

  const G = 64;
  const r = rng(29);
  const grid = Float32Array.from({ length: G * G }, () => r());
  const at = (x: number, y: number) => grid[(((y % G) + G) % G) * G + (((x % G) + G) % G)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(x - xi);
    const v = smooth(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
  const fbm = (x: number, y: number) => {
    let sum = 0;
    let amp = 0.5;
    for (let o = 0; o < 5; o++) {
      sum += amp * noise(x, y);
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 5.7;
      amp *= 0.5;
    }
    return sum / 0.97;
  };
  // colour ramp: [position, r, g, b]
  const ramp: [number, number, number, number][] = [
    [0.0, 226, 150, 62],
    [0.3, 196, 110, 36],
    [0.45, 140, 62, 20],
    [0.56, 84, 34, 12],
    [0.68, 42, 17, 7],
    [1.0, 20, 8, 4],
  ];
  const colour = (t: number) => {
    let i = 0;
    while (i < ramp.length - 2 && t > ramp[i + 1][0]) i++;
    const [p0, r0, g0, b0] = ramp[i];
    const [p1, r1, g1, b1] = ramp[i + 1];
    const k = Math.min(1, Math.max(0, (t - p0) / (p1 - p0)));
    return [r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k];
  };
  const cos = Math.cos(-0.6);
  const sin = Math.sin(-0.6);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // rotate, then stretch along one axis so patches flow diagonally
      const u = ((x * cos - y * sin) / W) * 4.4;
      const v = ((x * sin + y * cos) / W) * 6.6;
      const wx = fbm(u + 3.1, v + 1.7);
      const wy = fbm(u + 8.3, v + 2.8);
      let t = fbm(u + 1.3 * wx, v + 1.3 * wy);
      t = Math.min(1, Math.max(0, (t - 0.26) * 2.3));
      // fine mottling inside the patches
      t = Math.min(1, Math.max(0, t + (noise(u * 9, v * 4) - 0.5) * 0.12));
      const [cr, cg, cb] = colour(t);
      const o = (y * W + x) * 4;
      img.data[o] = cr;
      img.data[o + 1] = cg;
      img.data[o + 2] = cb;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tortoiseCanvas = c;
  return c;
}

const UNIT_FRAMES: UnitFrame[] = [
  {
    id: "the-signature",
    number: "01",
    name: "The Signature",
    defaults: { primary: TH.paper, secondary: TH.ink },
    colorable: true,
    accent: false,
    window: W_STD,
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 11);
    },
    over: (ctx) => windowShadow(ctx, W_STD),
    logo: { x: 169, y: 46, w: 300, h: 46, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "NAIL ARCHIVE", x: 64, y: 812, align: "left" },
      { text: "{date}", x: 574, y: 812, align: "right" },
      { text: "No. {id}", x: 319, y: 958, align: "center", size: 15 },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "after-hours",
    number: "02",
    name: "After Hours",
    defaults: { primary: TH.burgundy, secondary: TH.ivory },
    colorable: true,
    accent: false,
    window: { x: 74, y: 236, w: 490, h: 612, shape: "oval" },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 12, 0.05);
    },
    over: (ctx) => windowShadow(ctx, { x: 74, y: 236, w: 490, h: 612, shape: "oval" }, "rgba(0,0,0,0.25)", 3),
    logo: { x: 34, y: 44, w: 570, h: 150, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 74, y: 940, align: "left" },
      { text: "{id}", x: 564, y: 940, align: "right" },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "the-french",
    number: "03",
    name: "The French",
    defaults: { primary: TH.pink, secondary: TH.ink },
    colorable: true,
    accent: false,
    window: { x: 50, y: 116, w: 538, h: 672 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 13);
      tracked(ctx, "NAIL CLUB", 588, 76, 18, { color: inkOn(c.primary), tracking: 0.12, align: "right" });
    },
    over: (ctx, c) => {
      // torn paper across the bottom of the window, like a French tip
      const r = rng(7);
      const pts: [number, number][] = [];
      for (let x = -20; x <= UW + 20; x += 9) {
        const base = 742 - ((x - 50) / 538) * 50; // rises to the right
        pts.push([x, base + (r() - 0.5) * 16 + Math.sin(x / 23) * 5]);
      }
      // white torn fibre edge
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-20, UH);
      for (const [x, y] of pts) ctx.lineTo(x, y - 6 - r() * 5);
      ctx.lineTo(UW + 20, UH);
      ctx.closePath();
      ctx.fillStyle = "#FBF7F3";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-20, UH);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(UW + 20, UH);
      ctx.closePath();
      ctx.fillStyle = c.primary;
      ctx.fill();
      ctx.clip();
      grain(ctx, 31);
      ctx.restore();
    },
    logo: { x: 50, y: 50, w: 290, h: 40, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 50, y: 900, align: "left" },
      { text: "{id}", x: 588, y: 900, align: "right" },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "olive-wave",
    number: "04",
    name: "Olive Wave",
    defaults: { primary: TH.paper, secondary: TH.olive },
    colorable: true,
    window: { x: 84, y: 128, w: 490, h: 612, r: 34 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 14);
      ctx.fillStyle = c.secondary;
      // flowing shape: top-right lobe sweeping down the left edge
      ctx.beginPath();
      ctx.moveTo(250, -60);
      ctx.bezierCurveTo(330, 70, 460, 20, 520, 90);
      ctx.bezierCurveTo(580, 160, 640, 140, 700, 110);
      ctx.lineTo(700, -60);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-60, 120);
      ctx.bezierCurveTo(20, 150, 70, 210, 50, 330);
      ctx.bezierCurveTo(30, 450, -10, 520, 40, 640);
      ctx.bezierCurveTo(90, 760, 220, 800, 260, 900);
      ctx.bezierCurveTo(290, 970, 280, 1030, 300, 1080);
      ctx.lineTo(-60, 1080);
      ctx.closePath();
      ctx.fill();
    },
    over: (ctx) => windowShadow(ctx, { x: 84, y: 128, w: 490, h: 612, r: 34 }),
    logo: { x: 320, y: 872, w: 270, h: 60, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 590, y: 800, align: "right" },
      { text: "{id}", x: 590, y: 970, align: "right", size: 14 },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "tortoiseshell",
    number: "05",
    name: "Tortoiseshell",
    defaults: { primary: "#C98B3B", secondary: "#2E1A0E" },
    colorable: false,
    window: { x: 70, y: 84, w: 498, h: 622, r: 20 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(tortoiseshellTexture(), -40, -40, UW + 80, UH + 80);
      ctx.restore();
      // polished sheen: a soft diagonal highlight, as on a lacquered shell
      const sheen = ctx.createLinearGradient(0, 0, UW, UH);
      sheen.addColorStop(0, "rgba(255,236,200,0.16)");
      sheen.addColorStop(0.35, "rgba(255,236,200,0)");
      sheen.addColorStop(0.62, "rgba(255,236,200,0.07)");
      sheen.addColorStop(1, "rgba(0,0,0,0.12)");
      ctx.fillStyle = sheen;
      ctx.fillRect(-60, -60, UW + 120, UH + 120);
      // quiet band behind the logo and meta so they stay legible on the pattern
      const g = ctx.createLinearGradient(0, 760, 0, UH);
      g.addColorStop(0, "rgba(30,16,8,0)");
      g.addColorStop(0.5, "rgba(30,16,8,0.35)");
      g.addColorStop(1, "rgba(30,16,8,0.5)");
      ctx.fillStyle = g;
      ctx.fillRect(-60, 760, UW + 120, UH);
    },
    over: (ctx) => windowShadow(ctx, { x: 70, y: 84, w: 498, h: 622, r: 20 }, "rgba(0,0,0,0.35)", 3),
    logo: { x: 169, y: 888, w: 300, h: 46, variant: "light" },
    meta: [
      { text: "{date}", x: 70, y: 980, align: "left", size: 14 },
      { text: "{id}", x: 568, y: 980, align: "right", size: 14 },
    ],
    metaColor: () => TH.ivory,
    bleed: (c) => c.primary,
  },
  {
    id: "the-editorial",
    number: "06",
    name: "The Editorial",
    defaults: { primary: TH.lavender, secondary: TH.ink },
    colorable: true,
    window: { x: 64, y: 196, w: 510, h: 638 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 16);
    },
    over: (ctx, c) => {
      // oversized italic type breaking into the top of the photo
      ctx.save();
      ctx.font = `italic 262px ${SERIF}`;
      const w = ctx.measureText("NAILS").width;
      const k = (UW + 30) / w;
      ctx.translate(-14, 268);
      ctx.scale(k, 1);
      ctx.fillStyle = c.secondary;
      ctx.textBaseline = "alphabetic";
      ctx.fillText("NAILS", 0, 0);
      ctx.restore();
    },
    logo: { x: 169, y: 906, w: 300, h: 42, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 64, y: 870, align: "left", size: 15 },
      { text: "{id}", x: 574, y: 870, align: "right", size: 15 },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "on-film",
    number: "07",
    name: "On Film",
    defaults: { primary: TH.film, secondary: TH.ivory },
    colorable: false,
    window: { x: 84, y: 64, w: 466, h: 582, r: 22 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 17, 0.06);
      // the next frame on the roll, cut by the card edge
      ctx.fillStyle = "#26231F";
      rrect(ctx, 84, 700, 466, 582, 22);
      ctx.fill();
    },
    over: (ctx, c) => {
      ctx.fillStyle = c.secondary;
      for (let y = 40; y < UH; y += 74) {
        rrect(ctx, 24, y, 30, 40, 5);
        ctx.fill();
      }
      tracked(ctx, "16", 606, 52, 22, { color: c.secondary, tracking: 0.05, align: "right" });
      tracked(ctx, "15", 606, 640, 22, { color: c.secondary, tracking: 0.05, align: "right" });
      tracked(ctx, "16A ▸", 556, 682, 16, { color: "#D9A441", tracking: 0.1, align: "right" });
    },
    logo: { x: 410, y: 337, w: 360, h: 38, rotate: -90, variant: "light" },
    meta: [
      { text: "{date}", x: 84, y: 682, align: "left", size: 16 },
      { text: "{id}", x: 84, y: 990, align: "left", size: 14 },
    ],
    metaColor: () => "#D9A441",
    bleed: (c) => c.primary,
  },
  {
    id: "the-postcard",
    number: "08",
    name: "The Postcard",
    defaults: { primary: TH.butter, secondary: TH.ink },
    colorable: true,
    accent: false,
    window: W_STD,
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 18);
      const ink = inkOn(c.primary);
      ["THE", "FINISHING", "TOUCH"].forEach((t, i) => tracked(ctx, t, 64, 830 + i * 38, 27, { color: ink, tracking: 0.22 }));
      ctx.fillStyle = ink;
      ctx.fillRect(330, 906, 244, 2);
    },
    over: (ctx) => windowShadow(ctx, W_STD),
    logo: { x: 169, y: 46, w: 300, h: 46, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 574, y: 892, align: "right", size: 20 },
      { text: "{id}", x: 574, y: 966, align: "right", size: 14 },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "in-bloom",
    number: "09",
    name: "In Bloom",
    defaults: { primary: TH.lilac, secondary: TH.ink },
    colorable: true,
    accent: false,
    window: { x: 46, y: 70, w: 546, h: 682, shape: "quatrefoil" },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 19);
    },
    logo: { x: 169, y: 870, w: 300, h: 46, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 46, y: 970, align: "left", size: 14 },
      { text: "{id}", x: 592, y: 970, align: "right", size: 14 },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "colour-theory",
    number: "10",
    name: "Colour Theory",
    defaults: { primary: TH.paper, secondary: "#7A1F2B" },
    colorable: true,
    window: { x: 112, y: 128, w: 462, h: 578 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 20);
      // giant cropped italic letterforms as colour blocks
      ctx.save();
      ctx.fillStyle = c.secondary;
      ctx.font = `italic 640px ${SERIF}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillText("A", -150, 560);
      ctx.font = `italic 560px ${SERIF}`;
      ctx.fillText("n", 120, 1140);
      ctx.restore();
    },
    over: (ctx) => windowShadow(ctx, { x: 112, y: 128, w: 462, h: 578 }),
    logo: { x: 330, y: 880, w: 260, h: 38, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 574, y: 760, align: "right", size: 15 },
      { text: "{id}", x: 590, y: 975, align: "right", size: 14 },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "the-lookbook",
    number: "11",
    name: "The Lookbook",
    defaults: { primary: TH.paper, secondary: TH.ink },
    colorable: true,
    window: { x: 64, y: 134, w: 510, h: 638 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 21);
    },
    over: (ctx, c) => {
      // loose hand-drawn loops around the photo
      const r = rng(9);
      ctx.save();
      ctx.strokeStyle = c.secondary;
      ctx.lineCap = "round";
      for (let k = 0; k < 6; k++) {
        ctx.lineWidth = 1.6 + r() * 1.4;
        ctx.beginPath();
        const cx = 319 + (r() - 0.5) * 30;
        const cy = 453 + (r() - 0.5) * 30;
        const rx = 262 + (r() - 0.5) * 36;
        const ry = 330 + (r() - 0.5) * 36;
        const start = r() * Math.PI * 2;
        const span = Math.PI * (1.7 + r() * 0.5);
        for (let i = 0; i <= 80; i++) {
          const a = start + (span * i) / 80;
          const wob = 1 + Math.sin(a * 3 + k) * 0.04;
          const x = cx + Math.cos(a) * rx * wob * (1 + 0.08 * Math.cos(a * 2));
          const y = cy + Math.sin(a) * ry * wob;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    },
    logo: { x: 54, y: 52, w: 300, h: 44, variant: (c) => onLight(c.primary) },
    meta: [
      { text: "{date}", x: 64, y: 900, align: "left" },
      { text: "{id}", x: 574, y: 900, align: "right" },
    ],
    metaColor: (c) => inkOn(c.primary),
    bleed: (c) => c.primary,
  },
  {
    id: "collectors-edition",
    number: "12",
    name: "Collectors Edition",
    defaults: { primary: TH.olive, secondary: TH.ivory },
    colorable: true,
    window: { x: 72, y: 78, w: 494, h: 618 },
    under: (ctx, c) => {
      fillAll(ctx, c.primary);
      grain(ctx, 22, 0.05);
    },
    over: (ctx, c) => {
      ctx.strokeStyle = c.secondary;
      ctx.lineWidth = 3;
      ctx.strokeRect(56, 62, 526, 650);
      tracked(ctx, "COLLECTORS EDITION", 319, 790, 18, { color: c.secondary, tracking: 0.3, align: "center" });
    },
    logo: { x: 169, y: 852, w: 300, h: 46, variant: (c) => onLight(c.primary) },
    meta: [{ text: "No. {id} · {date}", x: 319, y: 966, align: "center", size: 15 }],
    metaColor: (c) => c.secondary,
    bleed: (c) => c.primary,
  },
];

// ---------- logo zone ----------

/** Draw the approved logo, contained in its zone without distortion, or a labelled placeholder. */
export function drawLogo(ctx: Ctx, zone: { x: number; y: number; w: number; h: number; rotate?: number }, variant: Variant, brand: BrandAssets) {
  const img = variant === "light" ? brand.logoLight ?? null : brand.logoDark ?? null;
  const color = variant === "light" ? TH.ivory : TH.ink;
  ctx.save();
  ctx.translate(zone.x + zone.w / 2, zone.y + zone.h / 2);
  if (zone.rotate) ctx.rotate((zone.rotate * Math.PI) / 180);
  const { w, h } = zone;
  if (img && img.naturalWidth) {
    const ir = img.naturalWidth / img.naturalHeight;
    const dw = ir > w / h ? w : h * ir;
    const dh = dw / ir;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else if (brand.textIsWordmark) {
    tracked(ctx, brand.placeholderText, 0, h * 0.3, h * 0.6, { color, align: "center", tracking: 0.1 });
  } else {
    // Placeholder: a dashed zone with the partner's name and an explicit label.
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    const name = brand.placeholderText.toUpperCase();
    const label = "LOGO PLACEHOLDER";
    const labelSize = Math.max(7, Math.min(13, h * 0.17));
    let size = h * 0.48;
    setFont(ctx, size, brand.sans);
    const nw = ctx.measureText(name).width * 1.3;
    if (nw > w * 0.88) size *= (w * 0.88) / nw;
    tracked(ctx, name, 0, -h / 2 + h * 0.12 + size * 0.95, size, { family: brand.sans, color, align: "center", tracking: 0.3 });
    tracked(ctx, label, 0, h / 2 - labelSize * 0.55, labelSize, { family: brand.sans, color, align: "center", tracking: 0.2 });
  }
  ctx.restore();
}

// ---------- adapter to the renderer's FrameDef (millimetres) ----------

function toMm(L: CardLayout) {
  return { kx: L.width / UW, ky: L.height / UH };
}

function inUnits(ctx: Ctx, L: CardLayout, fn: () => void) {
  const { kx, ky } = toMm(L);
  ctx.save();
  ctx.scale(kx, ky);
  fn();
  ctx.restore();
}

function fillMeta(text: string, meta: CardMetaLike) {
  return text.replace("{date}", meta.date).replace("{id}", meta.cardId);
}

function adapt(f: UnitFrame): FrameDef {
  const variant = (c: FrameColors) => (typeof f.logo.variant === "function" ? f.logo.variant(c) : f.logo.variant);
  return {
    id: f.id,
    name: f.name,
    number: f.number,
    defaults: f.defaults,
    colorable: f.colorable,
    accent: f.accent,
    ink: (c) => f.metaColor(c),
    bleed: f.bleed,
    under: (ctx, L, c) => inUnits(ctx, L, () => f.under(ctx, c)),
    over: f.over ? (ctx, L, c) => inUnits(ctx, L, () => f.over!(ctx, c)) : undefined,
    slots: (L) => {
      const { kx, ky } = toMm(L);
      const w = f.window;
      return [{ x: w.x * kx, y: w.y * ky, w: w.w * kx, h: w.h * ky, radius: (w.r ?? 0) * kx, shape: w.shape ?? "rect" }];
    },
    branding: (ctx, L, c, meta, brand) =>
      inUnits(ctx, L, () => {
        drawLogo(ctx, f.logo, variant(c), brand);
        if (!meta.date && !meta.cardId) return;
        for (const m of f.meta) {
          const text = fillMeta(m.text, meta);
          if (!text.trim()) continue;
          tracked(ctx, text.toUpperCase(), m.x, m.y, m.size ?? 17, { family: brand.sans, color: f.metaColor(c), align: m.align, tracking: 0.18 });
        }
      }),
  };
}

export const TOWNHOUSE_FRAMES: FrameDef[] = UNIT_FRAMES.map(adapt);

export const TOWNHOUSE_SWATCHES = [
  TH.paper,
  TH.sand,
  TH.pink,
  "#E8C9C8",
  TH.butter,
  TH.lavender,
  TH.lilac,
  "#A9B08A",
  TH.olive,
  TH.burgundy,
  "#3B2618",
  TH.ink,
  "#FFFFFF",
];

export { SANS as TH_SANS, SERIF as TH_SERIF };
