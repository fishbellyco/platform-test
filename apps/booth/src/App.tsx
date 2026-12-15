import { useEffect, useRef, useState } from "react";
import { StoreProvider, useStore } from "./state/store";
import { isPrintActive, type Stage } from "./state/machine";
import { Welcome } from "./screens/Welcome";
import { HandSelect } from "./screens/HandSelect";
import { PoseSelect } from "./screens/PoseSelect";
import { CameraScreen } from "./screens/Camera";
import { Review } from "./screens/Review";
import { Studio } from "./screens/Studio";
import { FinalPreview } from "./screens/FinalPreview";
import { Printing } from "./screens/Printing";
import { Done } from "./screens/Done";
import { Admin } from "./admin/Admin";
import { DevPanel } from "./admin/DevPanel";
import { PinPad } from "./components/PinPad";
import { BigButton } from "./components/ui";
import { hashPin } from "./config/settings";
import { useViewport } from "./lib/hooks";

export function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

function Shell() {
  const { state, adminOpen, devMode } = useStore();
  useKioskGuards(state.stage !== "welcome");
  return (
    <div className="relative h-full w-full">
      <Screen stage={state.stage} />
      <InactivityGuard />
      <AdminHotspot />
      {devMode && !adminOpen && <DevPanel />}
      {adminOpen && <Admin />}
      <RotateHint />
    </div>
  );
}

function Screen({ stage }: { stage: Stage }) {
  switch (stage) {
    case "welcome":
      return <Welcome />;
    case "hands":
      return <HandSelect />;
    case "pose":
      return <PoseSelect />;
    case "camera":
      return <CameraScreen />;
    case "review":
      return <Review />;
    case "studio":
      return <Studio />;
    case "preview":
      return <FinalPreview />;
    case "printing":
      return <Printing />;
    case "done":
      return <Done />;
  }
}

/** Phones held sideways are too short for any screen: ask for portrait (the session carries on). */
function RotateHint() {
  const { phoneLandscape } = useViewport();
  const { adminOpen } = useStore();
  if (!phoneLandscape || adminOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-bg px-8 text-center" data-testid="rotate-hint">
      <span className="text-[34px]" aria-hidden>
        ↻
      </span>
      <span className="display text-[22px]">Turn your phone upright</span>
      <span className="text-[13px] text-muted">This experience is designed for portrait.</span>
    </div>
  );
}

/** Stop the browser from wandering off mid-session (back gestures, reloads, zoom, context menus). */
function useKioskGuards(active: boolean) {
  useEffect(() => {
    const noMenu = (e: Event) => e.preventDefault();
    const noZoom = (e: WheelEvent) => e.ctrlKey && e.preventDefault();
    const noGesture = (e: Event) => e.preventDefault();
    const noKeys = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["r", "w", "p", "s", "+", "-", "=", "0"].includes(k)) e.preventDefault();
      if (k === "f5" || (e.altKey && (k === "arrowleft" || k === "arrowright"))) e.preventDefault();
    };
    document.addEventListener("contextmenu", noMenu);
    document.addEventListener("wheel", noZoom, { passive: false });
    document.addEventListener("gesturestart", noGesture);
    document.addEventListener("keydown", noKeys);
    // swallow the browser back button
    history.pushState(null, "", location.href);
    const onPop = () => history.pushState(null, "", location.href);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("contextmenu", noMenu);
      document.removeEventListener("wheel", noZoom);
      document.removeEventListener("gesturestart", noGesture);
      document.removeEventListener("keydown", noKeys);
      window.removeEventListener("popstate", onPop);
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}

/** Stages with their own clock (studio timer, printing, done screen) are not idle-timed. */
const IDLE_STAGES: Stage[] = ["hands", "pose", "camera", "review", "preview"];

function InactivityGuard() {
  const { state, dispatch, settings, adminOpen, brand } = useStore();
  const copy = brand.copy.idle;
  const calm = brand.motion === "calm";
  const [left, setLeft] = useState<number | null>(null);
  const last = useRef(Date.now());
  const watched = IDLE_STAGES.includes(state.stage) && !adminOpen && !isPrintActive(state.session);

  useEffect(() => {
    last.current = Date.now();
    setLeft(null);
  }, [state.stage]);

  useEffect(() => {
    if (!watched) {
      setLeft(null);
      return;
    }
    const poke = () => {
      last.current = Date.now();
      setLeft(null);
    };
    const evs = ["pointerdown", "pointermove", "keydown", "booth-activity"];
    evs.forEach((e) => window.addEventListener(e, poke));
    const id = setInterval(() => {
      const idle = (Date.now() - last.current) / 1000;
      const { idleSec, idleWarningSec } = settings.timing;
      if (idle >= idleSec + idleWarningSec) {
        setLeft(null);
        dispatch({ type: "RESET" });
      } else if (idle >= idleSec) setLeft(Math.ceil(idleSec + idleWarningSec - idle));
      else setLeft(null);
    }, 250);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, poke));
      clearInterval(id);
    };
  }, [watched, settings.timing, dispatch]);

  if (left === null) return null;
  return (
    <div className="screen-in fixed inset-0 z-40 flex items-center justify-center bg-ink/70" data-testid="idle-warning">
      <div
        className={`pop-in flex max-w-[60vw] flex-col items-center gap-6 px-16 py-12 text-center ${calm ? "bg-surface" : "rounded-[40px] border-[5px] border-ink bg-butter"}`}
      >
        <span className="display text-[min(8vh,5vw)]">{copy.title}</span>
        <span className={`editorial text-[3vh] ${calm ? "text-muted" : ""}`}>{copy.body}</span>
        <span className="display text-[6vh] tabular-nums">{left}</span>
        <BigButton color={calm ? "primary" : "cherry"} className={calm ? "py-[2.4vh] text-[max(13px,1.9vh)]" : ""} testId="still-here">
          {copy.stay}
        </BigButton>
      </div>
    </div>
  );
}

/** Hidden staff entry: press and hold the top-left corner for 3 seconds, or Ctrl+Shift+A. */
function AdminHotspot() {
  const { settings, setAdminOpen, adminOpen } = useStore();
  const [asking, setAsking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") setAsking(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (adminOpen) return null;
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <>
      <div
        className="fixed left-0 top-0 z-30 h-20 w-20"
        data-testid="admin-hotspot"
        onPointerDown={() => {
          cancel();
          timer.current = setTimeout(() => setAsking(true), 3000);
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
      />
      {asking && (
        <PinPad
          title="Staff only"
          onCancel={() => setAsking(false)}
          check={(pin) => hashPin(pin) === settings.adminPinHash}
          onSuccess={() => {
            setAsking(false);
            setAdminOpen(true);
          }}
        />
      )}
    </>
  );
}
