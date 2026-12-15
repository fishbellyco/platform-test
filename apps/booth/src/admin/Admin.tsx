import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "../state/store";
import { DEFAULT_TOLERANCE, defaultSettings, hashPin, type PoseTolerance, type Settings } from "../config/settings";
import { captureAspect, cardLayout, formatCardDate, printPixels } from "../config/card";
import { drawFrame, listCameras, openCamera, stopStream } from "../camera/camera";
import { POSES } from "../poses/poses";
import { normaliseReferenceImage, outlineFromLandmarks, resolvePose } from "../poses/customPose";
import { detectImageRobust, loadTracker } from "../vision/handTracker";
import { Logo, PoseOverlay } from "../components/ui";
import { loadCustomStickers, saveCustomStickers } from "../studio/stickers";
import { BRANDS, hasApprovedLogo } from "../brands";
import { StickerThumb } from "../components/Thumbs";
import { clearLog, readLog, readStats, resetStats } from "../lib/log";
import { renderCard, downloadBlob } from "../studio/exportCard";
import { fetchPrinters, runPrint } from "../print/printClient";
import { isPrintActive } from "../state/machine";
import type { Design } from "../studio/design";
import type { BrandTheme } from "../brands/types";

type Section = "brand" | "camera" | "poses" | "timing" | "printer" | "card" | "library" | "general" | "logs";

const SECTIONS: [Section, string][] = [
  ["brand", "Partner brand"],
  ["camera", "Camera"],
  ["poses", "Poses & detection"],
  ["timing", "Timing"],
  ["printer", "Printer"],
  ["card", "Card"],
  ["library", "Frames & stickers"],
  ["general", "Sound, branding, PIN"],
  ["logs", "Session, logs & stats"],
];

export function Admin() {
  const { setAdminOpen } = useStore();
  const [section, setSection] = useState<Section>("brand");
  return (
    <div className="fixed inset-0 z-[55] flex bg-cream text-ink" data-testid="admin" style={{ userSelect: "text" }}>
      <nav className="flex w-64 flex-col gap-1 border-r-4 border-ink bg-ink p-3 text-cream">
        <div className="display mb-3 text-xl">Booth admin</div>
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`rounded-lg px-3 py-2 text-left font-bold ${section === id ? "bg-butter text-ink" : "hover:bg-white/10"}`}
            data-testid={`admin-${id}`}
          >
            {label}
          </button>
        ))}
        <div className="flex-1" />
        <button className="rounded-lg bg-cherry px-3 py-3 font-black uppercase" onClick={() => setAdminOpen(false)} data-testid="admin-close">
          Exit admin
        </button>
      </nav>
      <main className="flex-1 overflow-y-auto p-8" style={{ touchAction: "pan-y" }}>
        {section === "brand" && <BrandSection />}
        {section === "camera" && <CameraSection />}
        {section === "poses" && <PosesSection />}
        {section === "timing" && <TimingSection />}
        {section === "printer" && <PrinterSection />}
        {section === "card" && <CardSection />}
        {section === "library" && <LibrarySection />}
        {section === "general" && <GeneralSection />}
        {section === "logs" && <LogsSection />}
      </main>
    </div>
  );
}

// ---------- form helpers ----------

function H({ children }: { children: ReactNode }) {
  return <h2 className="display mb-4 mt-2 text-3xl">{children}</h2>;
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-4 border-b border-ink/10 py-3">
      <span className="w-72 shrink-0">
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-sm opacity-60">{hint}</span>}
      </span>
      <span className="flex flex-1 items-center gap-3">{children}</span>
    </label>
  );
}

function Num({ value, onChange, min, max, step = 1, unit, testId }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string; testId?: string }) {
  return (
    <>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-64 accent-cherry" />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-24 rounded-lg border-2 border-ink px-2 py-1"
        data-testid={testId}
      />
      {unit && <span className="text-sm opacity-70">{unit}</span>}
    </>
  );
}

