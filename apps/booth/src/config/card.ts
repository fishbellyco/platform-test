// Card geometry. Everything on the card is laid out in millimetres; screen and print
// resolutions are derived from this single layout so preview and print always agree.

import type { Settings } from "./settings";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PhotoSlot extends Rect {
  radius: number;
  /** window shape; rect (with radius) by default */
  shape?: "rect" | "oval" | "quatrefoil";
}

export interface CardLayout {
  width: number;
  height: number;
  bleed: number;
  safe: number;
  corner: number;
  dpi: number;
  /** Header band holding FISHBELLY ★ NAIL CLUB */
  header: Rect;
  /**
   * Photo windows. Version 1 uses a single slot; multi-photo layouts only need to
   * return more slots here (the editor and renderer iterate over this list).
   */
  slots: PhotoSlot[];
  /** Footer band with date and card ID */
  footer: Rect;
}

export function cardLayout(card: Settings["card"]): CardLayout {
  const { widthMm: W, heightMm: H } = card;
  const safe = card.safeMm;
  const side = Math.max(safe + 1, W * 0.074); // ~4mm on a 54mm card
  const headerH = H * 0.094; // ~8mm
  const headerY = safe * 0.6 + H * 0.01;
  const photoW = W - side * 2;
  // Photo window is square by default; it shrinks if the card is short and wide.
  const footerH = H * 0.06;
  const maxPhotoH = H - (headerY + headerH) - footerH - safe - H * 0.18;
  const photoH = Math.min(photoW, maxPhotoH);
  const photoX = (W - photoW) / 2;
  const photoY = headerY + headerH + H * 0.008;
  return {
    width: W,
    height: H,
    bleed: card.bleedMm,
    safe,
    corner: card.cornerMm,
    dpi: card.dpi,
    header: { x: side, y: headerY, w: photoW, h: headerH },
    slots: [{ x: photoX, y: photoY, w: photoW, h: photoH, radius: Math.min(3, photoW * 0.05) }],
    footer: { x: side, y: H - safe - footerH * 0.6, w: photoW, h: footerH * 0.6 },
  };
}

/**
 * Aspect ratio (w/h) of every captured photo. A brand can fix it (its frames' windows
 * are designed around it); otherwise the photo fills slot 0 of the card layout exactly.
 */
export function captureAspect(layout: CardLayout, brandAspect?: number): number {
  if (brandAspect) return brandAspect;
  const s = layout.slots[0];
  return s.w / s.h;
}

export const MM_PER_INCH = 25.4;

/** Pixel size of the print-ready image, including bleed. */
export function printPixels(layout: CardLayout) {
  const pxPerMm = layout.dpi / MM_PER_INCH;
  return {
    pxPerMm,
    width: Math.round((layout.width + layout.bleed * 2) * pxPerMm),
    height: Math.round((layout.height + layout.bleed * 2) * pxPerMm),
    trimWidth: Math.round(layout.width * pxPerMm),
    trimHeight: Math.round(layout.height * pxPerMm),
  };
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** Short, human-friendly unique card ID, e.g. FB-7K2Q-9MXA. */
export function makeCardId(rand: () => number = Math.random, prefix = "FB"): string {
  const pick = (n: number) => Array.from({ length: n }, () => ALPHABET[Math.floor(rand() * ALPHABET.length)]).join("");
  return `${prefix}-${pick(4)}-${pick(4)}`;
}

export function formatCardDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}.${String(d.getFullYear()).slice(-2)}`;
}
