// Original Fishbelly sticker library. Each sticker is vector parts in a 100-unit box,
// drawn straight onto canvas (Path2D) so it is crisp at any print resolution and can
// use the bundled fonts. A white die-cut border is drawn under every sticker.

export type StickerPart =
  | { d: string; fill?: string; stroke?: string; sw?: number; cut?: boolean }
  | {
      text: string;
      x: number;
      y: number;
      size: number;
      fill: string;
      stroke?: string;
      sw?: number;
      font: "serif" | "sans";
      rotate?: number;
    }
  | {
      image: string;
      /**
       * Box around the visible artwork, as fractions of the PNG canvas (x, y, w, h), and the
       * canvas aspect (width / height). The sticker's 100-unit box is fitted to this box; the
       * whole PNG is still drawn around it, unclipped. Without it the whole canvas is the box.
       */
      content?: [number, number, number, number];
      aspect?: number;
    };

export interface StickerDef {
  id: string;
  name: string;
  category: "cute" | "glam" | "doodle" | "words" | "fishbelly" | "brand" | "everyday" | "decorate" | "occasions";
  /** box size in units; width is always 100 */
  h: number;
  /** size on the card relative to the standard sticker width (default 1) */
  size?: number;
  parts: StickerPart[];
  custom?: boolean;
}

const INK = "#1b0f14";
const CHERRY = "#e8112d";
const COBALT = "#2340ff";
const BUTTER = "#ffe98a";
const PINK = "#ffb8d9";
const CREAM = "#fff8e7";
const LEAF = "#2f9e57";

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`;

function ellipse(cx: number, cy: number, rx: number, ry: number, rotDeg = 0, n = 36) {
  const r = (rotDeg * Math.PI) / 180;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    pts.push(`${(cx + x * Math.cos(r) - y * Math.sin(r)).toFixed(2)} ${(cy + x * Math.sin(r) + y * Math.cos(r)).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
}

function starPath(cx: number, cy: number, R: number, r: number, n = 5, rot = -90) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r : R;
    const a = ((rot + (180 / n) * i) * Math.PI) / 180;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
}

