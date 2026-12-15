// Lets staff replace a pose's reference photograph. Landmarks are detected in the
// browser and a dotted outline is generated from them (a smooth hand silhouette built
// from the landmark skeleton), so overlay and pose matching stay consistent.

import type { Settings } from "../config/settings";
import { POSE_BY_ID, POSES, REFERENCE_ASPECT, type HandMode, type PoseDef, type Pt } from "./poses";

export interface PoseCustomisation {
  image: string;
  landmarks: Pt[][];
  outline: string[];
}

const FINGERS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];

/** Rasterise a hand silhouette from landmarks (reference coords 0..1). */
export function silhouetteMask(hands: Pt[][], W: number, H: number): Uint8Array {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = ctx.strokeStyle = "#000";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const h of hands) {
    const p = h.map(([x, y]) => [x * W, y * H] as Pt);
    const size = Math.hypot(p[0][0] - p[9][0], p[0][1] - p[9][1]);
    ctx.beginPath();
    for (const i of [0, 1, 2, 5, 9, 13, 17]) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
    ctx.lineWidth = size * 0.25;
    ctx.fill();
    ctx.stroke();
    for (const f of FINGERS) {
      const pts = f[0] === 1 ? f.map((i) => p[i]) : [p[0], ...f.map((i) => p[i])];
      const tip = p[f[3]];
      const dip = p[f[2]];
      pts.push([tip[0] + (tip[0] - dip[0]) * 0.55, tip[1] + (tip[1] - dip[1]) * 0.55]);
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineWidth = size * (f[0] === 1 ? 0.26 : 0.21);
      ctx.stroke();
    }
    // wrist stub
    const back: Pt = [p[0][0] + (p[0][0] - p[9][0]) * 0.25, p[0][1] + (p[0][1] - p[9][1]) * 0.25];
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    ctx.lineTo(back[0], back[1]);
    ctx.lineWidth = size * 0.6;
    ctx.stroke();
  }
  const data = ctx.getImageData(0, 0, W, H).data;
  const m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = data[i * 4 + 3] > 127 ? 1 : 0;
  return m;
}

/** Moore-neighbour boundary trace of every blob in the mask. */
export function traceContours(m: Uint8Array, W: number, H: number, minArea = 200): Pt[][] {
  const seen = new Uint8Array(W * H);
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? m[y * W + x] : 0);
  const out: Pt[][] = [];
  const dirs = [
    [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
  ];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!m[y * W + x] || seen[y * W + x]) continue;
      // flood the blob to mark it and measure its area
      const stack = [y * W + x];
      seen[y * W + x] = 1;
      let area = 0;
      while (stack.length) {
        const i = stack.pop()!;
        area++;
        const cx = i % W;
        const cy = (i / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (at(nx, ny) && !seen[ny * W + nx]) {
            seen[ny * W + nx] = 1;
            stack.push(ny * W + nx);
          }
        }
      }
      if (area < minArea) continue;
      // (x, y) is the top-left-most pixel of this blob: trace its outer boundary
      const contour: Pt[] = [];
      let cx = x;
      let cy = y;
      let dir = 7;
      const sx = x;
      const sy = y;
      let guard = 0;
      do {
        contour.push([cx, cy]);
        let found = false;
        for (let k = 0; k < 8; k++) {
          const d = (dir + 6 + k) % 8; // start looking back-left of the previous direction
          const nx = cx + dirs[d][0];
          const ny = cy + dirs[d][1];
          if (at(nx, ny)) {
            cx = nx;
            cy = ny;
            dir = d;
            found = true;
            break;
          }
        }
        if (!found) break;
      } while ((cx !== sx || cy !== sy) && ++guard < W * H);
      out.push(contour);
    }
  }
  return out;
}

function rdp(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let maxD = 0;
  let idx = 0;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L;
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD <= eps) return [a, b];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}

/** Closed polyline -> smooth SVG path (Catmull-Rom as cubic Béziers). */
export function smoothPath(pts: Pt[]): string {
  const P = pts;
  const n = P.length;
  if (n < 3) return "";
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n];
    const p1 = P[i];
    const p2 = P[(i + 1) % n];
    const p3 = P[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

/** Outline paths in the 1000 x 800 reference viewBox, generated from landmarks. */
export function outlineFromLandmarks(hands: Pt[][]): string[] {
  const W = 500;
  const H = Math.round(W / REFERENCE_ASPECT);
  const mask = silhouetteMask(hands, W, H);
  return traceContours(mask, W, H).map((c) => smoothPath(rdp([...c, c[0]], 1.2).slice(0, -1).map(([x, y]) => [(x / W) * 1000, (y / H) * 800] as Pt)));
}

/** Reference photo letterboxed/cropped to the reference aspect as a JPEG data URL. */
export async function normaliseReferenceImage(file: Blob): Promise<{ dataUrl: string; canvas: HTMLCanvasElement }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const W = 1000;
    const H = Math.round(W / REFERENCE_ASPECT);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    const r = img.naturalWidth / img.naturalHeight;
    const [sw, sh] = r > REFERENCE_ASPECT ? [img.naturalHeight * REFERENCE_ASPECT, img.naturalHeight] : [img.naturalWidth, img.naturalWidth / REFERENCE_ASPECT];
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, W, H);
    return { dataUrl: c.toDataURL("image/jpeg", 0.88), canvas: c };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The pose as configured on this kiosk (custom reference photo, overlay and landmarks if set). */
export function resolvePose(id: string, s: Settings): PoseDef {
  const base = POSE_BY_ID[id];
  const c = s.poses[id]?.custom;
  if (!base || !c) return base;
  return { ...base, image: c.image, landmarks: c.landmarks, outline: c.outline };
}

export function resolvedPosesFor(mode: HandMode, s: Settings): PoseDef[] {
  return POSES.filter((p) => p.hands === mode).map((p) => resolvePose(p.id, s));
}
