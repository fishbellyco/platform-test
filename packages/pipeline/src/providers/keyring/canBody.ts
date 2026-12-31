import Module, { type Manifold as Solid, type ManifoldToplevel } from "manifold-3d";
import { CAN } from "@fishbelly/core";

// The can itself, drawn from scratch: body, lid, hanging loop and Fishbelly's own tab lever.
// Millimetres. z = 0 is the print bed, -y is the front of the label, +y is the lever side.

let kernel: Promise<ManifoldToplevel> | null = null;
export function geometryKernel(): Promise<ManifoldToplevel> {
  kernel ??= Module().then((m) => {
    m.setup();
    return m;
  });
  return kernel;
}

/**
 * How the lever works. The can leans outwards over a drinks can's rim. `lean` is that angle, so the
 * tongue is bent up by the same amount and its tip lies flat on the lid, under the tab. Pushing the
 * top of the keyring outwards pivots it on the rim, and the tongue lifts the tab.
 *
 * The tongue ends inside the can's own outline, so nothing sticks out to catch in a pocket. The roof
 * of the mouth slopes at 45 degrees and prints unaided, but the bent underside of the tongue is only
 * `lean` off the bed: print upright with supports from the bed under it.
 */
export const LEVER = {
  leanDegrees: 26,
  /** Where the flat base stops and the bend starts. Touches the lid just outside the tab. */
  kneeY: 9,
  tipY: 13.8,
  tipThickness: 0.9,
  kneeThickness: 1.8,
  width: 13,
  mouthWidth: 18,
  mouthBackY: 6.5,
  /** Height of the mouth's side walls; the roof climbs at 45 degrees from there. */
  mouthSideZ: 7,
  mouthRidgeWidth: 5,
} as const;

export type LeverShape = { -readonly [K in keyof typeof LEVER]: number };

