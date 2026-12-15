// Frame library. Every frame is drawn procedurally in millimetres, so it prints sharp at
// any DPI and its colours can be customised. `under` draws behind the photo window,
// `over` on top of the photo (tape, sprockets, rings). Neither touches the photo area
// beyond a thin border, so the manicure is never hidden.

import type { CardLayout, PhotoSlot } from "../config/card";

export interface FrameColors {
  primary: string;
  secondary: string;
}

export interface FrameDef {
  id: string;
  name: string;
  defaults: FrameColors;
  /** whether the customer can recolour it */
  colorable: boolean;
  /** whether the accent colour is used (default true for colourable frames) */
  accent?: boolean;
  /** colour of the header/footer branding text */
  ink: (c: FrameColors) => string;
  /** draw a cream plate behind header/footer text for legibility on busy patterns */
  plate?: boolean;
  under: (ctx: CanvasRenderingContext2D, L: CardLayout, c: FrameColors) => void;
  over?: (ctx: CanvasRenderingContext2D, L: CardLayout, c: FrameColors) => void;
  /** photo windows (mm) when the frame has its own composition; default: the card layout's */
  slots?: (L: CardLayout) => PhotoSlot[];
  /**
   * Locked top layer: logo, date and card ID. Drawn above the customer's stickers and
   * text, so they can never cover or move it. Default: drawBranding (Fishbelly header).
   */
  branding?: (ctx: CanvasRenderingContext2D, L: CardLayout, c: FrameColors, meta: CardMetaLike, brand: BrandAssets) => void;
  /** colour that fills the print bleed around the trim */
  bleed?: (c: FrameColors) => string;
  /** short label in the studio, e.g. "01" */
  number?: string;
}

export interface CardMetaLike {
  date: string;
  cardId: string;
  salon?: string;
}

/** Brand assets a frame needs at draw time (images are pre-loaded by the renderer). */
export interface BrandAssets {
  logoDark: HTMLImageElement | null;
  logoLight: HTMLImageElement | null;
  placeholderText: string;
  /** the text is the brand's own wordmark, not a stand-in */
  textIsWordmark: boolean;
  serif: string;
  sans: string;
}

/** The card layout as a given frame uses it (its own photo windows, if it has them). */
export function layoutForFrame(L: CardLayout, f: FrameDef): CardLayout {
  return f.slots ? { ...L, slots: f.slots(L) } : L;
}

export const INK = "#1b0f14";
export const CREAM = "#fff8e7";

export const SWATCHES = [
  "#ffb8d9", // bubblegum
  "#e8112d", // cherry
  "#2340ff", // cobalt
  "#ffe98a", // butter
  "#fff8e7", // cream
  "#1b0f14", // ink
  "#32e0a0", // mint
  "#ff6a1f", // tangerine
  "#b78cff", // lilac
  "#7a0f2a", // merlot
  "#c8e66b", // pistachio
  "#ffffff",
];

