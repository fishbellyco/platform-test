import { STICKER_BASE_MM } from "../studio/design";
import { useEffect, useMemo, useRef } from "react";
import type { CardLayout } from "../config/card";
import { drawSticker, type StickerDef } from "../studio/stickers";
import { CardStage, ensureFonts } from "../studio/CardStage";
import type { Design } from "../studio/design";

/**
 * A sticker drawn from its full-resolution artwork, fitted ("contain") inside the box with
 * its proportions kept. With `fill`, the canvas fills its parent and redraws on resize.
 */
export function StickerThumb({
  def,
  size = 84,
  fill = false,
  pad = 0.9,
  balanced = false,
}: {
  def: StickerDef;
  size?: number;
  fill?: boolean;
  pad?: number;
  /**
   * Library view: show stickers at their relative size on the card (a typical one fills ~80%
   * of the cell height), so the collection reads evenly; still never larger than the cell.
   */
  balanced?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      if (!alive) return;
      const dpr = window.devicePixelRatio || 1;
      const cssW = fill ? c.clientWidth : size;
      const cssH = fill ? c.clientHeight : size;
      if (!cssW || !cssH) return;
      c.width = Math.round(cssW * dpr);
      c.height = Math.round(cssH * dpr);
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.translate(c.width / 2, c.height / 2);
      const hr = def.h / 100;
      let w = Math.min(c.width * pad, (c.height * pad) / hr);
      if (balanced) w = Math.min(w, ((c.height * 0.8) / BALANCE_MM) * STICKER_BASE_MM * (def.size ?? 1));
      drawSticker(ctx, def, w, draw);
    };
    ensureFonts().then(draw);
    const ro = fill && typeof ResizeObserver !== "undefined" ? new ResizeObserver(draw) : null;
    ro?.observe(c);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [def, size, fill, pad, balanced]);
  return <canvas ref={ref} className={fill ? "block h-full w-full" : undefined} style={fill ? undefined : { width: size, height: size }} />;
}

/** typical sticker size on the card (see the theme's balanced sizes), mm */
const BALANCE_MM = 15;

const THUMB_META = { date: "", cardId: "" };

/** A frame option drawn by the real card renderer, so it always matches the printed card. */
export function FrameThumb({
  frameId,
  colors,
  layout,
  photo,
  height = 150,
}: {
  frameId: string;
  colors: { primary: string; secondary: string };
  layout: CardLayout;
  photo: string | null;
  height?: number;
}) {
  const design = useMemo<Design>(() => ({ frameId, frameColors: colors, photos: [photo], elements: [] }), [frameId, colors, photo]);
  const scale = height / layout.height;
  return (
    <div className="pointer-events-none overflow-hidden" style={{ height, width: layout.width * scale, borderRadius: layout.corner * scale }}>
      <CardStage design={design} layout={layout} meta={THUMB_META} scale={scale} mode="view" />
    </div>
  );
}
