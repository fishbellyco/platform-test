// Copies the MediaPipe WASM runtime into public/ so the kiosk never needs a CDN.
import { cpSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const dest = join(root, "public/mediapipe");
if (!existsSync(src)) {
  console.error("[booth] @mediapipe/tasks-vision is not installed; run pnpm install");
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
if (!existsSync(join(root, "public/models/hand_landmarker.task"))) {
  console.error("[booth] public/models/hand_landmarker.task is missing (see README)");
  process.exit(1);
}
console.log("[booth] MediaPipe runtime copied to public/mediapipe");
