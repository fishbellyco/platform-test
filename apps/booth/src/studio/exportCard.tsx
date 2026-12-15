// Flattens the design into one print-ready image by rendering the very same CardStage
// off-screen at print resolution (bleed included, no editor controls).

import { createRoot } from "react-dom/client";
import type Konva from "konva";
import { createRef } from "react";
import { printPixels, type CardLayout } from "../config/card";
import { CardStage, type CardMeta } from "./CardStage";
import type { Design } from "./design";

export interface ExportResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  mime: string;
}

export function renderCard(
  design: Design,
  layout: CardLayout,
  meta: CardMeta,
  format: "png" | "jpeg" = "png",
  opts: { bleed?: boolean } = {},
): Promise<ExportResult> {
  const withBleed = opts.bleed ?? true;
  const L = withBleed ? layout : { ...layout, bleed: 0 };
  const px = printPixels(L);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;pointer-events:none;opacity:0";
  document.body.appendChild(host);
  const root = createRoot(host);
  const stageRef = createRef<Konva.Stage>();

  return new Promise<ExportResult>((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error("Card render timed out")), 20_000);
    const finish = (err?: Error, res?: ExportResult) => {
      clearTimeout(timeout);
      setTimeout(() => {
        root.unmount();
        host.remove();
      });
      if (err) reject(err);
      else resolve(res!);
    };
    const onReady = async () => {
      try {
        const stage = stageRef.current;
        if (!stage) throw new Error("Stage missing");
        stage.draw();
        const canvas = stage.toCanvas({ pixelRatio: 1 });
        const mime = format === "png" ? "image/png" : "image/jpeg";
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, 0.95));
        if (!blob) throw new Error("Could not encode card image");
        const dataUrl = canvas.toDataURL(mime, 0.95);
        finish(undefined, { blob, dataUrl, width: canvas.width, height: canvas.height, mime });
      } catch (e) {
        finish(e as Error);
      }
    };
    root.render(
      <CardStage
        design={design}
        layout={L}
        meta={meta}
        scale={px.pxPerMm}
        mode={withBleed ? "print" : "view"}
        stageRef={stageRef}
        onReady={onReady}
      />,
    );
  });
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