function Toggle({ value, onChange, testId }: { value: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-6 w-6 accent-cherry" data-testid={testId} />;
}

const btn = "rounded-xl border-[3px] border-ink bg-butter px-4 py-2 font-black uppercase disabled:opacity-40";

function useSet() {
  const { updateSettings } = useStore();
  return <K extends keyof Settings>(k: K, patch: Partial<Settings[K]>) =>
    updateSettings((s) => ({ ...s, [k]: { ...(s[k] as object), ...patch } }) as Settings);
}

// ---------- sections ----------

function CameraSection() {
  const { settings, layout, brand } = useStore();
  const set = useSet();
  const cam = settings.camera;
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState("");
  const [poseId, setPoseId] = useState(POSES[0].id);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const aspect = captureAspect(layout, brand.photoAspect);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let alive = true;
    setErr(null);
    openCamera(cam)
      .then(async (s) => {
        if (!alive) return stopStream(s);
        stream = s;
        video.current!.srcObject = s;
        await video.current!.play().catch(() => undefined);
        setDevices(await listCameras());
        const tr = s.getVideoTracks()[0];
        const st = tr.getSettings();
        setInfo(`${tr.label || "camera"} · ${st.width}×${st.height} @ ${Math.round(st.frameRate ?? 0)}fps`);
        const loop = () => {
          raf = requestAnimationFrame(loop);
          if (canvas.current && video.current) drawFrame(canvas.current.getContext("2d")!, video.current, cam, aspect);
        };
        loop();
      })
      .catch((e) => setErr(String(e?.message ?? e)));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      stopStream(stream);
    };
  }, [cam, aspect]);

  return (
    <div>
      <H>Camera</H>
      <div className="flex gap-8">
        <div className="flex-1">
          <Row label="Camera" hint="External USB cameras appear here once connected">
            <select
              className="rounded-lg border-2 border-ink px-2 py-1"
              value={cam.deviceId ?? ""}
              onChange={(e) => set("camera", { deviceId: e.target.value || null })}
              data-testid="camera-select"
            >
              <option value="">Default camera</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || d.deviceId.slice(0, 10)}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Requested resolution" hint="The camera delivers the closest it supports">
            <select
              className="rounded-lg border-2 border-ink px-2 py-1"
              value={`${cam.width}x${cam.height}`}
              onChange={(e) => {
                const [w, h] = e.target.value.split("x").map(Number);
                set("camera", { width: w, height: h });
              }}
            >
              {["3840x2160", "2560x1440", "1920x1080", "1280x720"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Row>
          <Row label="Rotation" hint="Overhead cameras are often mounted upside down">
            <select className="rounded-lg border-2 border-ink px-2 py-1" value={cam.rotation} onChange={(e) => set("camera", { rotation: Number(e.target.value) as Settings["camera"]["rotation"] })}>
              {[0, 90, 180, 270].map((r) => (
                <option key={r} value={r}>
                  {r}°
                </option>
              ))}
            </select>
          </Row>
          <Row label="Mirror image" hint="Preview and photo are always mirrored the same way">
            <Toggle value={cam.mirror} onChange={(v) => set("camera", { mirror: v })} testId="camera-mirror" />
          </Row>
          <Row label="Zoom (crop)">
            <Num value={cam.zoom} min={1} max={3} step={0.05} onChange={(v) => set("camera", { zoom: v })} />
          </Row>
          <Row label="Pan horizontal">
            <Num value={cam.offsetX} min={-1} max={1} step={0.02} onChange={(v) => set("camera", { offsetX: v })} />
          </Row>
          <Row label="Pan vertical">
            <Num value={cam.offsetY} min={-1} max={1} step={0.02} onChange={(v) => set("camera", { offsetY: v })} />
          </Row>
          <Row label="Calibration overlay" hint="Lay a hand on the table and line the frame up">
            <select className="rounded-lg border-2 border-ink px-2 py-1" value={poseId} onChange={(e) => setPoseId(e.target.value)}>
              {POSES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Row>
          <div className="mt-3 text-sm opacity-70">{info}</div>
          {err && <div className="mt-3 rounded-lg bg-cherry p-3 font-bold text-cream">Camera error: {err}</div>}
        </div>
        <div className="relative w-[420px] self-start overflow-hidden rounded-2xl border-4 border-ink bg-black" style={{ aspectRatio: aspect }}>
          <video ref={video} className="hidden" muted playsInline />
          <canvas ref={canvas} width={840} height={Math.round(840 / aspect)} className="h-full w-full" />
          <PoseOverlay pose={resolvePose(poseId, settings)} aspect={aspect} mirrored={false} colors={settings.overlay} animate={false} lineWidth={5} />
        </div>
      </div>
    </div>
  );
}

function PosesSection() {
  const { settings, updateSettings } = useStore();
  const set = useSet();
  const d = settings.detection;
  const o = settings.overlay;
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const setTol = (id: string, k: keyof PoseTolerance, v: number) =>
    updateSettings((s) => ({ ...s, poses: { ...s.poses, [id]: { ...s.poses[id], tolerance: { ...s.poses[id]?.tolerance, [k]: v } } } }));
  const setPose = (id: string, patch: Settings["poses"][string]) =>
    updateSettings((s) => ({ ...s, poses: { ...s.poses, [id]: { ...s.poses[id], ...patch } } }));

  const uploadReference = async (id: string, file: File) => {
    const pose = POSES.find((p) => p.id === id)!;
    setBusy(id);
    setMsg(null);
    try {
      const { dataUrl, canvas } = await normaliseReferenceImage(file);
      const tracker = await loadTracker({ minDetectionConfidence: 0.3, minPresenceConfidence: 0.3, minTrackingConfidence: 0.3 });
      const need = pose.hands === "one" ? 1 : 2;
      const hands = await detectImageRobust(tracker, canvas, need);
      if (hands.length !== need) throw new Error(`Found ${hands.length} hand(s) in the photo; this pose needs ${need}.`);
      setPose(id, { custom: { image: dataUrl, landmarks: hands, outline: outlineFromLandmarks(hands) } });
      setMsg(`${pose.name}: new reference saved; landmarks and outline regenerated.`);
    } catch (e) {
      setMsg(`${pose.name}: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <H>Hand detection</H>
      <Row label="Detection sensitivity" hint="Lower finds hands more easily but may see false hands">
        <Num value={d.minDetectionConfidence} min={0.1} max={0.9} step={0.05} onChange={(v) => set("detection", { minDetectionConfidence: v, minPresenceConfidence: v })} />
      </Row>
      <Row label="Tracking confidence">
        <Num value={d.minTrackingConfidence} min={0.1} max={0.9} step={0.05} onChange={(v) => set("detection", { minTrackingConfidence: v })} />
      </Row>
      <Row label="Forgiveness" hint="Multiplies every pose tolerance (1 = default, higher = easier)">
        <Num value={d.forgiveness} min={0.4} max={3} step={0.05} onChange={(v) => set("detection", { forgiveness: v })} testId="forgiveness" />
      </Row>
      <Row label="Hold still for" hint="Matched and steady time before the countdown">
        <Num value={d.holdMs} min={200} max={3000} step={50} unit="ms" onChange={(v) => set("detection", { holdMs: v })} />
      </Row>
      <Row label="Stability" hint="Allowed wobble, in palm sizes">
        <Num value={d.stability} min={0.03} max={0.4} step={0.01} onChange={(v) => set("detection", { stability: v })} />
      </Row>
      <Row label="Countdown cancel threshold" hint="Countdown stops if hands drift this far beyond tolerance">
        <Num value={d.cancelFactor} min={1} max={4} step={0.1} unit="× tolerance" onChange={(v) => set("detection", { cancelFactor: v })} />
      </Row>
      <Row label="Manual snap fallback after">
        <Num value={d.manualFallbackAfterSec} min={3} max={60} unit="s" onChange={(v) => set("detection", { manualFallbackAfterSec: v })} />
      </Row>

      <H>Dotted-line overlays</H>
      <Row label="Outline colour">
        <input type="color" value={o.color} onChange={(e) => set("overlay", { color: e.target.value })} />
      </Row>
      <Row label="Almost-there colour">
        <input type="color" value={o.nearColor} onChange={(e) => set("overlay", { nearColor: e.target.value })} />
      </Row>
      <Row label="Matched colour">
        <input type="color" value={o.matchColor} onChange={(e) => set("overlay", { matchColor: e.target.value })} />
      </Row>
      <Row label="Opacity">
        <Num value={o.opacity} min={0.2} max={1} step={0.05} onChange={(v) => set("overlay", { opacity: v })} />
      </Row>
      <Row label="Dot size">
        <Num value={o.lineWidth} min={3} max={16} onChange={(v) => set("overlay", { lineWidth: v })} />
      </Row>

      <H>Poses</H>
      {msg && <div className="mb-3 rounded-lg bg-butter p-3 font-bold">{msg}</div>}
      <div className="grid grid-cols-2 gap-6">
        {POSES.map((base) => {
          const p = resolvePose(base.id, settings);
          const ov = settings.poses[p.id];
          const tol = { ...p.tolerance, ...ov?.tolerance };
          return (
            <div key={p.id} className="rounded-2xl border-[3px] border-ink p-4">
              <div className="mb-2 flex items-center gap-3">
                <b className="flex-1">
                  {p.hands === "one" ? "One hand" : "Two hands"} {p.number} · {p.name}
                </b>
                <label className="flex items-center gap-2 text-sm">
                  <Toggle value={ov?.enabled !== false} onChange={(v) => setPose(p.id, { enabled: v })} /> shown
                </label>
              </div>
              <div className="relative mb-2 overflow-hidden rounded-xl" style={{ aspectRatio: 1.25 }}>
                <img src={p.image} alt="" className="h-full w-full object-cover" />
                <PoseOverlay pose={p} aspect={1.25} mirrored={false} colors={settings.overlay} animate={false} lineWidth={4} />
              </div>
              <div className="mb-2 flex flex-wrap gap-2">
                <label className={btn + " cursor-pointer text-xs"}>
                  {busy === p.id ? "Analysing…" : "Replace reference photo"}
                  <input type="file" accept="image/*" className="hidden" disabled={!!busy} onChange={(e) => e.target.files?.[0] && uploadReference(p.id, e.target.files[0])} />
                </label>
                {ov?.custom && (
                  <button className={btn + " bg-cream text-xs"} onClick={() => setPose(p.id, { custom: undefined })}>
                    Restore original
                  </button>
                )}
                {ov?.tolerance && (
                  <button className={btn + " bg-cream text-xs"} onClick={() => setPose(p.id, { tolerance: undefined })}>
                    Reset tolerances
                  </button>
                )}
              </div>
              {(Object.keys(DEFAULT_TOLERANCE) as (keyof PoseTolerance)[]).map((k) => (
                <div key={k} className="flex items-center gap-2 text-sm">
                  <span className="w-28 capitalize">{k.replace("Deg", " (°)")}</span>
                  <input
                    type="range"
                    className="flex-1 accent-cobalt"
                    min={k.endsWith("Deg") ? 5 : 0.05}
                    max={k.endsWith("Deg") ? 90 : 2}
                    step={k.endsWith("Deg") ? 1 : 0.01}
                    value={tol[k]}
                    onChange={(e) => setTol(p.id, k, Number(e.target.value))}
                  />
                  <span className="w-12 text-right tabular-nums">{tol[k]}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimingSection() {
  const { settings } = useStore();
  const set = useSet();
  const t = settings.timing;
  return (
    <div>
      <H>Timing</H>
      <Row label="Countdown">
        <Num value={t.countdownSec} min={1} max={10} unit="s" onChange={(v) => set("timing", { countdownSec: v })} />
      </Row>
      <Row label="Maximum retakes" hint="After the first photo">
        <Num value={t.maxRetakes} min={0} max={10} onChange={(v) => set("timing", { maxRetakes: v })} testId="max-retakes" />
      </Row>
      <Row label="Personalisation time">
        <Num value={t.studioSec} min={30} max={1800} step={10} unit="s" onChange={(v) => set("timing", { studioSec: v })} testId="studio-sec" />
      </Row>
      <Row label="Warning before time runs out">
        <Num value={t.warningSec} min={5} max={120} unit="s" onChange={(v) => set("timing", { warningSec: v })} />
      </Row>
      <Row label="Inactivity timeout" hint="On selection, camera, review and preview screens">
        <Num value={t.idleSec} min={15} max={600} unit="s" onChange={(v) => set("timing", { idleSec: v })} />
      </Row>
      <Row label="Inactivity warning shown for">
        <Num value={t.idleWarningSec} min={5} max={60} unit="s" onChange={(v) => set("timing", { idleWarningSec: v })} />
      </Row>
      <Row label="Completion screen resets after">
        <Num value={t.doneResetSec} min={5} max={120} unit="s" onChange={(v) => set("timing", { doneResetSec: v })} />
      </Row>
    </div>
  );
}

function testDesign(b: BrandTheme): Design {
  const f = b.frames.find((x) => x.id === b.defaultFrame) ?? b.frames[0];
  const st = b.stickers[0]?.id ?? "star";
  return {
    frameId: f.id,
    frameColors: f.defaults,
    photos: ["/poses/double-take.jpg"],
    elements: [
      { id: "t1", kind: "text", text: "TEST PRINT", font: "sans", color: b.cssVars["--c-accent"] ?? "#e8112d", x: 27, y: 66, rotation: 0, scale: 1 },
      { id: "t2", kind: "sticker", stickerId: st, x: 8, y: 8, rotation: 0, scale: 0.5 },
      { id: "t3", kind: "sticker", stickerId: st, x: 46, y: 78, rotation: 0, scale: 0.5 },
    ],
  };
}

function PrinterSection() {
  const { settings, layout, devMode, dev, brand } = useStore();
  const set = useSet();
  const p = settings.printer;
  const [printers, setPrinters] = useState<string[]>([]);
  const [status, setStatus] = useState<string>("");

  const loadPrinters = () =>
    fetchPrinters(p.serviceUrl)
      .then((r) => {
        setPrinters(r.printers);
        setStatus(`Print service OK · ${r.printers.length} printer(s)${r.default ? ` · default ${r.default}` : ""}`);
      })
      .catch((e) => setStatus(`Print service unreachable: ${e.message}`));

  const testPrint = async () => {
    setStatus("Rendering test card…");
    try {
      const image = await renderCard(testDesign(brand), layout, { date: formatCardDate(new Date()), cardId: "TEST-PRINT" }, p.format);
      const outcome = await runPrint({
        printer: p,
        card: settings.card,
        jobKey: `TEST-${Date.now()}`,
        attempt: 1,
        image,
        simulate: devMode && dev.printOutcome !== "real" ? dev.printOutcome : null,
        onStatus: (s, id) => setStatus(`${s}${id ? ` (job ${id})` : ""}…`),
      });
      setStatus(
        outcome === "printed"
          ? "Printer confirmed the test print ✓"
          : outcome === "simulated"
            ? "DEV SIMULATION: nothing was printed"
            : "Sent. This mode cannot confirm the physical print: check the printer.",
      );
    } catch (e) {
      setStatus(`Test print failed: ${(e as Error).message}`);
    }
  };

  return (
    <div>
      <H>Printer</H>
      <Row label="Printing mode">
        <select className="rounded-lg border-2 border-ink px-2 py-1" value={p.mode} onChange={(e) => set("printer", { mode: e.target.value as Settings["printer"]["mode"] })} data-testid="print-mode">
          <option value="service">Local print service (automatic, confirmed)</option>
          <option value="browser">System print dialog (staff confirm)</option>
          <option value="download">Export image file only (staff confirm)</option>
        </select>
      </Row>
      {p.mode === "service" && (
        <>
          <Row label="Print service URL" hint="Blank = same machine that serves the booth (pnpm kiosk)">
            <input className="w-96 rounded-lg border-2 border-ink px-2 py-1" value={p.serviceUrl} placeholder="http://127.0.0.1:4545" onChange={(e) => set("printer", { serviceUrl: e.target.value })} />
            <button className={btn} onClick={loadPrinters}>
              Check
            </button>
          </Row>
          <Row label="Printer">
            <select className="rounded-lg border-2 border-ink px-2 py-1" value={p.printerName} onChange={(e) => set("printer", { printerName: e.target.value })}>
              <option value="">System default</option>
              {[...new Set([...printers, p.printerName].filter(Boolean))].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Row>
          <Row label="Media name" hint="CUPS media option, e.g. Custom.54x85.6mm (blank = card size)">
            <input className="w-96 rounded-lg border-2 border-ink px-2 py-1" value={p.media} onChange={(e) => set("printer", { media: e.target.value })} />
          </Row>
          <Row label="Job confirmation timeout">
            <Num value={p.jobTimeoutSec} min={20} max={600} unit="s" onChange={(v) => set("printer", { jobTimeoutSec: v })} />
          </Row>
        </>
      )}
      <Row label="Image format">
        <select className="rounded-lg border-2 border-ink px-2 py-1" value={p.format} onChange={(e) => set("printer", { format: e.target.value as "png" | "jpeg" })}>
          <option value="png">PNG (lossless)</option>
          <option value="jpeg">JPEG</option>
        </select>
      </Row>
      <Row label="Retry after failure needs staff PIN">
        <Toggle value={p.retryRequiresPin} onChange={(v) => set("printer", { retryRequiresPin: v })} />
      </Row>
      <div className="mt-4 flex gap-3">
        <button className={btn} onClick={testPrint} data-testid="test-print">
          Test print
        </button>
        <button
          className={btn + " bg-cream"}
          onClick={async () => {
            const r = await renderCard(testDesign(brand), layout, { date: formatCardDate(new Date()), cardId: "TEST-PRINT" }, p.format);
            downloadBlob(r.blob, `fishbelly-test-${r.width}x${r.height}.${p.format === "png" ? "png" : "jpg"}`);
          }}
        >
          Download test image
        </button>
      </div>
      {status && <div className="mt-3 rounded-lg bg-blush p-3 font-bold" data-testid="printer-status">{status}</div>}
    </div>
  );
}

function CardSection() {
  const { settings } = useStore();
  const set = useSet();
  const c = settings.card;
  const px = printPixels(cardLayout(c));
  return (
    <div>
      <H>Card</H>
      <Row label="Width">
        <Num value={c.widthMm} min={25} max={150} step={0.1} unit="mm" onChange={(v) => set("card", { widthMm: v })} />
      </Row>
      <Row label="Height">
        <Num value={c.heightMm} min={25} max={200} step={0.1} unit="mm" onChange={(v) => set("card", { heightMm: v })} />
      </Row>
      <Row label="Resolution">
        <Num value={c.dpi} min={150} max={1200} step={10} unit="dpi" onChange={(v) => set("card", { dpi: v })} />
      </Row>
      <Row label="Bleed" hint="Artwork extends this far beyond the trim">
        <Num value={c.bleedMm} min={0} max={5} step={0.1} unit="mm" onChange={(v) => set("card", { bleedMm: v })} />
      </Row>
      <Row label="Safe margin" hint="Shown as a dashed guide in the editor">
        <Num value={c.safeMm} min={0} max={10} step={0.1} unit="mm" onChange={(v) => set("card", { safeMm: v })} />
      </Row>
      <Row label="Corner radius">
        <Num value={c.cornerMm} min={0} max={10} step={0.1} unit="mm" onChange={(v) => set("card", { cornerMm: v })} />
      </Row>
      <div className="mt-4 rounded-lg bg-blush p-3 font-bold" data-testid="card-pixels">
        Print image: {px.width} × {px.height} px with bleed ({px.trimWidth} × {px.trimHeight} px trimmed) · aspect {(c.widthMm / c.heightMm).toFixed(3)}
      </div>
    </div>
  );
}

function LibrarySection() {
  const { settings, brand } = useStore();
  const set = useSet();
  const lib = settings.library;
  const [custom, setCustom] = useState(loadCustomStickers);
  const toggle = (list: string[], id: string, on: boolean) => (on ? list.filter((x) => x !== id) : [...list, id]);

  const upload = async (f: File) => {
    const url = URL.createObjectURL(f);
    const img = await new Promise<HTMLImageElement>((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.src = url;
    });
    const k = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    const raw = JSON.parse(localStorage.getItem("fishbelly.booth.customStickers.v1") ?? "[]");
    raw.push({ id: `custom-${Date.now()}`, name: f.name.replace(/\.[^.]+$/, ""), image: c.toDataURL("image/png"), h: (100 * c.height) / c.width });
    saveCustomStickers(raw);
    setCustom(loadCustomStickers());
  };

  return (
    <div>
      <H>Frames</H>
      <div className="grid grid-cols-4 gap-2">
        {brand.frames.map((f) => (
          <label key={f.id} className="flex items-center gap-2 rounded-lg border-2 border-ink/20 p-2">
            <Toggle value={!lib.disabledFrames.includes(f.id)} onChange={(on) => set("library", { disabledFrames: toggle(lib.disabledFrames, f.id, on) })} />
            {f.name}
          </label>
        ))}
      </div>
      <H>Stickers</H>
      <div className="grid grid-cols-6 gap-2">
        {[...brand.stickers, ...custom].map((s) => (
          <label key={s.id} className="flex flex-col items-center gap-1 rounded-lg border-2 border-ink/20 p-2 text-xs">
            <StickerThumb def={s} size={56} />
            <span className="flex items-center gap-1">
              <Toggle value={!lib.disabledStickers.includes(s.id)} onChange={(on) => set("library", { disabledStickers: toggle(lib.disabledStickers, s.id, on) })} />
              {s.name}
            </span>
            {s.custom && (
              <button
                className="text-cherry underline"
                onClick={(e) => {
                  e.preventDefault();
                  const raw = JSON.parse(localStorage.getItem("fishbelly.booth.customStickers.v1") ?? "[]") as { id: string }[];
                  saveCustomStickers(raw.filter((r) => r.id !== s.id) as never);
                  setCustom(loadCustomStickers());
                }}
              >
                remove
              </button>
            )}
          </label>
        ))}
      </div>
      <label className={btn + " mt-4 inline-block cursor-pointer"}>
        Add sticker (PNG with transparency)
        <input type="file" accept="image/png,image/webp,image/svg+xml" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
    </div>
  );
}

function GeneralSection() {
  const { settings, updateSettings } = useStore();
  const set = useSet();
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div>
      <H>Sound</H>
      <Row label="Sounds on">
        <Toggle value={settings.sound.enabled} onChange={(v) => set("sound", { enabled: v })} />
      </Row>
      <Row label="Volume">
        <Num value={settings.sound.volume} min={0} max={1} step={0.05} onChange={(v) => set("sound", { volume: v })} />
      </Row>
      <H>Salon branding</H>
      <Row label="Salon name">
        <input className="w-96 rounded-lg border-2 border-ink px-2 py-1" maxLength={24} value={settings.branding.salonName} onChange={(e) => set("branding", { salonName: e.target.value })} />
      </Row>
      <Row label="Print salon name on cards">
        <Toggle value={settings.branding.showSalonName} onChange={(v) => set("branding", { showSalonName: v })} />
      </Row>
      <H>Staff PIN</H>
      <Row label="New PIN" hint="4–8 digits">
        <input className="w-40 rounded-lg border-2 border-ink px-2 py-1" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))} />
        <button
          className={btn}
          disabled={pin.length < 4}
          onClick={() => {
            updateSettings((s) => ({ ...s, adminPinHash: hashPin(pin) }));
            setPin("");
            setMsg("PIN changed.");
          }}
        >
          Save PIN
        </button>
        {msg && <span className="font-bold">{msg}</span>}
      </Row>
      <H>Development mode</H>
      <Row label="Development mode" hint="Shows test controls (camera upload, simulations). Never leave on for customers.">
        <Toggle value={settings.devMode} onChange={(v) => updateSettings((s) => ({ ...s, devMode: v }))} testId="dev-mode" />
      </Row>
      <H>Kiosk</H>
      <div className="flex gap-3">
        <button className={btn} onClick={() => document.documentElement.requestFullscreen?.()}>
          Enter full screen
        </button>
        <button
          className={btn + " bg-cream"}
          onClick={() => {
            if (confirm("Restore every setting to its default?")) updateSettings(() => ({ ...defaultSettings(), adminPinHash: settings.adminPinHash }));
          }}
        >
          Restore default settings
        </button>
      </div>
    </div>
  );
}

function LogsSection() {
  const { state, dispatch } = useStore();
  const [log, setLog] = useState(readLog);
  const [stats, setStats] = useState(readStats);
  const printing = isPrintActive(state.session);
  return (
    <div>
      <H>Session</H>
      <div className="flex items-center gap-4">
        <span>
          Current: <b>{state.stage}</b>
          {state.session ? ` · card ${state.session.cardId}` : ""}
        </span>
        <button
          className={btn}
          disabled={!state.session}
          onClick={() => {
            if (printing && !confirm("A print job is in progress. Reset anyway?")) return;
            dispatch({ type: "RESET", force: true });
            setStats(readStats());
          }}
          data-testid="admin-reset-session"
        >
          Reset session now
        </button>
      </div>
      <H>Anonymous statistics</H>
      <div className="grid max-w-3xl grid-cols-3 gap-3" data-testid="stats">
        {(
          [
            ["Sessions started", stats.sessionsStarted],
            ["Sessions completed", stats.sessionsCompleted],
            ["Sessions abandoned", stats.sessionsAbandoned],
            ["Photos taken", stats.photosTaken],
            ["Successful prints", stats.printsSucceeded],
            ["Failed prints", stats.printsFailed],
          ] as [string, number][]
        ).map(([k, v]) => (
          <div key={k} className="rounded-xl border-[3px] border-ink bg-white p-3">
            <div className="text-sm opacity-60">{k}</div>
            <div className="display text-3xl">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-sm opacity-70">
        since {new Date(stats.since).toLocaleString()}
        <button className="underline" onClick={() => (resetStats(), setStats(readStats()))}>
          reset counts
        </button>
      </div>
      <H>Error log</H>
      <div className="mb-2 flex gap-3">
        <button className={btn + " bg-cream"} onClick={() => setLog(readLog())}>
          Refresh
        </button>
        <button className={btn + " bg-cream"} onClick={() => (clearLog(), setLog([]))}>
          Clear
        </button>
      </div>
      <div className="max-h-[50vh] overflow-y-auto rounded-xl border-2 border-ink bg-white font-mono text-xs" data-testid="error-log">
        {log.length === 0 && <div className="p-3 opacity-60">No entries.</div>}
        {[...log].reverse().map((e, i) => (
          <div key={i} className={`border-b border-ink/10 px-3 py-1 ${e.level === "error" ? "text-cherry" : ""}`}>
            {new Date(e.at).toLocaleString()} · {e.level} · {e.source} · {e.message}
          </div>
        ))}
      </div>
    </div>
  );
}

function BrandSection() {
  const { settings, updateSettings, brand } = useStore();
  const set = useSet();
  const approved = hasApprovedLogo(brand);
  return (
    <div data-testid="admin-brand-section">
      <H>Partner brand</H>
      <Row label="Active brand" hint="Colours, type, copy, frames, stickers and print branding">
        <select
          className="rounded-lg border-2 border-ink px-2 py-1"
          value={brand.id}
          onChange={(e) => updateSettings((s) => ({ ...s, brandId: e.target.value }))}
          data-testid="brand-select"
        >
          {BRANDS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {b.status === "provisional" ? " (provisional)" : ""}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Logo">
        <div className="flex items-center gap-6">
          <div className="rounded-lg bg-white p-3">
            <Logo size="text-lg" />
          </div>
          <div className="rounded-lg bg-[#1C1B19] p-3">
            <Logo size="text-lg" variant="light" />
          </div>
          <span className={`font-bold ${approved ? "text-olive" : "text-error"}`} data-testid="logo-status">
            {approved ? "Approved logo installed" : "Placeholder: approved logo files not supplied"}
          </span>
        </div>
      </Row>
      <Row
        label="Print with placeholder logo"
        hint="Off: real prints are blocked until the approved logo is installed (dev simulations still work). Turn on only for internal test prints."
      >
        <Toggle value={settings.printer.allowPlaceholderBranding} onChange={(v) => set("printer", { allowPlaceholderBranding: v })} testId="allow-placeholder" />
      </Row>
      <Row label="Brand colours for the pose outline" hint="Off: use the outline colours from Camera">
        <Toggle value={settings.overlay.brandColors} onChange={(v) => set("overlay", { brandColors: v })} testId="overlay-brand-colours" />
      </Row>
      <H>Missing or unapproved brand assets</H>
      {brand.missingAssets.length ? (
        <ul className="list-disc space-y-1 pl-6" data-testid="missing-assets">
          {brand.missingAssets.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      ) : (
        <p>None. Everything for this brand has been supplied and approved.</p>
      )}
      <p className="mt-4 max-w-3xl text-sm opacity-70">
        To install the approved logo: put the files in <code>public/brands/{brand.id}/</code>, set their paths in the brand's theme file and mark them approved.
        See apps/booth/README.md, "Partner themes".
      </p>
    </div>
  );
}
