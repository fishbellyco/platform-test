import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore, registerPhoto } from "../state/store";
import { referenceHandsInFrame, type PoseDef, type Pt } from "../poses/poses";
import { resolvePose } from "../poses/customPose";
import { captureAspect } from "../config/card";
import { CameraError, captureFrame, drawFrame, openCamera, stopStream, type FrameSource } from "../camera/camera";
import { DETECTION_PADS, detectVideo, HAND_EDGES, loadTracker, padFrame, unpad } from "../vision/handTracker";
import { matchPose, palmCenters, FEEDBACK_TEXT, type MatchResult, type Feedback } from "../vision/poseMatch";
import { AutoCapture, type AutoCaptureState } from "../vision/autoCapture";
import { BackButton, BigButton, ChipButton, PoseOverlay, Burst, Logo, Progress, TextButton, type OverlayState } from "../components/ui";
import { sfx } from "../lib/sound";
import { log } from "../lib/log";
import { isHandheld, randomId, useViewport } from "../lib/hooks";
import type { Settings } from "../config/settings";
import type { HandLandmarker } from "@mediapipe/tasks-vision";

type CamStatus = { kind: "starting" } | { kind: "live" } | { kind: "error"; error: CameraError["kind"] | "disconnected" };

export function effectiveTolerance(p: PoseDef, s: Settings) {
  return { ...p.tolerance, ...(s.poses[p.id]?.tolerance ?? {}) };
}

/** Fired whenever the booth sees the customer, so the inactivity timer doesn't reset them mid-pose. */
export const markActivity = () => window.dispatchEvent(new Event("booth-activity"));

const DETECT_SIZE = 480;
const DETECT_INTERVAL = 60;

