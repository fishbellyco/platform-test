import { useEffect, useMemo, useRef } from "react";
import type { CardLayout } from "../config/card";
import { drawSticker, type StickerDef } from "../studio/stickers";
import { CardStage, ensureFonts } from "../studio/CardStage";
import type { Design } from "../studio/design";

export function StickerThumb({ def, size = 84 }: { def: StickerDef; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const draw = () => {
      const c = ref.current;
      if (!c || !alive) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = size * dpr;
      c.height = size * dpr;
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.translate(c.width / 2, c.height / 2);
      const w = (c.width * 0.86) / Math.max(1, def.h / 100);
      drawSticker(ctx, def, Math.min(c.width * 0.86, w), draw);
    };
    ensureFonts().then(draw);
    return () => {
      alive = false;
    };
  }, [def, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}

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
