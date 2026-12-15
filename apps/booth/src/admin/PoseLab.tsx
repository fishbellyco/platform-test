import { useState } from "react";
import { POSES, referenceHandsInFrame, type PoseDef, type Pt } from "../poses/poses";
import { resolvePose } from "../poses/customPose";
import { PoseOverlay } from "../components/ui";
import { useStore } from "../state/store";
import { detectImageRobust, HAND_EDGES, loadTracker } from "../vision/handTracker";
import { matchPose } from "../vision/poseMatch";
import { effectiveTolerance } from "../screens/Camera";

interface Result {
  hands: Pt[][];
  status: string;
  score: number;
}

/** Shows all eight overlays on their references and runs real hand detection against them. */
export function PoseLab({ onClose }: { onClose: () => void }) {
  const { settings } = useStore();
  const [mirrored, setMirrored] = useState(false);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [busy, setBusy] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ url: string; rows: { pose: string; status: string; score: number }[] } | null>(null);
  const aspect = 1;
  const poses = POSES.map((p) => resolvePose(p.id, settings));

  const letterbox = async (src: string, flip: boolean) => {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
    const c = document.createElement("canvas");
    c.width = c.height = 800;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f6c9d8";
    ctx.fillRect(0, 0, 800, 800);
    const h = (800 * img.naturalHeight) / img.naturalWidth;
    if (flip) {
      ctx.translate(800, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, 0, (800 - h) / 2, 800, h);
    return c;
  };

  const tracker = () =>
    loadTracker({
      minDetectionConfidence: settings.detection.minDetectionConfidence,
      minPresenceConfidence: settings.detection.minPresenceConfidence,
      minTrackingConfidence: settings.detection.minTrackingConfidence,
    });

  const runAll = async () => {
    setBusy(true);
    const t = await tracker();
    const out: Record<string, Result> = {};
    for (const p of poses) {
      const hands = await detectImageRobust(t, await letterbox(p.image, mirrored), p.hands === "one" ? 1 : 2);
      const m = matchPose(hands, referenceHandsInFrame(p, aspect, mirrored), effectiveTolerance(p, settings), {
        aspect,
        forgiveness: settings.detection.forgiveness,
      });
      out[p.id] = { hands, status: m.status, score: m.score };
    }
    setResults(out);
    setBusy(false);
  };

  const testUpload = async (file: File) => {
    setBusy(true);
    const url = URL.createObjectURL(file);
    const t = await tracker();
    const hands = await detectImageRobust(t, await letterbox(url, false));
    const rows = poses.map((p) => {
      const best = [false, true].map((mir) =>
        matchPose(hands, referenceHandsInFrame(p, aspect, mir), effectiveTolerance(p, settings), { aspect, forgiveness: settings.detection.forgiveness }),
      );
      const m = best[0].score >= best[1].score ? best[0] : best[1];
      return { pose: p.name, status: `${hands.length} hand(s) · ${m.status}`, score: m.score };
    });
    setUploadResult({ url, rows });
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-ink/90 p-6 text-cream" data-testid="pose-lab">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="rounded bg-butter px-2 py-1 text-sm font-black text-ink">DEV · Pose lab</span>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={mirrored} onChange={(e) => setMirrored(e.target.checked)} /> Mirrored (other hand)
        </label>
        <button className="rounded-lg bg-cherry px-3 py-1 font-bold disabled:opacity-50" onClick={runAll} disabled={busy} data-testid="lab-run">
          {busy ? "Detecting…" : "Detect hands on all references"}
        </button>
        <label className="cursor-pointer rounded-lg bg-cobalt px-3 py-1 font-bold">
          Test an uploaded photo
          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && testUpload(e.target.files[0])} />
        </label>
        <button className="ml-auto rounded-lg bg-cream px-3 py-1 font-bold text-ink" onClick={onClose}>
          Close
        </button>
      </div>
      {uploadResult && (
        <div className="mb-4 flex gap-4 rounded-xl bg-white/10 p-3 text-sm">
          <img src={uploadResult.url} className="h-40 rounded" alt="" />
          <table>
            <tbody>
              {uploadResult.rows.map((r) => (
                <tr key={r.pose}>
                  <td className="pr-4">{r.pose}</td>
                  <td className="pr-4">{r.status}</td>
                  <td>{r.score.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="grid grid-cols-4 gap-4">
        {poses.map((p) => (
          <LabTile key={p.id} pose={p} mirrored={mirrored} result={results[p.id]} />
        ))}
      </div>
    </div>
  );
}

function LabTile({ pose, mirrored, result }: { pose: PoseDef; mirrored: boolean; result?: Result }) {
  const { settings } = useStore();
  return (
    <div className="flex flex-col gap-1" data-testid={`lab-${pose.id}`}>
      <div className="relative aspect-square overflow-hidden rounded-xl bg-[#f6c9d8]">
        <img
          src={pose.image}
          alt=""
          className="absolute left-0 top-[10%] h-[80%] w-full"
          style={{ transform: mirrored ? "scaleX(-1)" : undefined }}
        />
        <PoseOverlay pose={pose} aspect={1} mirrored={mirrored} colors={settings.overlay} animate={false} lineWidth={5} />
        {result && (
          <svg viewBox="0 0 1 1" className="absolute inset-0 h-full w-full">
            {result.hands.map((h, i) => (
              <g key={i}>
                {HAND_EDGES.map(([a, b]) => (
                  <line key={`${a}-${b}`} x1={h[a][0]} y1={h[a][1]} x2={h[b][0]} y2={h[b][1]} stroke="#32e0a0" strokeWidth={0.006} />
                ))}
              </g>
            ))}
          </svg>
        )}
      </div>
      <div className="text-sm">
        <b>
          {pose.hands === "one" ? "1H" : "2H"} {pose.number} {pose.name}
        </b>
        {result && (
          <span className={`ml-2 rounded px-1 ${result.status === "match" ? "bg-mint text-ink" : "bg-cherry"}`} data-testid={`lab-result-${pose.id}`}>
            {result.hands.length} hands · {result.status} · {result.score.toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}
