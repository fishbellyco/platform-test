import type { Measurements } from "@fishbelly/core";
import { read3mf, type Part } from "./threeMf";

/** Heights where a vertical line through (x, y) crosses the surface. Joins between colours cancel out. */
function crossings(parts: Part[], x: number, y: number): number[] {
  const hits: number[] = [];
  for (const { vertices: v, triangles: t } of parts) {
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i]! * 3, t[i + 1]! * 3, t[i + 2]! * 3];
      const [ax, ay, bx, by, cx, cy] = [v[a]!, v[a + 1]!, v[b]!, v[b + 1]!, v[c]!, v[c + 1]!];
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 1e-12) continue;
      const wb = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
      const wc = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
      if (wb < 0 || wc < 0 || wb + wc > 1) continue;
      hits.push(v[a + 2]! * (1 - wb - wc) + v[b + 2]! * wb + v[c + 2]! * wc);
    }
  }
  hits.sort((p, q) => p - q);
  const out: number[] = [];
  for (const h of hits) {
    if (out.length && Math.abs(out.at(-1)! - h) < 1e-3) out.pop();
    else out.push(h);
  }
  return out;
}

/** How far the parts reach left and right in a horizontal slice. */
function sliceX(parts: Part[], z: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const { vertices: v, triangles: t } of parts) {
    for (let i = 0; i < t.length; i++) {
      const a = t[i]! * 3;
      const b = t[i % 3 === 2 ? i - 2 : i + 1]! * 3;
      const [za, zb] = [v[a + 2]!, v[b + 2]!];
      if (za < z === zb < z) continue;
      const x = v[a]! + ((v[b]! - v[a]!) * (z - za)) / (zb - za);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  }
  return [lo, hi];
}

/** Every directed edge must be matched by exactly one going the other way. */
function isClosed({ vertices, triangles: t }: Part): boolean {
  const n = vertices.length / 3;
  const edges = new Set<number>();
  for (let i = 0; i < t.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const id = t[i + e]! * n + t[i + ((e + 1) % 3)]!;
      if (edges.has(id)) return false;
      edges.add(id);
    }
  }
  for (const id of edges) if (!edges.has((id % n) * n + Math.floor(id / n))) return false;
  return edges.size > 0;
}

/** Measures the finished print file itself, not what the assembler believes it wrote. */
export function measureCan(file: Uint8Array): Measurements {
  const parts = read3mf(file);
  let zLo = Infinity, zHi = -Infinity, yLo = Infinity, yHi = -Infinity;
  for (const { vertices: v } of parts) {
    for (let i = 0; i < v.length; i += 3) {
      const z = v[i + 2]!;
      zLo = Math.min(zLo, z);
      zHi = Math.max(zHi, z);
      yLo = Math.min(yLo, v[i + 1]!);
      yHi = Math.max(yHi, v[i + 1]!);
    }
  }
  const [xLo, xHi] = sliceX(parts, 25.0131);
  // Straight up through the tongue, by the bend and near the tip: underside, top, roof of the mouth, ...
  const bend = crossings(parts, 0.0137, 8.6);
  const tip = crossings(parts, 0.0137, 13.2);
  const gap = (hits: number[], i: number) => (hits.length >= 4 ? hits[i + 1]! - hits[i]! : null);
  const size = (hi: number, lo: number) => (Number.isFinite(hi - lo) ? hi - lo : null);
  return {
    heightMm: size(zHi, zLo),
    maxDiameterMm: null,
    baseDiameterMm: null,
    minWallThicknessMm: null,
    watertight: parts.length === 4 && parts.every(isClosed),
    extra: {
      can_diameter: size(xHi, xLo),
      front_to_back: size(yHi, yLo),
      lever_root_thickness: gap(bend, 0),
      lever_tip_thickness: gap(tip, 0),
      lever_mouth_height: gap(tip, 1),
    },
  };
}
