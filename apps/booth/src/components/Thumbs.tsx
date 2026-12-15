import { useEffect, useRef } from "react";
import type { CardLayout } from "../config/card";
import { drawBranding, frameFor, rr } from "../studio/frames";
import { drawSticker, type StickerDef } from "../studio/stickers";
import { ensureFonts } from "../studio/CardStage";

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
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const img = new Image();
    const draw = () => {
      const c = ref.current;
      if (!c || !alive) return;
      const dpr = window.devicePixelRatio || 1;
      const k = (height * dpr) / layout.height;
      c.width = Math.round(layout.width * k);
      c.height = Math.round(layout.height * k);
      const ctx = c.getContext("2d")!;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      const f = frameFor(frameId);
      const L = { ...layout, bleed: 0 };
      f.under(ctx, L, colors);
      const s = L.slots[0];
      ctx.save();
      rr(ctx, s.x, s.y, s.w, s.h, s.radius);
      ctx.clip();
      ctx.fillStyle = "#f3d7e2";
      ctx.fillRect(s.x, s.y, s.w, s.h);
      if (img.complete && img.naturalWidth) {
        const r = s.w / s.h;
        const ir = img.naturalWidth / img.naturalHeight;
        const cw = ir > r ? img.naturalHeight * r : img.naturalWidth;
        const ch = ir > r ? img.naturalHeight : img.naturalWidth / r;
        ctx.drawImage(img, (img.naturalWidth - cw) / 2, (img.naturalHeight - ch) / 2, cw, ch, s.x, s.y, s.w, s.h);
      }
      ctx.restore();
      f.over?.(ctx, L, colors);
      drawBranding(ctx, L, f, colors, { date: "", cardId: "" });
    };
    if (photo) {
      img.onload = draw;
      img.src = photo;
    }
    ensureFonts().then(draw);
    return () => {
      alive = false;
    };
  }, [frameId, colors, layout, photo, height]);
  return <canvas ref={ref} style={{ height, width: (height * layout.width) / layout.height }} className="rounded-md" />;
}
