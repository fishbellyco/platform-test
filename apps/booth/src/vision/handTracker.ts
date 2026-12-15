// MediaPipe Hand Landmarker, loaded entirely from local files (public/mediapipe and
// public/models) so the kiosk keeps working offline.

import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import type { Pt } from "../poses/poses";
import { log } from "../lib/log";

export interface TrackerOptions {
  minDetectionConfidence: number;
  minPresenceConfidence: number;
  minTrackingConfidence: number;
}

let instance: Promise<HandLandmarker> | null = null;
let currentMode: "VIDEO" | "IMAGE" = "VIDEO";
let lastTs = 0;

const base = import.meta.env.BASE_URL;

async function create(opts: TrackerOptions): Promise<HandLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe`);
  const common = {
    runningMode: "VIDEO" as const,
    numHands: 2,
    minHandDetectionConfidence: opts.minDetectionConfidence,
    minHandPresenceConfidence: opts.minPresenceConfidence,
    minTrackingConfidence: opts.minTrackingConfidence,
  };
  const forceCpu = typeof localStorage !== "undefined" && localStorage.getItem("fishbelly.booth.delegate") === "CPU";
  try {
    if (forceCpu) throw new Error("CPU delegate forced");
    return await HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate: "GPU" },
      ...common,
    });
  } catch (e) {
    log("warn", "tracker", `GPU delegate unavailable, using CPU: ${String(e)}`);
    return HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate: "CPU" },
      ...common,
    });
  }
}

export function loadTracker(opts: TrackerOptions): Promise<HandLandmarker> {
  if (!instance) {
    instance = create(opts).catch((e) => {
      instance = null;
      log("error", "tracker", e);
      throw e;
    });
  }
  return instance.then(async (t) => {
    await t.setOptions({
      minHandDetectionConfidence: opts.minDetectionConfidence,
      minHandPresenceConfidence: opts.minPresenceConfidence,
      minTrackingConfidence: opts.minTrackingConfidence,
    });
    return t;
  });
}

function toPts(lms: { x: number; y: number }[][]): Pt[][] {
  return lms.map((h) => h.map((p) => [p.x, p.y] as Pt));
}

/** Landmarks for a video frame, normalised to the given canvas. */
export async function detectVideo(t: HandLandmarker, frame: HTMLCanvasElement, now: number): Promise<Pt[][]> {
  if (currentMode !== "VIDEO") {
    await t.setOptions({ runningMode: "VIDEO" });
    currentMode = "VIDEO";
  }
  const ts = Math.max(now, lastTs + 1); // timestamps must increase strictly
  lastTs = ts;
  return toPts(t.detectForVideo(frame, ts).landmarks);
}

/** Landmarks for a still image (development testing). */
export async function detectImage(t: HandLandmarker, img: HTMLCanvasElement | HTMLImageElement): Promise<Pt[][]> {
  if (currentMode !== "IMAGE") {
    await t.setOptions({ runningMode: "IMAGE" });
    currentMode = "IMAGE";
  }
  return toPts(t.detect(img).landmarks);
}

export const HAND_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

/**
 * The palm detector misses hands that fill the frame (an overhead camera close to the
 * table). Detection therefore runs on the frame shrunk into a larger canvas whose
 * border repeats the frame's edge pixels; landmarks are mapped back afterwards.
 */
export const DETECTION_PADS = [0.6, 0.9, 0.35, 1.2, 0.15];

export function padFrame(frame: HTMLCanvasElement, pad: number, out: HTMLCanvasElement) {
  const w = frame.width;
  const h = frame.height;
  const px = Math.round(w * pad);
  const py = Math.round(h * pad);
  out.width = w + px * 2;
  out.height = h + py * 2;
  const ctx = out.getContext("2d")!;
  // replicate the edges outwards
  ctx.drawImage(frame, 0, 0, 1, h, 0, py, px, h);
  ctx.drawImage(frame, w - 1, 0, 1, h, px + w, py, px, h);
  ctx.drawImage(frame, 0, 0, w, 1, px, 0, w, py);
  ctx.drawImage(frame, 0, h - 1, w, 1, px, py + h, w, py);
  ctx.drawImage(frame, 0, 0, 1, 1, 0, 0, px, py);
  ctx.drawImage(frame, w - 1, 0, 1, 1, px + w, 0, px, py);
  ctx.drawImage(frame, 0, h - 1, 1, 1, 0, py + h, px, py);
  ctx.drawImage(frame, w - 1, h - 1, 1, 1, px + w, py + h, px, py);
  ctx.drawImage(frame, px, py);
  return { fx: px / out.width, fy: py / out.height, sx: out.width / w, sy: out.height / h };
}

export function unpad(hands: Pt[][], m: { fx: number; fy: number; sx: number; sy: number }): Pt[][] {
  return hands.map((h) => h.map(([x, y]) => [(x - m.fx) * m.sx, (y - m.fy) * m.sy] as Pt));
}

/** Still-image detection that tries several paddings and keeps the result with most hands. */
export async function detectImageRobust(t: HandLandmarker, frame: HTMLCanvasElement, maxHands = 2): Promise<Pt[][]> {
  let best: Pt[][] = [];
  const out = document.createElement("canvas");
  for (const pad of [0, ...DETECTION_PADS]) {
    const m = pad ? padFrame(frame, pad, out) : { fx: 0, fy: 0, sx: 1, sy: 1 };
    const hands = unpad(await detectImage(t, pad ? out : frame), m);
    if (hands.length > best.length) best = hands;
    if (best.length >= maxHands) break;
  }
  return best;
}
