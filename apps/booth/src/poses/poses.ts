import { DEFAULT_TOLERANCE, type PoseTolerance } from "../config/settings";
import { POSE_REFERENCE_DATA, REFERENCE_ASPECT } from "./poseData";

export type HandMode = "one" | "two";
export type Pt = [number, number];

export interface PoseDef {
  id: string;
  number: string;
  name: string;
  hands: HandMode;
  description: string;
  /** reference photograph (public path), aspect REFERENCE_ASPECT */
  image: string;
  /** reference hand landmarks normalised to the reference photo */
  landmarks: Pt[][];
  /** dotted outline paths in a 1000 x (1000 / REFERENCE_ASPECT) viewBox */
  outline: string[];
  /** one-hand poses may be matched with either hand (mirrored reference) */
  mirrorable: boolean;
  tolerance: PoseTolerance;
}

function pose(
  id: string,
  number: string,
  name: string,
  hands: HandMode,
  description: string,
  tolerance: Partial<PoseTolerance> = {},
): PoseDef {
  const data = POSE_REFERENCE_DATA[id];
  if (!data) throw new Error(`missing reference data for pose ${id}`);
  const expected = hands === "one" ? 1 : 2;
  if (data.landmarks.length !== expected) throw new Error(`pose ${id} needs ${expected} reference hands`);
  return {
    id,
    number,
    name,
    hands,
    description,
    image: `/poses/${id}.jpg`,
    landmarks: data.landmarks,
    outline: data.outline,
    mirrorable: hands === "one",
    tolerance: { ...DEFAULT_TOLERANCE, ...tolerance },
  };
}

export const POSES: PoseDef[] = [
  pose(
    "main-character",
    "01",
    "The Main Character",
    "one",
    "Hand flat, back of the hand to the camera, fingers naturally spread.",
  ),
  pose(
    "close-up",
    "02",
    "Close Up",
    "one",
    "Fingers gently curled towards the palm, nails facing the camera.",
    // curled fingers: spread is ill-defined and landmarks are noisier
    { spreadDeg: 60, shape: 0.75, angleDeg: 40 },
  ),
  pose("show-off", "03", "Show Off", "one", "Hand on the diagonal, fingers spread wide.", { spreadDeg: 25 }),
  pose(
    "soft-launch",
    "04",
    "Soft Launch",
    "one",
    "A gentle sideways angle, fingers relaxed, softly curved and close together.",
    { shape: 0.6, spreadDeg: 30 },
  ),
  pose("cross-my-heart", "01", "Cross My Heart", "two", "Both hands crossed at the wrists in a loose X.", {
    shape: 0.6,
    angleDeg: 35,
  }),
  pose("double-take", "02", "Double Take", "two", "Both hands side by side, backs to the camera, fingers spread."),
  pose("better-together", "03", "Better Together", "two", "One hand resting across the other, fingers staggered.", {
    shape: 0.6,
  }),
  pose("hold-me", "04", "Hold Me", "two", "One hand gently holding the opposite wrist.", {
    shape: 0.65,
    spreadDeg: 35,
    angleDeg: 35,
  }),
];

export const POSE_BY_ID: Record<string, PoseDef> = Object.fromEntries(POSES.map((p) => [p.id, p]));

export function posesFor(mode: HandMode): PoseDef[] {
  return POSES.filter((p) => p.hands === mode);
}

export { REFERENCE_ASPECT };

/**
 * Where the reference photo sits inside a capture frame of the given aspect (contain fit).
 * Returned as fractions of the frame.
 */
export function referenceBox(frameAspect: number) {
  if (REFERENCE_ASPECT >= frameAspect) {
    const h = frameAspect / REFERENCE_ASPECT;
    return { x: 0, y: (1 - h) / 2, w: 1, h };
  }
  const w = REFERENCE_ASPECT / frameAspect;
  return { x: (1 - w) / 2, y: 0, w, h: 1 };
}

/** Reference landmarks mapped into capture-frame coordinates (0..1), optionally mirrored. */
export function referenceHandsInFrame(p: PoseDef, frameAspect: number, mirrored: boolean): Pt[][] {
  const b = referenceBox(frameAspect);
  return p.landmarks.map((hand) =>
    hand.map(([x, y]) => {
      const fx = b.x + (mirrored ? 1 - x : x) * b.w;
      return [fx, b.y + y * b.h] as Pt;
    }),
  );
}
