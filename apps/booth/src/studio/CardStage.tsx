// One renderer for the card, used by the editor, every preview and the print export.
// The stage is scaled so that 1 unit = 1 mm; resolution only changes the scale.

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import Konva from "konva";
import { Group, Image as KImage, Layer, Line, Rect, Shape, Stage, Text, Transformer } from "react-konva";
import type { CardLayout } from "../config/card";
import { drawBranding, frameFor } from "./frames";
import { drawSticker, stickerById } from "./stickers";
import { STICKER_BASE_MM, TEXT_BASE_MM, type CardElement, type Design, type DesignOp, type TextElement } from "./design";

export interface CardMeta {
  date: string;
  cardId: string;
  salon?: string;
}

type Mode = "edit" | "view" | "print";

export interface CardStageProps {
  design: Design;
  layout: CardLayout;
  meta: CardMeta;
  /** px per mm */
  scale: number;
  mode: Mode;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onOp?: (op: DesignOp, coalesce?: string) => void;
  showGuides?: boolean;
  stageRef?: RefObject<Konva.Stage | null>;
  /** called once every asset (photos, fonts) is drawn */
  onReady?: () => void;
}

export const FONT_SPEC = {
  serif: { family: '"Fraunces Variable", Georgia, serif', style: "italic 700" },
  sans: { family: '"Archivo Variable", system-ui, sans-serif', style: "900" },
} as const;

export async function ensureFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([
    document.fonts.load(`italic 700 20px "Fraunces Variable"`),
    document.fonts.load(`italic 800 20px "Fraunces Variable"`),
    document.fonts.load(`900 20px "Archivo Variable"`),
    document.fonts.load(`700 20px "Archivo Variable"`),
    document.fonts.load(`600 20px "Archivo Variable"`),
  ]).catch(() => undefined);
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string) {
  let p = imageCache.get(url);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = url;
    });
    imageCache.set(url, p);
    // object URLs are revoked when a session ends; don't keep them cached
    if (url.startsWith("blob:")) p.finally(() => setTimeout(() => imageCache.delete(url), 60_000));
  }
  return p;
}

