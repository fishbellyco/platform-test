// Partner theme registry. The active theme is chosen in admin (settings.brandId) and is
// read by screens (useStore().brand), the card renderer and the print path.

import { useEffect, useState } from "react";
import type { BrandTheme } from "./types";
import { townhouse } from "./townhouse";
import { fishbelly } from "./fishbelly";
import { FRAME_BY_ID, type BrandAssets, type FrameDef } from "../studio/frames";
import { allStickers, loadCustomStickers, type StickerDef } from "../studio/stickers";

export type { BrandTheme } from "./types";

export const BRANDS: BrandTheme[] = [townhouse, fishbelly];
export const DEFAULT_BRAND = townhouse.id;

let active: BrandTheme = townhouse;

export function brandById(id: string | undefined): BrandTheme {
  return BRANDS.find((b) => b.id === id) ?? townhouse;
}

/** Called by the store whenever settings.brandId changes. */
export function setActiveBrand(b: BrandTheme) {
  active = b;
}

export function activeBrand(): BrandTheme {
  return active;
}

/** Apply a theme's CSS variables and motion style to the document. */
export function applyBrandToDocument(b: BrandTheme, doc: Document = document) {
  const root = doc.documentElement;
  for (const [k, v] of Object.entries(b.cssVars)) root.style.setProperty(k, v);
  root.dataset.motion = b.motion;
  root.dataset.brand = b.id;
  doc.title = b.attribution ? `${b.name} · ${b.attribution}` : b.name;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", b.cssVars["--c-bg"] ?? "#ffffff");
  for (const rel of ["icon", "apple-touch-icon"]) {
    let link = doc.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!b.logo.badge) {
      link?.remove();
      continue;
    }
    if (!link) {
      link = doc.createElement("link");
      link.rel = rel;
      doc.head.appendChild(link);
    }
    link.href = b.logo.badge;
  }
}

/**
 * Frame lookup used by every renderer. Unknown ids (a design started under another theme,
 * or a frame removed from the library) fall back to the theme's default frame.
 */
export function frameFor(id: string, b: BrandTheme = active): FrameDef {
  return b.frames.find((f) => f.id === id) ?? FRAME_BY_ID[id] ?? b.frames.find((f) => f.id === b.defaultFrame) ?? b.frames[0];
}

export function brandStickers(b: BrandTheme = active): StickerDef[] {
  return [...b.stickers, ...loadCustomStickers()];
}

export function stickerFor(id: string, b: BrandTheme = active): StickerDef | undefined {
  return b.stickers.find((s) => s.id === id) ?? allStickers().find((s) => s.id === id);
}

/** Whether cards from this theme carry an approved logo (not the placeholder). */
export function hasApprovedLogo(b: BrandTheme = active) {
  return b.logo.textIsWordmark === true || (b.logo.approved && !!b.logo.dark && !!b.logo.light);
}

const logoCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadLogo(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  let p = logoCache.get(url);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = url;
    });
    logoCache.set(url, p);
  }
  return p;
}

export async function loadBrandAssets(b: BrandTheme = active): Promise<BrandAssets> {
  const [logoDark, logoLight] = await Promise.all([loadLogo(b.logo.dark), loadLogo(b.logo.light)]);
  return {
    logoDark,
    logoLight,
    placeholderText: b.logo.placeholderText,
    textIsWordmark: !!b.logo.textIsWordmark,
    serif: b.fonts.serif,
    sans: b.fonts.sans,
  };
}

/** Brand assets for drawing, once the logo files (if any) have loaded. */
export function useBrandAssets(b: BrandTheme = active): BrandAssets | null {
  const [assets, setAssets] = useState<BrandAssets | null>(null);
  useEffect(() => {
    let alive = true;
    setAssets(null);
    loadBrandAssets(b).then((a) => alive && setAssets(a));
    return () => {
      alive = false;
    };
  }, [b]);
  return assets;
}