/** Side view of the tongue as (y, z) points, anticlockwise from the back of the mouth. */
export function tongueProfile(l: LeverShape = LEVER): [number, number][] {
  const a = (l.leanDegrees * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const reach = (l.tipY - l.kneeY) / c;
  const above = (along: number, up: number): [number, number] => [l.kneeY + along * c - up * s, along * s + up * c];
  return [
    [l.mouthBackY - 1, 0],
    [l.kneeY, 0],
    above(reach, 0),
    above(reach, l.tipThickness),
    above(0, l.kneeThickness),
    [l.mouthBackY + 0.8, l.kneeThickness + 0.35], // a small fillet where the tongue meets the can
    [l.mouthBackY, l.kneeThickness + 1.2],
    [l.mouthBackY - 1, l.kneeThickness + 1.2],
  ];
}

const SEGMENTS = 192;
/** Outline of the can from base to lid, as (radius, z). */
const PROFILE: [number, number][] = [
  [0, 0], [12.08, 0], [12.34, 0.06], [12.54, 0.21], [12.77, 0.6], [13.02, 1.17], [13.31, 1.64], [13.72, 1.99],
  [13.86, 2.22], [14, 3.32], [14, 44.6], [13.78, 45.45], [13.02, 46.88], [12.68, 47.73], [12.69, 47.82], [12.88, 47.97],
  [12.95, 48.1], [12.95, 48.91], [12.9, 49.12], [12.76, 49.3], [12.51, 49.4], [11.84, 49.4], [11.63, 49.33],
  [11.49, 49.17], [11.44, 49], [11.4, 47.35], [11.25, 47.2], [10.45, 47.2], [10.3, 47.35], [10.1, 47.8], [9.9, 47.9],
  [0, 47.9],
];

export function buildCan(k: ManifoldToplevel, lever: LeverShape = LEVER): Solid {
  const { Manifold, CrossSection } = k;
  const flat = (points: [number, number][]) => CrossSection.nonZero([points]);
  /** Sweeps a (y, z) side view across x, centred. */
  const across = (points: [number, number][], width: number) =>
    flat(points).extrude(width, 0, 0, [1, 1], true).rotate([90, 0, 90]);

  const body = Manifold.revolve(flat(PROFILE), SEGMENTS);

  // Mouth: a house shape seen from behind, running in from the back of the can.
  const half = lever.mouthWidth / 2;
  const ridge = lever.mouthRidgeWidth / 2;
  const ridgeZ = lever.mouthSideZ + half - ridge;
  const mouth = flat([[-half, -1], [half, -1], [half, lever.mouthSideZ], [ridge, ridgeZ], [-ridge, ridgeZ], [-half, lever.mouthSideZ]])
    .extrude(20)
    .rotate([90, 0, 0])
    .translate([0, lever.mouthBackY + 20, 0]);
  const tongue = across(tongueProfile(lever), lever.width).intersect(Manifold.cylinder(20, 13.8, 13.8, SEGMENTS));

  // The rest of the base bends up with the tongue, so nothing touches the lid before the tip does.
  const rise = Math.tan((lever.leanDegrees * Math.PI) / 180) * 11;
  const bend = across([[lever.kneeY, 0], [lever.kneeY, -1], [lever.kneeY + 11, -1], [lever.kneeY + 11, rise]], 40);

  // Hanging loop, standing up behind the tab.
  const { y, z, thickness, outer, hole } = LOOP;
  const loop = CrossSection.circle(outer, 96)
    .translate([0, z])
    .add(CrossSection.square([outer * 2, z - 47]).translate([-outer, 47]))
    .subtract(CrossSection.circle(hole, 64).translate([0, z]))
    .extrude(thickness, 0, 0, [1, 1], true)
    .rotate([90, 0, 0])
    .translate([0, y, 0]);
  const { score, tab } = sealedLid(k);

  return Manifold.union([body.subtract(mouth).subtract(bend).subtract(score), tongue, loop, tab]);
}

/** Height of the flat lid panel, sunk inside the rim like a real drinks can. */
const PANEL_Z = 47.9;

/**
 * An unopened lid: the scored line round the opening, still sealed, and the ring pull lying flat
 * over it with its rivet. All of it is solid down to the lid, and no wall or groove is finer than
 * 0.6 mm, so a 0.4 mm nozzle can draw it.
 */
function sealedLid(k: ManifoldToplevel): { score: Solid; tab: Solid } {
  const { Manifold, CrossSection } = k;
  const ellipse = (rx: number, ry: number, y: number) => CrossSection.circle(1, 96).scale([rx, ry]).translate([0, y]);
  const rounded = (w: number, y0: number, y1: number, r: number) =>
    CrossSection.square([w - 2 * r, y1 - y0 - 2 * r]).translate([r - w / 2, y0 + r]).offset(r, "Round", 2, 48);

  const score = ellipse(6, 4.8, -4.7)
    .subtract(ellipse(5.35, 4.15, -4.7))
    .extrude(1)
    .translate([0, 0, PANEL_Z - 0.5]);

  const outline = CrossSection.hull([ellipse(4.1, 3.7, -2.9), rounded(7.4, 1, 6.2, 1.8)]);
  const holes = ellipse(2.6, 1.6, -3.7).add(rounded(4.6, 0.1, 4.6, 0.9));
  const ring = outline.subtract(holes);
  // Seated just below the score line, so no hairline gap is left where one crosses the other.
  const foot = PANEL_Z - 0.55;
  const standing = (flat: typeof ring, top: number) => flat.extrude(top - foot).translate([0, 0, foot]);
  const tab = Manifold.union([
    standing(ring, PANEL_Z + 1.1),
    standing(ring.offset(-0.25, "Round", 2, 48), PANEL_Z + 1.4),
    standing(CrossSection.circle(1.15, 48).translate([0, 1.35]), PANEL_Z + 0.8),
  ]);
  return { score, tab };
}

/** The hanging loop's hole: centre, size and the plate it is cut through. */
export const LOOP = { y: 7.82, z: 51.87, thickness: 4.2, outer: 4.7, hole: 2.2 } as const;

export interface CanZones {
  /** Base, tongue, lid and loop: silver. */
  metal: Solid;
  /** Where the label goes, as one plain solid. */
  band: Solid;
}

export function splitCan(can: Solid): CanZones {
  const [aboveBase, base] = can.splitByPlane([0, 0, 1], CAN.labelBottom);
  const [top, band] = aboveBase.splitByPlane([0, 0, 1], CAN.labelTop);
  return { metal: top.add(base), band };
}