const sparkle = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy - s} C${cx + s * 0.1} ${cy - s * 0.25} ${cx + s * 0.25} ${cy - s * 0.1} ${cx + s} ${cy} C${cx + s * 0.25} ${cy + s * 0.1} ${cx + s * 0.1} ${cy + s * 0.25} ${cx} ${cy + s} C${cx - s * 0.1} ${cy + s * 0.25} ${cx - s * 0.25} ${cy + s * 0.1} ${cx - s} ${cy} C${cx - s * 0.25} ${cy - s * 0.1} ${cx - s * 0.1} ${cy - s * 0.25} ${cx} ${cy - s} Z`;

const HEART = "M50 90 C22 70 6 52 6 32 C6 16 18 6 31 6 C40 6 46 11 50 19 C54 11 60 6 69 6 C82 6 94 16 94 32 C94 52 78 70 50 90 Z";

function spiral() {
  const pts: string[] = [];
  for (let t = 0; t < Math.PI * 6; t += 0.15) {
    const r = 3 + t * 2.3;
    pts.push(`${(50 + r * Math.cos(t)).toFixed(1)} ${(50 + r * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
}

function discoBall(): StickerPart[] {
  const parts: StickerPart[] = [
    { d: "M50 4 L50 18", stroke: INK, sw: 3 },
    { d: circle(50, 56, 38), fill: "#c8cad8", stroke: INK, sw: 4 },
  ];
  for (const k of [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]) {
    const y = 56 + k * 38;
    const half = Math.sqrt(38 * 38 - (k * 38) ** 2);
    parts.push({ d: `M${50 - half} ${y} L${50 + half} ${y}`, stroke: "#8b8fa6", sw: 1.6 });
  }
  for (const rx of [12, 26]) parts.push({ d: ellipse(50, 56, rx, 38), stroke: "#8b8fa6", sw: 1.6, cut: false });
  parts.push({ d: "M30 34 h8 v7 h-8 Z M42 30 h8 v6 h-8 Z M28 46 h7 v7 h-7 Z", fill: "#ffffff" });
  parts.push({ d: "M62 70 h8 v7 h-8 Z M54 78 h7 v6 h-7 Z", fill: "#e3c4ff" });
  parts.push({ d: sparkle(80, 24, 10), fill: BUTTER, stroke: INK, sw: 2 });
  return parts;
}

function daisy(): StickerPart[] {
  const parts: StickerPart[] = [];
  for (let i = 0; i < 10; i++) parts.push({ d: ellipse(50 + 24 * Math.cos((i * Math.PI) / 5), 50 + 24 * Math.sin((i * Math.PI) / 5), 17, 9, i * 36), fill: CREAM, stroke: INK, sw: 3 });
  parts.push({ d: circle(50, 50, 15), fill: BUTTER, stroke: INK, sw: 3.5 });
  parts.push({ d: circle(45, 46, 3), fill: "#ffffff" });
  return parts;
}

function butterfly(): StickerPart[] {
  return [
    { d: ellipse(30, 34, 24, 17, -30), fill: COBALT, stroke: INK, sw: 3.5 },
    { d: ellipse(70, 34, 24, 17, 30), fill: COBALT, stroke: INK, sw: 3.5 },
    { d: ellipse(34, 66, 16, 12, 30), fill: PINK, stroke: INK, sw: 3.5 },
    { d: ellipse(66, 66, 16, 12, -30), fill: PINK, stroke: INK, sw: 3.5 },
    { d: circle(28, 32, 6) + circle(72, 32, 6), fill: BUTTER },
    { d: ellipse(50, 52, 5, 26), fill: INK },
    { d: "M48 28 C44 16 38 12 34 10 M52 28 C56 16 62 12 66 10", stroke: INK, sw: 3 },
  ];
}

function dice(): StickerPart[] {
  const pips = [
    [36, 36], [64, 36], [50, 50], [36, 64], [64, 64],
  ];
  return [
    { d: "M22 12 H78 Q88 12 88 22 V78 Q88 88 78 88 H22 Q12 88 12 78 V22 Q12 12 22 12 Z", fill: CREAM, stroke: INK, sw: 4 },
    { d: pips.map(([x, y]) => circle(x, y, 6)).join(" "), fill: CHERRY },
  ];
}

function word(text: string, fill: string, stroke = INK, font: "serif" | "sans" = "serif", h = 42, rotate = -6): StickerDef["parts"] {
  return [{ text, x: 50, y: h / 2, size: font === "serif" ? h * 0.66 : h * 0.56, fill, stroke, sw: 3, font, rotate }];
}

const BUILT_IN: StickerDef[] = [
  {
    id: "cherries",
    name: "Cherries",
    category: "cute",
    h: 100,
    parts: [
      { d: "M32 58 Q38 32 60 14 M66 62 Q62 38 60 14", stroke: LEAF, sw: 4 },
      { d: "M60 14 Q78 2 92 14 Q76 26 60 14 Z", fill: "#45c06e", stroke: INK, sw: 3 },
      { d: circle(31, 72, 18), fill: CHERRY, stroke: INK, sw: 3.5 },
      { d: circle(66, 76, 18), fill: CHERRY, stroke: INK, sw: 3.5 },
      { d: ellipse(25, 66, 5, 3, -40) + ellipse(60, 70, 5, 3, -40), fill: "#ffffff" },
    ],
  },
  { id: "star", name: "Star", category: "cute", h: 100, parts: [{ d: starPath(50, 54, 46, 20), fill: BUTTER, stroke: INK, sw: 4 }, { d: ellipse(38, 40, 4, 2.4, -30), fill: "#ffffff" }] },
  { id: "heart", name: "Heart", category: "cute", h: 100, parts: [{ d: HEART, fill: CHERRY, stroke: INK, sw: 4 }, { d: ellipse(28, 28, 7, 4, -40), fill: "#ffffff" }] },
  {
    id: "bow",
    name: "Bow",
    category: "cute",
    h: 100,
    parts: [
      { d: "M46 54 L28 92 L42 86 L50 58 Z M54 54 L72 92 L58 86 L50 58 Z", fill: PINK, stroke: INK, sw: 3.5 },
      { d: "M50 46 C32 18 4 22 8 46 C12 66 34 62 50 52 Z M50 46 C68 18 96 22 92 46 C88 66 66 62 50 52 Z", fill: PINK, stroke: INK, sw: 3.5 },
      { d: ellipse(50, 49, 9, 10), fill: CHERRY, stroke: INK, sw: 3.5 },
    ],
  },
  { id: "daisy", name: "Daisy", category: "cute", h: 100, parts: daisy() },
  { id: "butterfly", name: "Butterfly", category: "cute", h: 100, parts: butterfly() },
  {
    id: "lips",
    name: "Kiss",
    category: "glam",
    h: 70,
    parts: [
      { d: "M6 34 C20 14 36 8 50 20 C64 8 80 14 94 34 C70 38 30 38 6 34 Z", fill: CHERRY, stroke: INK, sw: 3 },
      { d: "M6 34 C30 40 70 40 94 34 C82 58 64 66 50 66 C36 66 18 58 6 34 Z", fill: CHERRY, stroke: INK, sw: 3 },
      { d: "M20 36 C40 40 60 40 80 36", stroke: "#8c0016", sw: 2.4 },
      { d: ellipse(40, 50, 8, 3, -8), fill: "#ff7d8f" },
    ],
  },
  { id: "disco", name: "Disco ball", category: "glam", h: 100, parts: discoBall() },
  { id: "sparkle", name: "Sparkle", category: "glam", h: 100, parts: [{ d: sparkle(50, 50, 46), fill: BUTTER, stroke: INK, sw: 3.5 }] },
  {
    id: "sparkles",
    name: "Sparkles",
    category: "glam",
    h: 100,
    parts: [
      { d: sparkle(38, 58, 32), fill: CREAM, stroke: INK, sw: 3 },
      { d: sparkle(76, 24, 18), fill: BUTTER, stroke: INK, sw: 3 },
      { d: sparkle(80, 76, 12), fill: PINK, stroke: INK, sw: 2.5 },
    ],
  },
  { id: "dice", name: "Dice", category: "glam", h: 100, parts: dice() },
  {
    id: "flame",
    name: "Flame",
    category: "glam",
    h: 100,
    parts: [
      { d: "M50 96 C24 94 14 72 22 54 C28 42 26 30 34 16 C38 32 44 36 48 30 C52 22 52 12 50 4 C70 18 86 42 82 66 C80 84 68 96 50 96 Z", fill: "#ff5a1f", stroke: INK, sw: 3.5 },
      { d: "M50 90 C36 88 32 76 36 66 C40 58 42 54 44 46 C48 56 54 56 56 50 C64 60 70 72 64 82 C60 88 56 90 50 90 Z", fill: BUTTER },
    ],
  },
  { id: "squiggle", name: "Squiggle", category: "doodle", h: 40, parts: [{ d: "M6 20 Q 17 4 28 20 T 50 20 T 72 20 T 94 20", stroke: COBALT, sw: 7 }] },
  { id: "spiral", name: "Swirl", category: "doodle", h: 100, parts: [{ d: spiral(), stroke: CHERRY, sw: 5 }] },
  { id: "heart-doodle", name: "Doodle heart", category: "doodle", h: 100, parts: [{ d: "M50 86 C24 66 10 50 12 32 C14 16 30 10 42 18 C48 22 50 28 50 30 C52 24 58 14 70 12 C86 10 94 26 88 42 C82 58 66 72 52 84", stroke: CHERRY, sw: 5 }] },
  { id: "arrow", name: "Arrow", category: "doodle", h: 60, parts: [{ d: "M8 46 C30 10 62 10 86 30 M70 16 L88 30 L68 40", stroke: INK, sw: 5 }] },
  {
    id: "smiley",
    name: "Smiley",
    category: "doodle",
    h: 100,
    parts: [
      { d: circle(50, 50, 44), fill: BUTTER, stroke: INK, sw: 4 },
      { d: ellipse(36, 40, 5, 8) + ellipse(64, 40, 5, 8), fill: INK },
      { d: "M28 58 C36 76 64 76 72 58", stroke: INK, sw: 5 },
      { d: circle(24, 60, 6) + circle(76, 60, 6), fill: "#ff8fb0" },
    ],
  },
  { id: "xoxo", name: "xoxo", category: "words", h: 42, parts: word("xoxo", CHERRY) },
  { id: "cute", name: "cute!", category: "words", h: 42, parts: word("cute!", PINK) },
  { id: "nailed-it", name: "nailed it", category: "words", h: 36, parts: word("nailed it", COBALT, INK, "serif", 36, -4) },
  { id: "mwah", name: "mwah", category: "words", h: 42, parts: word("mwah", CHERRY, INK, "serif", 42, 5) },
  { id: "obsessed", name: "OBSESSED", category: "words", h: 30, parts: word("OBSESSED", BUTTER, INK, "sans", 30, -3) },
  { id: "fresh-set", name: "FRESH SET", category: "words", h: 30, parts: word("FRESH SET", PINK, INK, "sans", 30, 4) },
  {
    id: "fish",
    name: "Fishbelly fish",
    category: "fishbelly",
    h: 76,
    parts: [
      { d: "M10 38 C22 12 58 8 74 34 L94 18 L88 38 L94 58 L74 42 C58 68 22 64 10 38 Z", fill: PINK, stroke: INK, sw: 3.5 },
      { d: "M40 26 C46 34 46 44 40 52 M52 24 C58 34 58 44 52 54", stroke: CHERRY, sw: 3 },
      { d: circle(24, 34, 5), fill: INK },
      { d: circle(23, 32.5, 1.6), fill: "#ffffff" },
      { d: starPath(64, 38, 6, 2.6), fill: BUTTER },
    ],
  },
  {
    id: "polish",
    name: "Polish",
    category: "fishbelly",
    h: 100,
    parts: [
      { d: "M38 6 H62 V40 H38 Z", fill: INK },
      { d: "M24 44 Q24 38 30 38 H70 Q76 38 76 44 V88 Q76 96 68 96 H32 Q24 96 24 88 Z", fill: CHERRY, stroke: INK, sw: 3.5 },
      { d: "M32 50 H40 V84 H32 Z", fill: "#ff7d8f" },
      { text: "FB", x: 56, y: 70, size: 20, fill: CREAM, font: "sans" },
    ],
  },
  {
    id: "club-badge",
    name: "Nail Club badge",
    category: "fishbelly",
    h: 100,
    parts: [
      { d: starPath(50, 50, 48, 40, 16), fill: COBALT, stroke: INK, sw: 3 },
      { text: "NAIL", x: 50, y: 40, size: 20, fill: CREAM, font: "sans" },
      { text: "CLUB", x: 50, y: 62, size: 20, fill: BUTTER, font: "sans" },
    ],
  },
  {
    id: "fb-star",
    name: "Fishbelly star",
    category: "fishbelly",
    h: 100,
    parts: [
      { d: starPath(50, 52, 46, 22), fill: CHERRY, stroke: INK, sw: 4 },
      { text: "fb", x: 50, y: 56, size: 22, fill: CREAM, font: "serif" },
    ],
  },
];

const CUSTOM_KEY = "fishbelly.booth.customStickers.v1";

export function loadCustomStickers(): StickerDef[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "[]") as { id: string; name: string; image: string; h: number }[];
    return raw.map((r) => ({ id: r.id, name: r.name, category: "fishbelly", h: r.h, parts: [{ image: r.image }], custom: true }));
  } catch {
    return [];
  }
}

