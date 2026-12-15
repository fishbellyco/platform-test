// Pose-specific comparison of detected hand landmarks against a reference pose.
// Pure and deterministic: inputs are normalised landmark coordinates (0..1 of the
// capture frame), outputs are per-check errors and a single piece of feedback.

import type { PoseTolerance } from "../config/settings";
import type { Pt } from "../poses/poses";

export interface HandFeatures {
  center: Pt;
  size: number;
  angle: number; // radians, wrist -> middle MCP, image coords (y down)
  spread: number; // degrees between index and pinky directions
  shape: Pt[]; // landmarks centred, de-rotated and scaled by size
}

const PALM = [0, 5, 9, 13, 17];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Convert to isotropic units: x is scaled by the frame aspect so distances are true. */
export function toIso(hand: Pt[], aspect: number): Pt[] {
  return hand.map(([x, y]) => [x * aspect, y]);
}

export function handFeatures(handIso: Pt[]): HandFeatures {
  const c: Pt = [0, 0];
  for (const i of PALM) {
    c[0] += handIso[i][0] / PALM.length;
    c[1] += handIso[i][1] / PALM.length;
  }
  const size =
    (dist(handIso[0], handIso[9]) +
      dist(handIso[5], handIso[17]) +
      dist(handIso[0], handIso[5]) +
      dist(handIso[0], handIso[17])) /
    4;
  const angle = Math.atan2(handIso[9][1] - handIso[0][1], handIso[9][0] - handIso[0][0]);
  const dirAngle = (a: number, b: number) => Math.atan2(handIso[b][1] - handIso[a][1], handIso[b][0] - handIso[a][0]);
  const spread = Math.abs(wrapDeg(((dirAngle(5, 8) - dirAngle(17, 20)) * 180) / Math.PI));
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  const s = size || 1e-6;
  const shape = handIso.map(([x, y]) => {
    const dx = (x - c[0]) / s;
    const dy = (y - c[1]) / s;
    return [dx * cos - dy * sin, dx * sin + dy * cos] as Pt;
  });
  return { center: c, size, angle, spread, shape };
}

export function wrapDeg(d: number): number {
  let x = ((d + 180) % 360 + 360) % 360 - 180;
  if (x === -180) x = 180;
  return x;
}

export interface HandErrors {
  /** normalised errors: <= 1 passes */
  position: number;
  scale: number;
  angle: number;
  spread: number;
  shape: number;
  /** signed raw values used to phrase feedback */
  dx: number;
  dy: number;
  scaleRatio: number;
  dAngleDeg: number;
  dSpreadDeg: number;
}

export function compareHand(det: HandFeatures, ref: HandFeatures, tol: PoseTolerance): HandErrors {
  const dx = (det.center[0] - ref.center[0]) / ref.size;
  const dy = (det.center[1] - ref.center[1]) / ref.size;
  const scaleRatio = det.size / ref.size;
  const dAngleDeg = wrapDeg(((det.angle - ref.angle) * 180) / Math.PI);
  const dSpreadDeg = det.spread - ref.spread;
  let shapeErr = 0;
  for (let i = 0; i < 21; i++) shapeErr += dist(det.shape[i], ref.shape[i]);
  shapeErr /= 21;
  return {
    position: Math.hypot(dx, dy) / tol.position,
    scale: Math.abs(Math.log(scaleRatio)) / Math.log(1 + tol.scale),
    angle: Math.abs(dAngleDeg) / tol.angleDeg,
    spread: Math.abs(dSpreadDeg) / tol.spreadDeg,
    shape: shapeErr / tol.shape,
    dx,
    dy,
    scaleRatio,
    dAngleDeg,
    dSpreadDeg,
  };
}

export type Feedback =
  | "show-one"
  | "show-two"
  | "only-one"
  | "need-two"
  | "left"
  | "right"
  | "up"
  | "down"
  | "closer"
  | "back"
  | "turn-cw"
  | "turn-ccw"
  | "spread"
  | "together"
  | "shape"
  | "almost"
  | "hold";

export const FEEDBACK_TEXT: Record<Feedback, string> = {
  "show-one": "Pop your hand under the camera",
  "show-two": "Show us both hands",
  "only-one": "Just one hand, please",
  "need-two": "We need both hands!",
  left: "A little to the left",
  right: "A little to the right",
  up: "A little higher",
  down: "A little lower",
  closer: "Move closer",
  back: "Move back a little",
  "turn-cw": "Turn your hand a little ↻",
  "turn-ccw": "Turn your hand a little ↺",
  spread: "Spread your fingers slightly",
  together: "Bring your fingers together a little",
  shape: "Match your fingers to the outline",
  almost: "Almost there!",
  hold: "Perfect. Hold still!",
};

