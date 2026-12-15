import { useState } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { resolvePose } from "../poses/customPose";
import { renderCard, downloadBlob } from "../studio/exportCard";
import { formatCardDate } from "../config/card";
import { PoseLab } from "./PoseLab";

/** Development-only test controls. Clearly marked; never rendered in customer mode. */
export function DevPanel() {
  const { state, dispatch, dev, setDev, layout, settings } = useStore();
  const [open, setOpen] = useState(false);
  const [lab, setLab] = useState(false);
  const s = state.session;
  const design = currentDesign(s);

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = src;
    });

  const useReference = async () => {
    const pose = s?.poseId ? resolvePose(s.poseId, settings) : null;
    if (!pose) return;
    // the reference photo letterboxed into the capture frame, like a real overhead shot
    const img = await loadImage(pose.image);
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 1200;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f6c9d8";
    ctx.fillRect(0, 0, c.width, c.height);
    const h = (c.width * img.naturalHeight) / img.naturalWidth;
    ctx.drawImage(img, 0, (c.height - h) / 2, c.width, h);
    setDev({ cameraImage: await loadImage(c.toDataURL("image/jpeg", 0.92)) });
  };

  const exportCard = async (format: "png" | "jpeg") => {
    if (!design || !s) return;
    const r = await renderCard(design, layout, { date: formatCardDate(new Date(s.startedAt)), cardId: s.cardId }, format);
    downloadBlob(r.blob, `${s.cardId}-${r.width}x${r.height}.${format === "png" ? "png" : "jpg"}`);
  };

  const btn = "rounded-lg border-2 border-ink bg-cream px-2 py-1 text-xs font-bold disabled:opacity-40";
  return (
    <>
      <div className="fixed bottom-3 right-3 z-50 w-[300px] overflow-hidden rounded-xl border-[3px] border-ink bg-white text-ink shadow-xl" data-testid="dev-panel">
        <button
          onClick={() => setOpen((o) => !o)}
          className="block w-full bg-[repeating-linear-gradient(45deg,#ffe98a,#ffe98a_12px,#1b0f14_12px,#1b0f14_24px)] py-1.5"
          data-testid="dev-toggle"
        >
          <span className="rounded bg-cream px-2 text-xs font-black">DEVELOPMENT MODE · simulations</span>
        </button>
        {open && (
          <div className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto p-3 text-xs">
            <div className="font-mono">stage: {state.stage} · retakes {s?.retakesUsed ?? 0}/{settings.timing.maxRetakes}</div>
            <fieldset className="flex flex-wrap gap-1 border-t pt-2">
              <legend className="font-black">Camera</legend>
              <label className={btn}>
                Upload photo as camera
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  data-testid="dev-upload"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setDev({ cameraImage: await loadImage(URL.createObjectURL(f)) });
                  }}
                />
              </label>
              <button className={btn} disabled={!s?.poseId} onClick={useReference} data-testid="dev-use-reference">
                Pose photo as camera
              </button>
              <button className={btn} disabled={!dev.cameraImage} onClick={() => setDev({ cameraImage: null })}>
                Real camera
              </button>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={dev.forceMatch} onChange={(e) => setDev({ forceMatch: e.target.checked })} data-testid="dev-force-match" /> Force pose match
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={dev.showLandmarks} onChange={(e) => setDev({ showLandmarks: e.target.checked })} data-testid="dev-landmarks" /> Show landmarks
              </label>
              <button className={btn} disabled={state.stage !== "camera"} onClick={() => window.dispatchEvent(new Event("dev-capture"))} data-testid="dev-capture">
                Complete countdown now
              </button>
              <button className={btn} onClick={() => setLab(true)} data-testid="dev-pose-lab">
                Pose overlay + detection lab
              </button>
            </fieldset>
            <fieldset className="flex flex-wrap gap-1 border-t pt-2">
              <legend className="font-black">Timer</legend>
              {[35, 5].map((sec) => (
                <button
                  key={sec}
                  className={btn}
                  disabled={state.stage !== "studio" && state.stage !== "preview"}
                  onClick={() => dispatch({ type: "DEV_SET_DEADLINE", deadline: Date.now() + sec * 1000 })}
                  data-testid={`dev-timer-${sec}`}
                >
                  {sec}s left
                </button>
              ))}
            </fieldset>
            <fieldset className="flex flex-wrap gap-1 border-t pt-2">
              <legend className="font-black">Printer</legend>
              {(["real", "fail", "succeed"] as const).map((o) => (
                <label key={o} className="flex items-center gap-1">
                  <input type="radio" checked={dev.printOutcome === o} onChange={() => setDev({ printOutcome: o })} data-testid={`dev-print-${o}`} />
                  {o === "real" ? "Configured printer" : o === "fail" ? "Simulate failure" : "Simulate success (no print)"}
                </label>
              ))}
            </fieldset>
            <fieldset className="flex flex-wrap gap-1 border-t pt-2">
              <legend className="font-black">Export</legend>
              <button className={btn} disabled={!design} onClick={() => exportCard("png")} data-testid="dev-export-png">
                Print-ready PNG
              </button>
              <button className={btn} disabled={!design} onClick={() => exportCard("jpeg")} data-testid="dev-export-jpeg">
                Print-ready JPEG
              </button>
            </fieldset>
          </div>
        )}
      </div>
      {lab && <PoseLab onClose={() => setLab(false)} />}
    </>
  );
}