export function luminance(hex: string) {
  const m = hex.replace("#", "");
  const n = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const contrastInk = (bg: string) => (luminance(bg) > 0.35 ? INK : CREAM);

// ---------- helpers ----------

/** Path of a photo window: rounded rect, oval or quatrefoil. */
export function slotPath(ctx: CanvasRenderingContext2D, s: { x: number; y: number; w: number; h: number; radius?: number; shape?: PhotoSlot["shape"] }) {
  const { x, y, w, h } = s;
  if (s.shape === "oval") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
  } else if (s.shape === "quatrefoil") {
    // four overlapping lobes, like the lilac frame in the overview
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w * 0.27;
    const ry = h * 0.27;
    ctx.beginPath();
    const lobes: [number, number][] = [
      [cx - w / 2 + rx, cy - h / 2 + ry],
      [cx + w / 2 - rx, cy - h / 2 + ry],
      [cx + w / 2 - rx, cy + h / 2 - ry],
      [cx - w / 2 + rx, cy + h / 2 - ry],
    ];
    for (const [lx, ly] of lobes) {
      ctx.moveTo(lx + rx, ly);
      ctx.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.rect(cx - w / 2 + rx * 0.55, cy - h / 2 + ry * 0.55, w - rx * 1.1, h - ry * 1.1);
  } else {
    rr(ctx, x, y, w, h, s.radius ?? 0);
  }
}



export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function full(ctx: CanvasRenderingContext2D, L: CardLayout, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(-L.bleed, -L.bleed, L.width + L.bleed * 2, L.height + L.bleed * 2);
}

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function slotBorder(ctx: CanvasRenderingContext2D, s: PhotoSlot, color: string, width: number, pad = 0) {
  ctx.save();
  rr(ctx, s.x - pad, s.y - pad, s.w + pad * 2, s.h + pad * 2, s.radius + pad);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

function mat(ctx: CanvasRenderingContext2D, s: PhotoSlot, color: string, pad: number) {
  rr(ctx, s.x - pad, s.y - pad, s.w + pad * 2, s.h + pad * 2, s.radius + pad * 0.6);
  ctx.fillStyle = color;
  ctx.fill();
}

function starShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, rot = 0, n = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? R * inner : R;
    const a = rot - Math.PI / 2 + (Math.PI / n) * i;
    ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

function heartShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(s / 100, s / 100);
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.bezierCurveTo(-28, 20, -44, 2, -44, -18);
  ctx.bezierCurveTo(-44, -34, -32, -44, -19, -44);
  ctx.bezierCurveTo(-10, -44, -4, -39, 0, -31);
  ctx.bezierCurveTo(4, -39, 10, -44, 19, -44);
  ctx.bezierCurveTo(32, -44, 44, -34, 44, -18);
  ctx.bezierCurveTo(44, 2, 28, 20, 0, 40);
  ctx.closePath();
  ctx.restore();
}

const slot0 = (L: CardLayout) => L.slots[0];

// ---------- frames ----------

export const FRAMES: FrameDef[] = [
  {
    id: "retro-booth",
    name: "Retro Booth",
    defaults: { primary: "#e8112d", secondary: "#ffe98a" },
    colorable: true,
    ink: () => INK,
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      // marquee bulbs
      const step = 3.2;
      ctx.fillStyle = c.secondary;
      for (let x = step / 2; x < L.width; x += step) {
        for (const y of [1.1, L.height - 1.1]) {
          ctx.beginPath();
          ctx.arc(x, y, 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (let y = step / 2 + 1.5; y < L.height - 1.5; y += step) {
        for (const x of [1.1, L.width - 1.1]) {
          ctx.beginPath();
          ctx.arc(x, y, 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rr(ctx, 2.3, 2.3, L.width - 4.6, L.height - 4.6, 2.4);
      ctx.fillStyle = CREAM;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.45;
      ctx.stroke();
      mat(ctx, slot0(L), INK, 0.9);
    },
  },
  {
    id: "gingham",
    name: "Gingham",
    defaults: { primary: "#e8112d", secondary: "#fff8e7" },
    colorable: true,
    ink: () => INK,
    plate: true,
    under(ctx, L, c) {
      full(ctx, L, c.secondary);
      const w = 2.6;
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = c.primary;
      for (let x = -L.bleed; x < L.width + L.bleed; x += w * 2) ctx.fillRect(x, -L.bleed, w, L.height + L.bleed * 2);
      for (let y = -L.bleed; y < L.height + L.bleed; y += w * 2) ctx.fillRect(-L.bleed, y, L.width + L.bleed * 2, w);
      ctx.restore();
      mat(ctx, slot0(L), "#ffffff", 1.1);
    },
  },
  {
    id: "checkerboard",
    name: "Checkerboard",
    defaults: { primary: "#1b0f14", secondary: "#ffb8d9" },
    colorable: true,
    ink: () => INK,
    plate: true,
    under(ctx, L, c) {
      full(ctx, L, c.secondary);
      const s = 4.5;
      ctx.fillStyle = c.primary;
      for (let y = -L.bleed, r = 0; y < L.height + L.bleed; y += s, r++)
        for (let x = -L.bleed + (r % 2) * s; x < L.width + L.bleed; x += s * 2) ctx.fillRect(x, y, s, s);
      mat(ctx, slot0(L), CREAM, 1.1);
    },
  },
  {
    id: "chrome",
    name: "Chrome",
    defaults: { primary: "#1b0f14", secondary: "#ffb8d9" },
    colorable: true,
    ink: (c) => contrastInk(c.primary),
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      const s = slot0(L);
      const g = ctx.createLinearGradient(s.x, s.y - 2, s.x + s.w, s.y + s.h + 2);
      ["#f7f7fb", "#8e93a6", "#ffffff", "#5f6375", "#e9ebf3", "#9aa0b5"].forEach((col, i, a) => g.addColorStop(i / (a.length - 1), col));
      rr(ctx, s.x - 1.6, s.y - 1.6, s.w + 3.2, s.h + 3.2, s.radius + 1.6);
      ctx.fillStyle = g;
      ctx.fill();
      // chrome stars
      const rnd = seeded(7);
      for (let i = 0; i < 7; i++) {
        const x = 3 + rnd() * (L.width - 6);
        const y = s.y + s.h + 4 + rnd() * (L.height - s.y - s.h - 12);
        const R = 1.2 + rnd() * 1.8;
        const sg = ctx.createLinearGradient(x - R, y - R, x + R, y + R);
        sg.addColorStop(0, "#ffffff");
        sg.addColorStop(0.5, c.secondary);
        sg.addColorStop(1, "#7d8196");
        starShape(ctx, x, y, R, rnd(), 4, 0.35);
        ctx.fillStyle = sg;
        ctx.fill();
      }
    },
  },
  {
    id: "leopard",
    name: "Leopard",
    defaults: { primary: "#3a2316", secondary: "#e8b56a" },
    colorable: true,
    ink: () => INK,
    plate: true,
    under(ctx, L, c) {
      full(ctx, L, c.secondary);
      const rnd = seeded(42);
      for (let i = 0; i < 70; i++) {
        const x = -L.bleed + rnd() * (L.width + L.bleed * 2);
        const y = -L.bleed + rnd() * (L.height + L.bleed * 2);
        const r = 1.1 + rnd() * 1.3;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rnd() * Math.PI * 2);
        ctx.fillStyle = "rgba(160,90,40,0.55)";
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = c.primary;
        ctx.lineWidth = r * 0.42;
        ctx.lineCap = "round";
        const gaps = 2 + Math.floor(rnd() * 2);
        for (let k = 0; k < gaps; k++) {
          const a0 = (k / gaps) * Math.PI * 2 + rnd() * 0.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.15, r * 0.9, 0, a0, a0 + (Math.PI * 2) / gaps - 0.7);
          ctx.stroke();
        }
        ctx.restore();
      }
      mat(ctx, slot0(L), INK, 0.8);
    },
  },
  {
    id: "polka",
    name: "Polka Dots",
    defaults: { primary: "#2340ff", secondary: "#fff8e7" },
    colorable: true,
    ink: () => INK,
    plate: true,
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      ctx.fillStyle = c.secondary;
      const s = 4.6;
      for (let y = -L.bleed, r = 0; y < L.height + L.bleed + s; y += s * 0.866, r++)
        for (let x = -L.bleed + (r % 2) * (s / 2); x < L.width + L.bleed + s; x += s) {
          ctx.beginPath();
          ctx.arc(x, y, 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
      mat(ctx, slot0(L), c.secondary, 1.1);
    },
  },
  {
    id: "hearts",
    name: "Love Notes",
    defaults: { primary: "#e8112d", secondary: "#ffdcea" },
    colorable: true,
    ink: () => INK,
    under(ctx, L, c) {
      full(ctx, L, c.secondary);
      const rnd = seeded(11);
      const s = slot0(L);
      ctx.lineJoin = "round";
      for (let i = 0; i < 46; i++) {
        const x = -1 + rnd() * (L.width + 2);
        const y = -1 + rnd() * (L.height + 2);
        if (x > s.x - 2 && x < s.x + s.w + 2 && y > s.y - 2 && y < s.y + s.h + 2) continue;
        heartShape(ctx, x, y, 2.5 + rnd() * 3.5, rnd() - 0.5);
        if (i % 3 === 0) {
          ctx.fillStyle = c.primary;
          ctx.fill();
        } else {
          ctx.strokeStyle = c.primary;
          ctx.lineWidth = 0.4;
          ctx.stroke();
        }
      }
      slotBorder(ctx, s, c.primary, 0.6, 0.8);
    },
  },
  {
    id: "wavy",
    name: "Wavy",
    defaults: { primary: "#2340ff", secondary: "#ffe98a" },
    colorable: true,
    ink: () => INK,
    plate: true,
    under(ctx, L, c) {
      full(ctx, L, c.secondary);
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      for (let y = -L.bleed; y < L.height + L.bleed + 6; y += 5.2) {
        ctx.beginPath();
        for (let x = -L.bleed; x <= L.width + L.bleed; x += 0.5) {
          const yy = y + Math.sin(x / 2.4) * 1.1;
          if (x === -L.bleed) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // scalloped mat
      const s = slot0(L);
      const pad = 1.6;
      ctx.fillStyle = CREAM;
      rr(ctx, s.x - pad, s.y - pad, s.w + pad * 2, s.h + pad * 2, s.radius + 1);
      ctx.fill();
      const r = 1.1;
      for (let x = s.x - pad + r; x < s.x + s.w + pad; x += r * 2) {
        for (const y of [s.y - pad, s.y + s.h + pad]) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (let y = s.y - pad + r; y < s.y + s.h + pad; y += r * 2) {
        for (const x of [s.x - pad, s.x + s.w + pad]) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  },
  {
    id: "minimal",
    name: "Editorial",
    defaults: { primary: "#1b0f14", secondary: "#fff8e7" },
    colorable: true,
    ink: (c) => contrastInk(c.secondary),
    under(ctx, L, c) {
      full(ctx, L, c.secondary);
      ctx.strokeStyle = c.primary;
      ctx.lineWidth = 0.25;
      ctx.strokeRect(L.safe * 0.7, L.safe * 0.7, L.width - L.safe * 1.4, L.height - L.safe * 1.4);
      slotBorder(ctx, slot0(L), c.primary, 0.25, 0.7);
    },
  },
  {
    id: "colour-block",
    name: "Colour Block",
    defaults: { primary: "#2340ff", secondary: "#ffb8d9" },
    colorable: true,
    ink: (c) => contrastInk(c.primary),
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      const s = slot0(L);
      ctx.fillStyle = c.secondary;
      ctx.fillRect(-L.bleed, s.y + s.h * 0.55, L.width + L.bleed * 2, L.height);
      ctx.fillStyle = "#ffe98a";
      ctx.fillRect(-L.bleed, s.y + s.h + 3.5, L.width * 0.42 + L.bleed, L.height);
      mat(ctx, s, CREAM, 1.2);
    },
  },
  {
    id: "scrapbook",
    name: "Scrapbook",
    defaults: { primary: "#d8ae84", secondary: "#ffb8d9" },
    colorable: true,
    ink: () => INK,
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      const rnd = seeded(5);
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(60,30,10,0.12)";
        ctx.fillRect(-L.bleed + rnd() * (L.width + L.bleed * 2), -L.bleed + rnd() * (L.height + L.bleed * 2), 0.25, 0.25);
      }
      // torn paper strip
      const s = slot0(L);
      ctx.fillStyle = c.secondary;
      ctx.beginPath();
      ctx.moveTo(-L.bleed, s.y + s.h + 5);
      for (let x = -L.bleed; x <= L.width + L.bleed; x += 1.2) ctx.lineTo(x, s.y + s.h + 5 + (rnd() - 0.5) * 1.2);
      for (let x = L.width + L.bleed; x >= -L.bleed; x -= 1.2) ctx.lineTo(x, s.y + s.h + 14 + (rnd() - 0.5) * 1.2);
      ctx.closePath();
      ctx.fill();
      // stitches
      ctx.setLineDash([1, 0.8]);
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 0.3;
      ctx.strokeRect(1.6, 1.6, L.width - 3.2, L.height - 3.2);
      ctx.setLineDash([]);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.25)";
      ctx.shadowBlur = 1.2;
      ctx.shadowOffsetY = 0.4;
      mat(ctx, s, "#ffffff", 1.4);
      ctx.restore();
    },
    over(ctx, L) {
      const s = slot0(L);
      const tape = (x: number, y: number, rot: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(255,233,138,0.82)";
        ctx.fillRect(-5, -1.6, 10, 3.2);
        ctx.restore();
      };
      tape(s.x + 2, s.y + 0.5, -0.7);
      tape(s.x + s.w - 2, s.y + 0.5, 0.7);
    },
  },
  {
    id: "postcard",
    name: "Postcard",
    defaults: { primary: "#e8112d", secondary: "#2340ff" },
    colorable: true,
    ink: () => INK,
    under(ctx, L, c) {
      full(ctx, L, CREAM);
      // airmail border
      ctx.save();
      ctx.beginPath();
      ctx.rect(-L.bleed, -L.bleed, L.width + L.bleed * 2, L.height + L.bleed * 2);
      ctx.rect(2.4, 2.4, L.width - 4.8, L.height - 4.8);
      ctx.clip("evenodd");
      for (let i = -40, k = 0; i < L.width + L.height + 40; i += 2.4, k++) {
        ctx.fillStyle = k % 3 === 0 ? c.primary : k % 3 === 1 ? CREAM : c.secondary;
        ctx.beginPath();
        ctx.moveTo(i, -L.bleed - 1);
        ctx.lineTo(i + 2.4, -L.bleed - 1);
        ctx.lineTo(i + 2.4 - L.height - 4, L.height + L.bleed + 1);
        ctx.lineTo(i - L.height - 4, L.height + L.bleed + 1);
        ctx.fill();
      }
      ctx.restore();
      const s = slot0(L);
      // postmark
      ctx.strokeStyle = "rgba(27,15,20,0.5)";
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.arc(L.width - 11, s.y + s.h + 8, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        for (let x = L.width - 22; x < L.width - 4; x += 0.5) {
          const y = s.y + s.h + 6 + k * 1.3 + Math.sin(x * 1.4) * 0.35;
          if (x === L.width - 22) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      mat(ctx, s, "#ffffff", 0.9);
      slotBorder(ctx, s, INK, 0.2, 0.9);
    },
  },
  {
    id: "film",
    name: "Film Strip",
    defaults: { primary: "#1b0f14", secondary: "#ffe98a" },
    colorable: true,
    ink: (c) => contrastInk(c.primary),
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      ctx.fillStyle = CREAM;
      for (let y = 1.2; y < L.height - 2; y += 3.4) {
        rr(ctx, 0.9, y, 1.5, 2.1, 0.35);
        ctx.fill();
        rr(ctx, L.width - 2.4, y, 1.5, 2.1, 0.35);
        ctx.fill();
      }
      ctx.save();
      ctx.fillStyle = c.secondary;
      ctx.font = `700 1.4px "Archivo Variable", sans-serif`;
      ctx.translate(3.4, L.height / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center";
      ctx.fillText("FISHBELLY 400  ▸ 12  ▸ 12A  ▸ 13", 0, 0);
      ctx.restore();
    },
  },
  {
    id: "stars",
    name: "Starry",
    defaults: { primary: "#2340ff", secondary: "#ffe98a" },
    colorable: true,
    ink: (c) => contrastInk(c.primary),
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      const rnd = seeded(99);
      ctx.fillStyle = c.secondary;
      for (let i = 0; i < 60; i++) {
        starShape(ctx, -1 + rnd() * (L.width + 2), -1 + rnd() * (L.height + 2), 0.6 + rnd() * 2.2, rnd() * 2);
        ctx.fill();
      }
      mat(ctx, slot0(L), c.secondary, 1);
    },
  },
  {
    id: "fishbelly",
    name: "Fishbelly Signature",
    defaults: { primary: "#ffb8d9", secondary: "#e8112d" },
    colorable: true,
    ink: () => INK,
    plate: true,
    under(ctx, L, c) {
      full(ctx, L, c.primary);
      // fish-scale pattern
      ctx.strokeStyle = c.secondary;
      ctx.lineWidth = 0.35;
      const r = 2.6;
      for (let y = -L.bleed, row = 0; y < L.height + L.bleed + r; y += r * 0.9, row++)
        for (let x = -L.bleed + (row % 2) * r; x < L.width + L.bleed + r; x += r * 2) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI);
          ctx.stroke();
        }
      const s = slot0(L);
      mat(ctx, s, CREAM, 1.3);
      slotBorder(ctx, s, c.secondary, 0.5, 1.3);
    },
  },
];

export const FRAME_BY_ID: Record<string, FrameDef> = Object.fromEntries(FRAMES.map((f) => [f.id, f]));
export const DEFAULT_FRAME = "retro-booth";

export function frameFor(id: string): FrameDef {
  return FRAME_BY_ID[id] ?? FRAME_BY_ID[DEFAULT_FRAME];
}

/** Brand header, date and card ID. Kept consistent across every frame. */
export function drawBranding(
  ctx: CanvasRenderingContext2D,
  L: CardLayout,
  f: FrameDef,
  c: FrameColors,
  meta: { date: string; cardId: string; salon?: string },
) {
  const ink = f.ink(c);
  const h = L.header;
  ctx.save();
  ctx.textBaseline = "middle";
  const c2 = ctx as CanvasRenderingContext2D & { fontStretch?: string };
  const setFont = (weight: number, size: number) => {
    ctx.font = `${weight} ${size}px "Archivo Variable", system-ui, sans-serif`;
    if ("fontStretch" in c2) c2.fontStretch = "expanded";
  };
  // header
  let size = h.h * 0.5;
  setFont(900, size);
  const text = "FISHBELLY ★ NAIL CLUB";
  const w = ctx.measureText(text).width;
  if (w > h.w * 0.94) {
    size *= (h.w * 0.94) / w;
    setFont(900, size);
  }
  const tw = ctx.measureText(text).width;
  const cy = h.y + h.h / 2;
  if (f.plate) {
    rr(ctx, L.width / 2 - tw / 2 - 1.6, cy - size * 0.75, tw + 3.2, size * 1.5, size * 0.75);
    ctx.fillStyle = CREAM;
    ctx.fill();
  }
  ctx.fillStyle = f.plate ? INK : ink;
  ctx.textAlign = "center";
  ctx.fillText(text, L.width / 2, cy + size * 0.05);

  // footer
  const fs = Math.max(1.5, L.footer.h * 0.75);
  setFont(700, fs);
  const fy = L.footer.y + L.footer.h / 2;
  const left = meta.date;
  const right = meta.cardId;
  if (f.plate) {
    ctx.fillStyle = CREAM;
    const lw = ctx.measureText(left).width;
    const rw = ctx.measureText(right).width;
    rr(ctx, L.footer.x - 1, fy - fs * 0.8, lw + 2, fs * 1.6, fs * 0.8);
    ctx.fill();
    rr(ctx, L.footer.x + L.footer.w - rw - 1, fy - fs * 0.8, rw + 2, fs * 1.6, fs * 0.8);
    ctx.fill();
  }
  ctx.fillStyle = f.plate ? INK : ink;
  ctx.textAlign = "left";
  ctx.fillText(left, L.footer.x, fy);
  ctx.textAlign = "right";
  ctx.fillText(right, L.footer.x + L.footer.w, fy);
  if (meta.salon) {
    ctx.textAlign = "center";
    setFont(600, fs * 0.9);
    if (f.plate) {
      const sw = ctx.measureText(meta.salon).width;
      ctx.fillStyle = CREAM;
      rr(ctx, L.width / 2 - sw / 2 - 1, fy - fs * 0.75, sw + 2, fs * 1.5, fs * 0.75);
      ctx.fill();
      ctx.fillStyle = INK;
    }
    ctx.fillText(meta.salon, L.width / 2, fy);
  }
  ctx.restore();
}