export type MatchStatus = "no-hands" | "wrong-count" | "adjust" | "match";

export interface MatchResult {
  status: MatchStatus;
  feedback: Feedback;
  /** worst normalised error across all checks and hands (Infinity if count is wrong) */
  worst: number;
  /** 0..1 similarity for UI */
  score: number;
  /** detected hand index assigned to each reference hand */
  assignment: number[];
  hands: HandErrors[];
}

const CHECKS = ["position", "scale", "angle", "spread", "shape"] as const;

function scaleTol(t: PoseTolerance, k: number): PoseTolerance {
  return {
    position: t.position * k,
    scale: t.scale * k,
    angleDeg: t.angleDeg * k,
    spreadDeg: t.spreadDeg * k,
    shape: t.shape * k,
  };
}

function handCost(e: HandErrors) {
  return CHECKS.reduce((s, k) => s + e[k] * e[k], 0);
}

function phrase(e: HandErrors): Feedback {
  if (e.position > 1) {
    if (Math.abs(e.dx) >= Math.abs(e.dy)) return e.dx > 0 ? "left" : "right";
    return e.dy > 0 ? "up" : "down";
  }
  if (e.scale > 1) return e.scaleRatio < 1 ? "closer" : "back";
  if (e.angle > 1) return e.dAngleDeg > 0 ? "turn-ccw" : "turn-cw";
  if (e.spread > 1) return e.dSpreadDeg < 0 ? "spread" : "together";
  return "shape";
}

export interface MatchOptions {
  aspect: number;
  forgiveness: number;
  /** errors below this multiple of the tolerance read as "Almost there!" */
  nearFactor?: number;
}

/**
 * Compare detected hands (frame coords 0..1) to reference hands (frame coords 0..1).
 * Detected hands are assigned to reference hands by minimum total cost.
 */
export function matchPose(
  detected: Pt[][],
  reference: Pt[][],
  baseTol: PoseTolerance,
  opts: MatchOptions,
): MatchResult {
  const need = reference.length;
  const nearFactor = opts.nearFactor ?? 1.35;
  const empty = (status: MatchStatus, feedback: Feedback): MatchResult => ({
    status,
    feedback,
    worst: Infinity,
    score: 0,
    assignment: [],
    hands: [],
  });
  if (detected.length === 0) return empty("no-hands", need === 1 ? "show-one" : "show-two");
  if (detected.length > need) return empty("wrong-count", "only-one");
  if (detected.length < need) return empty("wrong-count", "need-two");

  const tol = scaleTol(baseTol, opts.forgiveness);
  const refF = reference.map((h) => handFeatures(toIso(h, opts.aspect)));
  const detF = detected.map((h) => handFeatures(toIso(h, opts.aspect)));

  const perms = need === 1 ? [[0]] : [[0, 1], [1, 0]];
  let best: { assignment: number[]; hands: HandErrors[]; cost: number } | null = null;
  for (const perm of perms) {
    const hands = perm.map((d, r) => compareHand(detF[d], refF[r], tol));
    const cost = hands.reduce((s, e) => s + handCost(e), 0);
    if (!best || cost < best.cost) best = { assignment: perm, hands, cost };
  }
  const { hands, assignment } = best!;
  let worst = 0;
  let worstHand = hands[0];
  for (const e of hands) {
    for (const k of CHECKS) {
      if (e[k] > worst) {
        worst = e[k];
        worstHand = e;
      }
    }
  }
  const meanSq = best!.cost / (hands.length * CHECKS.length);
  const score = Math.max(0, Math.min(1, Math.exp(-meanSq * 0.7)));
  if (worst <= 1) return { status: "match", feedback: "hold", worst, score, assignment, hands };
  const feedback: Feedback = worst <= nearFactor ? "almost" : phrase(worstHand);
  return { status: "adjust", feedback, worst, score, assignment, hands };
}

/** Palm centre and size of each hand, for stability tracking. */
export function palmCenters(detected: Pt[][], aspect: number) {
  return detected.map((h) => {
    const f = handFeatures(toIso(h, aspect));
    return { center: f.center, size: f.size };
  });
}