export function CameraScreen() {
  const { state, dispatch, settings, layout, dev, devMode, brand } = useStore();
  const copy = brand.copy.camera;
  const calm = brand.motion === "calm";
  const session = state.session!;
  const pose = useMemo(() => resolvePose(session.poseId!, settings), [session.poseId, settings.poses]); // eslint-disable-line react-hooks/exhaustive-deps
  const aspect = captureAspect(layout, brand.photoAspect);
  // A phone's back camera is never mirrored (it faces away from the customer).
  const [rearCamera, setRearCamera] = useState(false);
  const cam = useMemo(() => (rearCamera ? { ...settings.camera, mirror: false } : settings.camera), [settings.camera, rearCamera]);
  const det = settings.detection;
  const finalShot = settings.timing.maxRetakes > 0 && session.retakesUsed === settings.timing.maxRetakes;

  const videoRef = useRef<HTMLVideoElement>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<HandLandmarker | null>(null);
  const acRef = useRef<AutoCapture | null>(null);
  const capturingRef = useRef(false);
  const mirroredRef = useRef(session.mirrored);
  const mirrorLockRef = useRef(false);

  const [camStatus, setCamStatus] = useState<CamStatus>({ kind: "starting" });
  const [trackerStatus, setTrackerStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [feedback, setFeedback] = useState<Feedback | "cancelled" | null>(null);
  const [overlay, setOverlay] = useState<OverlayState>("idle");
  const [ac, setAc] = useState<AutoCaptureState | null>(null);
  const [mirrored, setMirroredState] = useState(session.mirrored);
  const [flash, setFlash] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [debug, setDebug] = useState<{ match: MatchResult | null; hands: number }>({ match: null, hands: 0 });
  const [retry, setRetry] = useState(0);

  const setMirrored = useCallback(
    (m: boolean, lock = false) => {
      if (lock) mirrorLockRef.current = true;
      if (mirroredRef.current === m) return;
      mirroredRef.current = m;
      setMirroredState(m);
      dispatch({ type: "SET_MIRRORED", mirrored: m });
    },
    [dispatch],
  );

  // ---- camera lifecycle ----
  useEffect(() => {
    if (dev.cameraImage) {
      setCamStatus({ kind: "live" });
      return;
    }
    let cancelled = false;
    setCamStatus({ kind: "starting" });
    // phones: the back camera, at a resolution a phone can process smoothly
    const handheld = isHandheld();
    openCamera(handheld ? { ...cam, width: Math.min(cam.width, 1920), height: Math.min(cam.height, 1080) } : cam, handheld ? "environment" : undefined)
      .then(async (stream) => {
        if (cancelled) return stopStream(stream);
        streamRef.current = stream;
        const v = videoRef.current!;
        v.srcObject = stream;
        setRearCamera(stream.getVideoTracks()[0]?.getSettings?.().facingMode === "environment");
        await v.play().catch(() => undefined);
        stream.getVideoTracks()[0]?.addEventListener("ended", () => {
          log("error", "camera", "camera disconnected");
          setCamStatus({ kind: "error", error: "disconnected" });
        });
        setCamStatus({ kind: "live" });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        log("error", "camera", e);
        setCamStatus({ kind: "error", error: e instanceof CameraError ? e.kind : "unknown" });
      });
    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cam.deviceId, cam.width, cam.height, dev.cameraImage, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // auto-retry when a camera is plugged back in
  useEffect(() => {
    if (camStatus.kind !== "error") return;
    const onChange = () => setRetry((r) => r + 1);
    navigator.mediaDevices?.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", onChange);
  }, [camStatus.kind]);

  // ---- tracker ----
  useEffect(() => {
    let alive = true;
    loadTracker({
      minDetectionConfidence: det.minDetectionConfidence,
      minPresenceConfidence: det.minPresenceConfidence,
      minTrackingConfidence: det.minTrackingConfidence,
    })
      .then((t) => {
        if (!alive) return;
        trackerRef.current = t;
        setTrackerStatus("ready");
      })
      .catch(() => alive && setTrackerStatus("failed"));
    return () => {
      alive = false;
    };
  }, [det.minDetectionConfidence, det.minPresenceConfidence, det.minTrackingConfidence]);

  useEffect(() => {
    acRef.current = new AutoCapture({
      holdMs: det.holdMs,
      stability: det.stability,
      countdownMs: settings.timing.countdownSec * 1000,
      cancelFactor: det.cancelFactor,
      cancelGraceMs: 300,
    });
  }, [det.holdMs, det.stability, det.cancelFactor, settings.timing.countdownSec]);

  // manual fallback becomes prominent after a while (or straight away if tracking failed)
  useEffect(() => {
    if (trackerStatus === "failed") return setShowManual(true);
    const id = setTimeout(() => setShowManual(true), det.manualFallbackAfterSec * 1000);
    return () => clearTimeout(id);
  }, [trackerStatus, det.manualFallbackAfterSec]);

  const source = useCallback((): FrameSource | null => {
    if (dev.cameraImage) return dev.cameraImage;
    const v = videoRef.current;
    return v && v.readyState >= 2 ? v : null;
  }, [dev.cameraImage]);

  const capture = useCallback(async () => {
    if (capturingRef.current) return;
    capturingRef.current = true;
    const src = source();
    try {
      if (!src) throw new Error("no frame");
      const shot = await captureFrame(src, cam, aspect);
      sfx.shutter();
      setFlash(true);
      const url = registerPhoto(shot.blob);
      setTimeout(() => {
        dispatch({ type: "PHOTO_TAKEN", photo: { id: randomId(), url, width: shot.width, height: shot.height, takenAt: Date.now() } });
      }, 650);
    } catch (e) {
      log("error", "capture", e);
      capturingRef.current = false;
      acRef.current?.reset();
      setFeedback("cancelled");
    }
  }, [source, cam, aspect, dispatch]);

  // ---- render + detection loop ----
  useEffect(() => {
    let raf = 0;
    let lastDetect = 0;
    let busy = false;
    let lastSecond: number | null = null;
    const detCanvas = document.createElement("canvas");
    detCanvas.width = DETECT_SIZE;
    detCanvas.height = Math.round(DETECT_SIZE / aspect);
    const detCtx = detCanvas.getContext("2d", { willReadFrequently: false })!;
    const padCanvas = document.createElement("canvas");
    // keep one padding while hands are tracked; cycle through paddings while none are found
    let padIdx = 0;
    let misses = 0;

    const evaluate = (hands: Pt[][], now: number) => {
      const tol = effectiveTolerance(pose, settings);
      const opts = { aspect, forgiveness: det.forgiveness };
      let mirror = mirroredRef.current;
      let match = matchPose(hands, referenceHandsInFrame(pose, aspect, mirror), tol, opts);
      if (pose.mirrorable && !mirrorLockRef.current && hands.length === 1) {
        const other = matchPose(hands, referenceHandsInFrame(pose, aspect, !mirror), tol, opts);
        // switch to the other hand only when it is clearly the better fit
        const cost = (m: MatchResult) => m.hands.reduce((s, e) => s + e.shape + e.angle, 0);
        if (other.hands.length && match.hands.length && cost(other) < cost(match) * 0.7) {
          mirror = !mirror;
          match = other;
          setMirrored(mirror);
        }
      }
      if (dev.forceMatch) match = { ...match, status: "match", feedback: "hold", worst: 0, score: 1 };
      if (hands.length) markActivity();
      const a = acRef.current!;
      const prevPhase = a.state.phase;
      const st = a.update({ t: now, match, palms: palmCenters(hands, aspect) });
      if (st.phase === "countdown" && st.secondsLeft !== lastSecond) {
        lastSecond = st.secondsLeft;
        sfx.tick();
      }
      if (st.phase !== "countdown") lastSecond = null;
      if (prevPhase === "countdown" && st.phase === "positioning") {
        setFeedback("cancelled");
        sfx.error();
      } else if (st.phase === "positioning") {
        setFeedback(match.feedback);
      }
      setOverlay(match.status === "match" ? "match" : match.feedback === "almost" ? "near" : "idle");
      setAc({ ...st });
      if (devMode) setDebug({ match, hands: hands.length });
      if (st.phase === "capture") void capture();
      return match;
    };

    const drawDebug = (hands: Pt[][]) => {
      const c = debugRef.current;
      if (!c) return;
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, c.width, c.height);
      if (!dev.showLandmarks) return;
      const draw = (hs: Pt[][], color: string) => {
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 3;
        for (const h of hs) {
          for (const [a, b] of HAND_EDGES) {
            ctx.beginPath();
            ctx.moveTo(h[a][0] * c.width, h[a][1] * c.height);
            ctx.lineTo(h[b][0] * c.width, h[b][1] * c.height);
            ctx.stroke();
          }
        }
      };
      draw(referenceHandsInFrame(pose, aspect, mirroredRef.current), "rgba(35,64,255,0.6)");
      draw(hands, "#32e0a0");
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const src = source();
      const view = viewRef.current;
      if (!src || !view || capturingRef.current) return;
      const ctx = view.getContext("2d")!;
      drawFrame(ctx, src, cam, aspect);
      const now = performance.now();
      if (busy || now - lastDetect < DETECT_INTERVAL) return;
      lastDetect = now;
      const tracker = trackerRef.current;
      if (!tracker) {
        // no detector: manual countdown still has to tick and fire
        if (acRef.current?.state.phase === "countdown") evaluate([], now);
        return;
      }
      busy = true;
      drawFrame(detCtx, src, cam, aspect);
      const geom = padFrame(detCanvas, DETECTION_PADS[padIdx], padCanvas);
      detectVideo(tracker, padCanvas, now)
        .then((raw) => {
          const hands = unpad(raw, geom);
          // a pose short of hands counts as a miss too, more patiently while some are tracked
          if (hands.length >= (pose.hands === "two" ? 2 : 1)) misses = 0;
          else if (++misses >= (hands.length ? 8 : 2)) {
            misses = 0;
            padIdx = (padIdx + 1) % DETECTION_PADS.length;
          }
          evaluate(hands, performance.now());
          drawDebug(hands);
        })
        .catch((e) => log("warn", "tracker", e))
        .finally(() => {
          busy = false;
        });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [pose, aspect, cam, settings, det.forgiveness, dev.forceMatch, dev.showLandmarks, devMode, source, capture, setMirrored]);

  // development: "simulate countdown completion" captures immediately
  useEffect(() => {
    if (!devMode) return;
    const on = () => void capture();
    window.addEventListener("dev-capture", on);
    return () => window.removeEventListener("dev-capture", on);
  }, [devMode, capture]);

  const manualSnap = () => {
    sfx.go();
    acRef.current?.forceCountdown(performance.now());
    setAc(acRef.current ? { ...acRef.current.state } : null);
  };

  const viewW = 1080;
  const viewH = Math.round(viewW / aspect);
  const counting = ac?.phase === "countdown" || ac?.phase === "capture";
  const msg =
    trackerStatus === "failed"
      ? copy.noDetector
      : counting
        ? FEEDBACK_TEXT.hold
        : feedback === "cancelled"
          ? copy.cancelled
          : feedback
            ? FEEDBACK_TEXT[feedback]
            : trackerStatus === "loading"
              ? copy.warming
              : FEEDBACK_TEXT[pose.hands === "one" ? "show-one" : "show-two"];
  const overlayColors = settings.overlay.brandColors ? { ...settings.overlay, ...brand.overlay } : settings.overlay;
  const statusTone = counting || overlay === "match" ? "match" : overlay === "near" ? "near" : "idle";
  const toneColor = statusTone === "match" ? overlayColors.matchColor : statusTone === "near" ? overlayColors.nearColor : overlayColors.color;
  const back = { label: session.photos.length ? copy.myPhotos : copy.changePose, onClick: () => dispatch({ type: "BACK" }) };
  const vp = useViewport();
  const compact = vp.compact;
  // phones: the view spans the width and leaves room below for the pose guide and the snap button
  const phoneBoxW = Math.min(vp.w * 0.94, vp.h * 0.6 * aspect);

  const stage = (
    <div
      className={`relative max-w-full overflow-hidden bg-black ${compact ? "" : "h-[96vh]"} ${calm ? "rounded-[3px]" : "rounded-[32px] border-[5px] border-cream"}`}
      style={compact ? { width: phoneBoxW, aspectRatio: aspect } : { aspectRatio: aspect }}
    >
      <canvas ref={viewRef} width={viewW} height={viewH} className="absolute inset-0 h-full w-full" data-testid="camera-view" />
      <canvas ref={debugRef} width={viewW} height={viewH} className="pointer-events-none absolute inset-0 h-full w-full" />
      {camStatus.kind === "live" && (
        <PoseOverlay
          pose={pose}
          aspect={aspect}
          mirrored={mirrored}
          state={counting ? "match" : overlay}
          colors={overlayColors}
          opacity={settings.overlay.opacity}
          lineWidth={settings.overlay.lineWidth}
        />
      )}
      {camStatus.kind !== "live" && <CameraProblem status={camStatus} onRetry={() => setRetry((r) => r + 1)} />}
      {counting && ac?.secondsLeft ? (
        <div key={ac.secondsLeft} className="count-pop absolute inset-0 flex items-center justify-center" data-testid="countdown">
          {calm ? (
            <span className="display text-[min(30vh,40vw)] leading-none text-on-dark [text-shadow:0_4px_40px_rgba(0,0,0,0.35)]">{ac.secondsLeft}</span>
          ) : (
            <span className="display text-[34vh] text-butter [text-shadow:0_10px_0_#1b0f14]">{ac.secondsLeft}</span>
          )}
        </div>
      ) : null}
      {calm ? (
        <div
          className="absolute left-1/2 top-[2.4vh] flex max-w-[92%] -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-[2px] bg-dark/70 px-5 py-2.5 text-[max(13px,1.8vh)] tracking-[0.04em] text-on-dark backdrop-blur-sm"
          data-testid="feedback"
        >
          <span className="h-2 w-2 rounded-full transition-colors duration-500" style={{ background: toneColor }} />
          {msg}
        </div>
      ) : (
        <div
          className={`absolute left-1/2 top-5 -translate-x-1/2 rounded-full border-4 border-ink px-8 py-3 text-[2.4vh] font-black uppercase tracking-wide shadow-[0_6px_0_#1b0f14] transition-colors ${
            statusTone === "match" ? "bg-mint text-ink" : statusTone === "near" ? "bg-butter text-ink" : "bg-cream text-ink"
          }`}
          data-testid="feedback"
        >
          {msg}
        </div>
      )}
      {flash && <div className="flash absolute inset-0 bg-white" />}
    </div>
  );

  if (compact)
    return (
      <div className={`screen-in safe-pad flex h-full flex-col items-center gap-[1.6vh] px-[3vw] ${calm ? "bg-dark text-on-dark" : "bg-ink text-cream"}`} data-testid="camera">
        <video ref={videoRef} className="hidden" playsInline muted />
        <div className="flex w-full items-center justify-between px-[2vw]">
          <TextButton onClick={back.onClick} testId="back" ariaLabel={back.label} className="min-w-12 text-left text-[18px] tracking-normal">
            ←
          </TextButton>
          <Progress step="camera" />
        </div>
        {finalShot && (
          <div className="eyebrow text-[11px] text-blush" data-testid="final-shot">
            {brand.copy.review.lastShot}
          </div>
        )}
        <div className="flex min-h-0 flex-1 items-center justify-center">{stage}</div>
        <div className="flex w-full items-center gap-3 px-[2vw]">
          <div className="h-[9vh] shrink-0 overflow-hidden" style={{ aspectRatio: 1.25 }}>
            <img src={pose.image} alt="" className="h-full w-full object-cover opacity-90" style={{ transform: mirrored ? "scaleX(-1)" : undefined }} draggable={false} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="display text-[16px] leading-tight">{copy.title}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="eyebrow text-[10px] opacity-60">{pose.number}</span>
              <span className="text-[13px] opacity-80">{pose.name}</span>
            </div>
          </div>
          {pose.mirrorable && (
            <TextButton onClick={() => setMirrored(!mirrored, true)} testId="switch-hand" ariaLabel={copy.otherHand} className="shrink-0 text-[20px] tracking-normal">
              ⇆
            </TextButton>
          )}
        </div>
        <BigButton
          color={calm ? (showManual ? "light" : "secondary") : showManual ? "cherry" : "cream"}
          className={`w-full py-[1.8vh] !text-[14px] ${calm && !showManual ? "!border-on-dark/50 !text-on-dark" : ""}`}
          onClick={manualSnap}
          disabled={counting || camStatus.kind !== "live"}
          testId="manual-snap"
        >
          {showManual ? copy.snapNow : copy.snap}
        </BigButton>
      </div>
    );

  return (
    <div className={`screen-in flex h-full ${calm ? "bg-dark text-on-dark" : "bg-ink text-cream"}`} data-testid="camera">
      <video ref={videoRef} className="hidden" playsInline muted />
      <div className="flex h-full flex-1 items-center justify-center p-[2vh]">
        {stage}
      </div>
      <aside className={`flex w-[30vw] flex-col py-[3vh] pr-[2.5vw] ${calm ? "gap-[2.2vh]" : "gap-[2.4vh]"}`}>
        {calm ? (
          <div className="flex items-center justify-between">
            <TextButton onClick={back.onClick} testId="back">
              ←&nbsp;&nbsp;{back.label}
            </TextButton>
            <Progress step="camera" />
          </div>
        ) : (
          <BackButton onClick={back.onClick} label={back.label} />
        )}
        {finalShot &&
          (calm ? (
            <div className="border-l-2 border-blush py-1 pl-4" data-testid="final-shot">
              <div className="eyebrow text-[max(10px,1.2vh)] text-blush">Final shot</div>
              <div className="display mt-1 text-[2.8vh]">{brand.copy.review.lastShot}</div>
            </div>
          ) : (
            <div className="wiggle rounded-3xl border-4 border-ink bg-cherry px-5 py-4 text-center text-cream" data-testid="final-shot">
              <div className="display text-[3.2vh]">One last shot!</div>
              <div className="editorial text-[2.6vh]">Make it count.</div>
            </div>
          ))}
        {calm ? (
          <div>
            <h2 className="display text-[min(4.4vh,2.6vw)] leading-[1.1]">{copy.title}</h2>
            <p className="mt-[1.2vh] text-[max(13px,1.7vh)] leading-relaxed opacity-70">{copy.subtitle}</p>
          </div>
        ) : (
          <h2 className="display text-[5vh] leading-[0.95]">
            Match your hands
            <br />
            <span className="editorial normal-case text-bubblegum">to the outline.</span>
          </h2>
        )}
        <div className={calm ? "" : "relative overflow-hidden rounded-3xl border-4 border-cream"} style={calm ? undefined : { aspectRatio: 1.25 }}>
          {calm ? (
            <>
              <div className="overflow-hidden" style={{ aspectRatio: 1.25 }}>
                <img src={pose.image} alt="" className="h-full w-full object-cover opacity-90" style={{ transform: mirrored ? "scaleX(-1)" : undefined }} draggable={false} />
              </div>
              <div className="mt-[1vh] flex items-baseline gap-3">
                <span className="eyebrow text-[max(10px,1.1vh)] opacity-60">{pose.number}</span>
                <span className="display text-[2.4vh]">{pose.name}</span>
              </div>
            </>
          ) : (
            <>
              <img src={pose.image} alt="" className="h-full w-full object-cover" style={{ transform: mirrored ? "scaleX(-1)" : undefined }} draggable={false} />
              <Burst label={pose.number} className="absolute left-2 top-2 h-[8vh] w-[8vh] text-ink" />
              <span className="editorial absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[3px] border-ink bg-cream px-4 py-1 text-[2.6vh] text-ink">
                {pose.name}
              </span>
            </>
          )}
        </div>
        {pose.mirrorable &&
          (calm ? (
            <TextButton onClick={() => setMirrored(!mirrored, true)} testId="switch-hand" className="self-start border-b border-on-dark/40 pb-1">
              ⇆&nbsp;&nbsp;{copy.otherHand}
            </TextButton>
          ) : (
            <ChipButton color="butter" onClick={() => setMirrored(!mirrored, true)} testId="switch-hand" className="self-start">
              {copy.otherHand}
            </ChipButton>
          ))}
        <div className="flex-1" />
        {devMode && debug.match && (
          <div className="rounded-xl border-2 border-dashed border-butter p-2 font-mono text-[1.4vh] text-butter" data-testid="dev-metrics">
            DEV · hands {debug.hands} · {debug.match.status} · worst {Number.isFinite(debug.match.worst) ? debug.match.worst.toFixed(2) : "∞"} · score{" "}
            {debug.match.score.toFixed(2)} · {mirrored ? "mirrored" : "as photo"}
            {debug.match.hands.map((h, i) => (
              <div key={i}>
                pos {h.position.toFixed(2)} size {h.scale.toFixed(2)} ang {h.angle.toFixed(2)} spread {h.spread.toFixed(2)} shape {h.shape.toFixed(2)}
              </div>
            ))}
          </div>
        )}
        <BigButton
          color={calm ? (showManual ? "light" : "secondary") : showManual ? "cherry" : "cream"}
          className={`${calm && !showManual ? "!border-on-dark/50 !text-on-dark" : ""} ${showManual ? "py-5 text-[3.6vh]" : "py-3 text-[2.4vh] opacity-80"} ${calm ? "!text-[max(13px,1.8vh)]" : ""}`}
          onClick={manualSnap}
          disabled={counting || camStatus.kind !== "live"}
          testId="manual-snap"
        >
          {showManual ? copy.snapNow : copy.snap}
        </BigButton>
        {calm && <Logo size="text-[max(11px,1.4vh)]" variant="light" className="justify-center opacity-70" />}
      </aside>
    </div>
  );
}

function CameraProblem({ status, onRetry }: { status: CamStatus; onRetry: () => void }) {
  const { brand } = useStore();
  const copy = brand.copy.camera;
  const calm = brand.motion === "calm";
  if (status.kind === "starting")
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <span className={`display text-[4vh] ${calm ? "text-on-dark opacity-80" : "animate-pulse text-cream"}`}>{copy.warming}</span>
      </div>
    );
  const err = status.kind === "error" ? status.error : "unknown";
  const text: Record<string, string> = {
    permission: "The booth needs permission to use the camera.",
    "not-found": "We can't find the camera.",
    "in-use": "The camera is busy right now.",
    disconnected: "The camera was disconnected.",
    unsupported: "This browser can't use the camera.",
    unknown: "The camera is having a moment.",
  };
  return (
    <div className={`absolute inset-0 flex flex-col items-center justify-center gap-6 p-10 text-center ${calm ? "bg-dark text-on-dark" : "bg-ink"}`} data-testid="camera-error">
      <span className={`display text-[5vh] ${calm ? "" : "text-bubblegum"}`}>{copy.cameraTrouble}</span>
      <span className="text-[2.6vh]">{text[err] ?? text.unknown}</span>
      <span className="text-[2vh] opacity-70">{copy.askTeam}</span>
      <BigButton color={calm ? "light" : "butter"} onClick={onRetry} testId="camera-retry" className={calm ? "!text-[max(13px,1.8vh)]" : ""}>
        {copy.tryAgain}
      </BigButton>
    </div>
  );
}