export function saveCustomStickers(list: { id: string; name: string; image: string; h: number }[]) {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
}

export function allStickers(): StickerDef[] {
  return typeof localStorage === "undefined" ? BUILT_IN : [...BUILT_IN, ...loadCustomStickers()];
}

export const BUILT_IN_STICKERS = BUILT_IN;

export function stickerById(id: string): StickerDef | undefined {
  return allStickers().find((s) => s.id === id);
}

// ---- drawing ----

const pathCache = new Map<string, Path2D>();
const imgCache = new Map<string, HTMLImageElement>();
const fontFamily = (f: "serif" | "sans") =>
  f === "serif" ? `italic 800 X "Fraunces Variable", Georgia, serif` : `900 X "Archivo Variable", system-ui, sans-serif`;

function path(d: string) {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    pathCache.set(d, p);
  }
  return p;
}

/**
 * Draw a sticker into a box of `width` units centred at the origin.
 * `onAsset` is called if an image part finished loading later (redraw needed).
 */
export function drawSticker(ctx: CanvasRenderingContext2D, def: StickerDef, width: number, onAsset?: () => void) {
  const k = width / 100;
  const h = def.h;
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(-50, -h / 2);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // die-cut border
  for (const p of def.parts) {
    if ("d" in p && p.cut !== false) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = (p.sw ?? 0) + 9;
      ctx.stroke(path(p.d));
      if (p.fill) ctx.fill(path(p.d));
    } else if ("text" in p) {
      ctx.save();
      setFont(ctx, p);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = (p.sw ?? 0) + 9;
      ctx.translate(p.x, p.y);
      ctx.rotate(((p.rotate ?? 0) * Math.PI) / 180);
      ctx.strokeText(p.text, 0, 0);
      ctx.restore();
    }
  }
  for (const p of def.parts) {
    if ("d" in p) {
      if (p.fill) {
        ctx.fillStyle = p.fill;
        ctx.fill(path(p.d));
      }
      if (p.stroke) {
        ctx.strokeStyle = p.stroke;
        ctx.lineWidth = p.sw ?? 3;
        ctx.stroke(path(p.d));
      }
    } else if ("text" in p) {
      ctx.save();
      setFont(ctx, p);
      ctx.translate(p.x, p.y);
      ctx.rotate(((p.rotate ?? 0) * Math.PI) / 180);
      if (p.stroke) {
        ctx.strokeStyle = p.stroke;
        ctx.lineWidth = p.sw ?? 3;
        ctx.strokeText(p.text, 0, 0);
      }
      ctx.fillStyle = p.fill;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    } else {
      let img = imgCache.get(p.image);
      if (!img) {
        img = new Image();
        img.src = p.image;
        imgCache.set(p.image, img);
      }
      if (img.complete && img.naturalWidth) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        if (p.content && p.aspect) {
          // full-resolution PNG, drawn whole; its visible artwork lands on the 100 x h box
          const [cx, cy, cw] = p.content;
          const fullW = 100 / cw;
          const fullH = fullW / p.aspect;
          ctx.drawImage(img, -cx * fullW, -cy * fullH, fullW, fullH);
        } else ctx.drawImage(img, 0, 0, 100, h);
      }
      else img.addEventListener("load", () => onAsset?.(), { once: true });
    }
  }
  ctx.restore();
}

function setFont(ctx: CanvasRenderingContext2D, p: { text: string; size: number; font: "serif" | "sans" }) {
  ctx.font = fontFamily(p.font).replace("X", `${p.size}px`);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // shrink long words so they stay inside the 100-unit box
  const w = ctx.measureText(p.text).width;
  if (w > 88) ctx.font = fontFamily(p.font).replace("X", `${(p.size * 88) / w}px`);
}
