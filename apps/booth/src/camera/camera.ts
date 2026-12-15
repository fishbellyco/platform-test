// Camera access and the single frame transform shared by preview, hand detection and
// capture. Because all three use drawFrame(), the captured photo always matches the
// live preview: same rotation, mirroring and crop.

import type { Settings } from "../config/settings";

export type CameraSettings = Settings["camera"];
export type FrameSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

export class CameraError extends Error {
  constructor(
    public kind: "permission" | "not-found" | "in-use" | "unsupported" | "unknown",
    message: string,
  ) {
    super(message);
  }
}

export async function listCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === "videoinput");
}

/**
 * `facing` is for phones: with no camera chosen in Admin, ask for the back camera
 * ("environment") so the customer can photograph the hand that isn't holding the phone.
 */
export async function openCamera(cam: CameraSettings, facing?: "environment" | "user"): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported", "Camera API not available");
  const video: MediaTrackConstraints = {
    width: { ideal: cam.width },
    height: { ideal: cam.height },
    frameRate: { ideal: 30 },
  };
  if (cam.deviceId) video.deviceId = { exact: cam.deviceId };
  else if (facing) video.facingMode = { ideal: facing };
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio: false });
  } catch (e) {
    const name = (e as DOMException)?.name;
    // The configured camera may have been unplugged: fall back to any camera.
    if ((name === "OverconstrainedError" || name === "NotFoundError") && cam.deviceId) {
      return openCamera({ ...cam, deviceId: null }, facing);
    }
    if (name === "NotAllowedError" || name === "SecurityError") throw new CameraError("permission", "Camera permission denied");
    if (name === "NotFoundError" || name === "OverconstrainedError") throw new CameraError("not-found", "No camera found");
    if (name === "NotReadableError" || name === "AbortError") throw new CameraError("in-use", "Camera is busy or disconnected");
    throw new CameraError("unknown", String(e));
  }
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function sourceSize(src: FrameSource): { w: number; h: number } {
  if (src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight };
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

/** Crop rectangle in rotated-source pixel space for the requested output aspect. */
export function cropRect(srcW: number, srcH: number, cam: CameraSettings, aspect: number) {
  const rotated = cam.rotation === 90 || cam.rotation === 270;
  const rw = rotated ? srcH : srcW;
  const rh = rotated ? srcW : srcH;
  const cw = Math.min(rw, rh * aspect) / cam.zoom;
  const ch = cw / aspect;
  const cx = rw / 2 + (cam.offsetX * (rw - cw)) / 2;
  const cy = rh / 2 + (cam.offsetY * (rh - ch)) / 2;
  return { rw, rh, x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch };
}

/**
 * Draw `src` into `ctx` (whose canvas is outW x outW/aspect) with the configured
 * rotation, crop and mirroring.
 */
export function drawFrame(ctx: CanvasRenderingContext2D, src: FrameSource, cam: CameraSettings, aspect: number) {
  const { w: sw, h: sh } = sourceSize(src);
  const out = ctx.canvas;
  if (!sw || !sh) return false;
  const r = cropRect(sw, sh, cam, aspect);
  const k = out.width / r.w;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingQuality = "high";
  if (cam.mirror) {
    ctx.translate(out.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.scale(k, k);
  ctx.translate(-r.x, -r.y);
  ctx.translate(r.rw / 2, r.rh / 2);
  ctx.rotate((cam.rotation * Math.PI) / 180);
  ctx.drawImage(src, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();
  return true;
}

/** Native-resolution width of the cropped frame (used for capture). */
export function nativeCropWidth(src: FrameSource, cam: CameraSettings, aspect: number) {
  const { w, h } = sourceSize(src);
  return Math.round(cropRect(w, h, cam, aspect).w);
}

/** Capture the current frame at the highest resolution the source offers. */
export async function captureFrame(
  src: FrameSource,
  cam: CameraSettings,
  aspect: number,
  maxWidth = 4096,
): Promise<{ blob: Blob; width: number; height: number }> {
  const w = Math.max(1, Math.min(maxWidth, nativeCropWidth(src, cam, aspect)));
  const h = Math.round(w / aspect);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  if (!drawFrame(ctx, src, cam, aspect)) throw new Error("No camera frame available");
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.95));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Could not encode photo");
  return { blob, width: w, height: h };
}