function usePhotos(urls: (string | null)[]) {
  const [imgs, setImgs] = useState<(HTMLImageElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  const key = urls.join("|");
  useEffect(() => {
    let alive = true;
    setReady(false);
    Promise.all(urls.map((u) => (u ? loadImage(u).catch(() => null) : Promise.resolve(null)))).then((r) => {
      if (alive) {
        setImgs(r);
        setReady(true);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { imgs, ready };
}

function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    ensureFonts().then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

const measureCache = new Map<string, { w: number; h: number }>();
export function measureText(el: Pick<TextElement, "text" | "font">) {
  const key = `${el.font}|${el.text}`;
  let m = measureCache.get(key);
  if (!m) {
    const t = new Konva.Text({ text: el.text || " ", fontSize: TEXT_BASE_MM, fontFamily: FONT_SPEC[el.font].family, fontStyle: FONT_SPEC[el.font].style });
    m = { w: Math.max(t.width(), 2), h: t.height() };
    t.destroy();
    measureCache.set(key, m);
  }
  return m;
}

/** Element size in mm at scale 1 (before rotation). */
export function elementBox(el: CardElement) {
  if (el.kind === "text") return measureText(el);
  const def = stickerById(el.stickerId);
  return { w: STICKER_BASE_MM, h: (STICKER_BASE_MM * (def?.h ?? 100)) / 100 };
}

function coverCrop(img: HTMLImageElement, w: number, h: number) {
  const ir = img.naturalWidth / img.naturalHeight;
  const r = w / h;
  if (ir > r) {
    const cw = img.naturalHeight * r;
    return { x: (img.naturalWidth - cw) / 2, y: 0, width: cw, height: img.naturalHeight };
  }
  const ch = img.naturalWidth / r;
  return { x: 0, y: (img.naturalHeight - ch) / 2, width: img.naturalWidth, height: ch };
}

export function CardStage(props: CardStageProps) {
  const { design, layout: L, meta, scale, mode, selectedId, onSelect, onOp, showGuides, stageRef, onReady } = props;
  const edit = mode === "edit";
  const b = mode === "print" ? L.bleed : 0;
  const frame = frameFor(design.frameId);
  const colors = design.frameColors;
  const { imgs, ready: photosReady } = usePhotos(design.photos);
  const fontsReady = useFontsReady();
  const localStage = useRef<Konva.Stage>(null);
  const sRef = stageRef ?? localStage;
  const trRef = useRef<Konva.Transformer>(null);
  const artRef = useRef<Konva.Layer>(null);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const readyFired = useRef(false);

  // re-measure after fonts load
  useEffect(() => {
    if (fontsReady) {
      measureCache.clear();
      artRef.current?.batchDraw();
    }
  }, [fontsReady]);

  useEffect(() => {
    if (photosReady && fontsReady && !readyFired.current) {
      readyFired.current = true;
      // wait one frame so Konva has drawn the final state
      requestAnimationFrame(() => onReady?.());
    }
  }, [photosReady, fontsReady, onReady]);

  // attach transformer to the selected node
  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selectedId ? sRef.current?.findOne(`#${selectedId}`) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, design, sRef]);

  const widthPx = (L.width + b * 2) * scale;
  const heightPx = (L.height + b * 2) * scale;

  const clip = useMemo(
    () => ({ x: -b, y: -b, width: L.width + b * 2, height: L.height + b * 2 }),
    [b, L.width, L.height],
  );

  const commitNode = (node: Konva.Node, id: string) => {
    onOp?.({ op: "update", id, patch: { x: node.x(), y: node.y(), rotation: node.rotation(), scale: node.scaleX() } });
  };

  // ---- two-finger pinch / rotate on the selected element ----
  const pinch = useRef<{ dist: number; angle: number; scale: number; rotation: number } | null>(null);
  const touchInfo = (e: TouchEvent) => {
    const [a, c] = [e.touches[0], e.touches[1]];
    return { dist: Math.hypot(c.clientX - a.clientX, c.clientY - a.clientY), angle: Math.atan2(c.clientY - a.clientY, c.clientX - a.clientX) };
  };
  const onTouchMove = (ev: Konva.KonvaEventObject<TouchEvent>) => {
    if (!edit || !selectedId || ev.evt.touches.length !== 2) return;
    ev.evt.preventDefault();
    const node = sRef.current?.findOne(`#${selectedId}`);
    if (!node) return;
    const t = touchInfo(ev.evt);
    if (!pinch.current) {
      node.stopDrag();
      pinch.current = { ...t, scale: node.scaleX(), rotation: node.rotation() };
      return;
    }
    const k = Math.min(8, Math.max(0.2, (pinch.current.scale * t.dist) / pinch.current.dist));
    node.scale({ x: k, y: k });
    node.rotation(pinch.current.rotation + ((t.angle - pinch.current.angle) * 180) / Math.PI);
    node.getLayer()?.batchDraw();
  };
  const onTouchEnd = () => {
    if (pinch.current && selectedId) {
      const node = sRef.current?.findOne(`#${selectedId}`);
      if (node) commitNode(node, selectedId);
    }
    pinch.current = null;
  };

  const SNAP = 1.2;

  return (
    <Stage
      ref={sRef}
      width={widthPx}
      height={heightPx}
      scaleX={scale}
      scaleY={scale}
      x={b * scale}
      y={b * scale}
      onMouseDown={(e) => edit && e.target === e.target.getStage() && onSelect?.(null)}
      onTouchStart={(e) => edit && e.target === e.target.getStage() && onSelect?.(null)}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <Layer ref={artRef} clip={clip} listening={edit}>
        <Shape
          listening={edit}
          fill="rgba(0,0,0,0)"
          sceneFunc={(ctx) => frame.under(ctx._context, L, colors)}
          hitFunc={(ctx, shape) => {
            ctx.beginPath();
            ctx.rect(-b, -b, L.width + b * 2, L.height + b * 2);
            ctx.fillStrokeShape(shape);
          }}
          onMouseDown={() => edit && onSelect?.(null)}
          onTouchStart={() => edit && onSelect?.(null)}
        />
        {L.slots.map((s, i) => {
          const img = imgs[i];
          return (
            <Group
              key={i}
              listening={false}
              clipFunc={(ctx) => {
                const r = s.radius;
                ctx.beginPath();
                ctx.moveTo(s.x + r, s.y);
                ctx.arcTo(s.x + s.w, s.y, s.x + s.w, s.y + s.h, r);
                ctx.arcTo(s.x + s.w, s.y + s.h, s.x, s.y + s.h, r);
                ctx.arcTo(s.x, s.y + s.h, s.x, s.y, r);
                ctx.arcTo(s.x, s.y, s.x + s.w, s.y, r);
                ctx.closePath();
              }}
            >
              <Rect x={s.x} y={s.y} width={s.w} height={s.h} fill="#f3d7e2" />
              {img && <KImage image={img} x={s.x} y={s.y} width={s.w} height={s.h} crop={coverCrop(img, s.w, s.h)} />}
            </Group>
          );
        })}
        {frame.over && <Shape listening={false} sceneFunc={(ctx) => frame.over!(ctx._context, L, colors)} />}
        {design.elements.map((el) => (
          <ElementNode
            key={el.id}
            el={el}
            edit={edit}
            fontsReady={fontsReady}
            onSelect={() => onSelect?.(el.id)}
            onDragMove={(node) => {
              const cx = L.width / 2;
              const cy = L.height / 2;
              const v = Math.abs(node.x() - cx) < SNAP;
              const h = Math.abs(node.y() - cy) < SNAP;
              if (showGuides) {
                if (v) node.x(cx);
                if (h) node.y(cy);
              }
              setGuides({ v: !!showGuides && v, h: !!showGuides && h });
            }}
            onCommit={(node) => {
              setGuides({ v: false, h: false });
              commitNode(node, el.id);
            }}
            bounds={{ w: L.width, h: L.height }}
          />
        ))}
        <Shape listening={false} sceneFunc={(ctx) => drawBranding(ctx._context, L, frame, colors, meta)} />
      </Layer>
      {edit && (
        <Layer>
          <Rect
            x={L.safe}
            y={L.safe}
            width={L.width - L.safe * 2}
            height={L.height - L.safe * 2}
            cornerRadius={Math.max(0, L.corner - L.safe * 0.5)}
            stroke="rgba(35,64,255,0.55)"
            strokeWidth={0.25}
            dash={[1, 1]}
            listening={false}
          />
          {guides.v && <Line points={[L.width / 2, 0, L.width / 2, L.height]} stroke="#2340ff" strokeWidth={0.3} dash={[1.2, 0.8]} listening={false} />}
          {guides.h && <Line points={[0, L.height / 2, L.width, L.height / 2]} stroke="#2340ff" strokeWidth={0.3} dash={[1.2, 0.8]} listening={false} />}
          <Transformer
            ref={trRef}
            keepRatio
            centeredScaling
            rotateEnabled
            flipEnabled={false}
            enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right"]}
            anchorSize={34}
            anchorCornerRadius={17}
            anchorFill="#ffe98a"
            anchorStroke="#1b0f14"
            anchorStrokeWidth={3}
            borderStroke="#2340ff"
            borderStrokeWidth={3}
            borderDash={[8, 6]}
            rotateAnchorOffset={46}
            rotationSnaps={[0, 90, 180, 270]}
            rotationSnapTolerance={4}
            padding={6}
            ignoreStroke
            boundBoxFunc={(oldBox, newBox) => (Math.abs(newBox.width) < 24 || Math.abs(newBox.height) < 24 ? oldBox : newBox)}
          />
        </Layer>
      )}
    </Stage>
  );
}

function ElementNode({
  el,
  edit,
  fontsReady,
  onSelect,
  onDragMove,
  onCommit,
  bounds,
}: {
  el: CardElement;
  edit: boolean;
  fontsReady: boolean;
  onSelect: () => void;
  onDragMove: (n: Konva.Node) => void;
  onCommit: (n: Konva.Node) => void;
  bounds: { w: number; h: number };
}) {
  const box = elementBox(el);
  const groupRef = useRef<Konva.Group>(null);
  void fontsReady; // re-render after fonts load so measurements are correct
  return (
    <Group
      id={el.id}
      ref={groupRef}
      name="element"
      x={el.x}
      y={el.y}
      rotation={el.rotation}
      scaleX={el.scale}
      scaleY={el.scale}
      draggable={edit}
      listening={edit}
      onMouseDown={onSelect}
      onTouchStart={onSelect}
      onDragStart={onSelect}
      onDragMove={(e) => {
        const n = e.target;
        // keep the element's centre on the card so nothing can be lost off-screen
        n.x(Math.min(bounds.w, Math.max(0, n.x())));
        n.y(Math.min(bounds.h, Math.max(0, n.y())));
        onDragMove(n);
      }}
      onDragEnd={(e) => onCommit(e.target)}
      onTransformEnd={(e) => onCommit(e.target)}
    >
      <Rect x={-box.w / 2} y={-box.h / 2} width={box.w} height={box.h} fill="rgba(0,0,0,0.001)" />
      {el.kind === "text" ? (
        <Text
          text={el.text}
          x={-box.w / 2}
          y={-box.h / 2}
          fontSize={TEXT_BASE_MM}
          fontFamily={FONT_SPEC[el.font].family}
          fontStyle={FONT_SPEC[el.font].style}
          fill={el.color}
          listening={false}
        />
      ) : (
        <Shape
          listening={false}
          sceneFunc={(ctx) => {
            const def = stickerById(el.stickerId);
            if (def) drawSticker(ctx._context, def, STICKER_BASE_MM, () => groupRef.current?.getLayer()?.batchDraw());
          }}
        />
      )}
    </Group>
  );
}
