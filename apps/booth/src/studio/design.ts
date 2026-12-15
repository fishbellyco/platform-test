// The customer's card design as plain data. The editor, the final preview and the
// print renderer all draw from this one model, so what is approved is what prints.

export const MAX_TEXT_CHARS = 15;

export type FontKey = "serif" | "sans";

interface Base {
  id: string;
  /** centre position on the card, mm */
  x: number;
  y: number;
  rotation: number; // degrees
  scale: number;
}

export interface StickerElement extends Base {
  kind: "sticker";
  stickerId: string;
}

export interface TextElement extends Base {
  kind: "text";
  text: string;
  font: FontKey;
  color: string;
}

export type CardElement = StickerElement | TextElement;

/** Fields any element update may change (text fields are ignored on stickers). */
export type ElementPatch = Partial<Omit<StickerElement, "id" | "kind"> & Omit<TextElement, "id" | "kind">>;

export interface Design {
  frameId: string;
  frameColors: { primary: string; secondary: string };
  /** one entry per photo slot of the card layout (object URL / data URL) */
  photos: (string | null)[];
  /** draw order: first is at the back */
  elements: CardElement[];
}

/** base sticker width (mm) at scale 1 */
export const STICKER_BASE_MM = 13;
/** base text size (mm) at scale 1 */
export const TEXT_BASE_MM = 6;

export const countChars = (s: string) => Array.from(s).length;

/** Enforce the per-text-element character limit (spaces included). */
export function clampText(s: string): string {
  const flat = s.replace(/[\r\n\t]+/g, " ");
  return Array.from(flat).slice(0, MAX_TEXT_CHARS).join("");
}

let seq = 0;
export function newId(prefix = "el"): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function emptyDesign(photo: string | null, frameId: string, colors: Design["frameColors"]): Design {
  return { frameId, frameColors: colors, photos: [photo], elements: [] };
}

export type DesignOp =
  | { op: "add"; element: CardElement }
  | { op: "update"; id: string; patch: ElementPatch }
  | { op: "remove"; id: string }
  | { op: "duplicate"; id: string; newId: string }
  | { op: "forward"; id: string }
  | { op: "backward"; id: string }
  | { op: "frame"; frameId: string; colors?: Design["frameColors"] }
  | { op: "frameColors"; colors: Partial<Design["frameColors"]> }
  | { op: "reset"; frameId: string; colors: Design["frameColors"] };

export function applyOp(d: Design, o: DesignOp): Design {
  switch (o.op) {
    case "add": {
      const el = o.element.kind === "text" ? { ...o.element, text: clampText(o.element.text) } : o.element;
      return { ...d, elements: [...d.elements, el] };
    }
    case "update": {
      return {
        ...d,
        elements: d.elements.map((e) => {
          if (e.id !== o.id) return e;
          const next = { ...e, ...o.patch } as CardElement;
          if (next.kind === "text") next.text = clampText(next.text);
          next.scale = Math.min(8, Math.max(0.2, next.scale));
          return next;
        }),
      };
    }
    case "remove":
      return { ...d, elements: d.elements.filter((e) => e.id !== o.id) };
    case "duplicate": {
      const i = d.elements.findIndex((e) => e.id === o.id);
      if (i < 0) return d;
      const src = d.elements[i];
      const copy = { ...src, id: o.newId, x: src.x + 4, y: src.y + 4 };
      return { ...d, elements: [...d.elements, copy] };
    }
    case "forward":
    case "backward": {
      const i = d.elements.findIndex((e) => e.id === o.id);
      const j = o.op === "forward" ? i + 1 : i - 1;
      if (i < 0 || j < 0 || j >= d.elements.length) return d;
      const els = [...d.elements];
      [els[i], els[j]] = [els[j], els[i]];
      return { ...d, elements: els };
    }
    case "frame":
      return { ...d, frameId: o.frameId, frameColors: o.colors ?? d.frameColors };
    case "frameColors":
      return { ...d, frameColors: { ...d.frameColors, ...o.colors } };
    case "reset":
      return { ...d, elements: [], frameId: o.frameId, frameColors: o.colors };
  }
}

export interface History {
  past: Design[];
  present: Design;
  future: Design[];
}

const HISTORY_LIMIT = 60;

export function startHistory(d: Design): History {
  return { past: [], present: d, future: [] };
}

export function commit(h: History, next: Design): History {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

/** Replace the present without a history entry (used while typing / dragging). */
export function replacePresent(h: History, next: Design): History {
  return { ...h, present: next };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}
