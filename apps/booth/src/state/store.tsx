import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { initialState, reducer, type Action, type AppState } from "./machine";
import { loadSettings, saveSettings, type Settings } from "../config/settings";
import { cardLayout, type CardLayout } from "../config/card";
import { bump, log } from "../lib/log";
import { configureSound } from "../lib/sound";
import { applyBrandToDocument, brandById, setActiveBrand, type BrandTheme } from "../brands";

/**
 * Photos live only in memory as object URLs for the active session.
 * They are revoked when the session ends so the next customer cannot reach them.
 */
const photoUrls = new Set<string>();

export function registerPhoto(blob: Blob): string {
  const url = URL.createObjectURL(blob);
  photoUrls.add(url);
  return url;
}

function clearPhotos() {
  for (const url of photoUrls) URL.revokeObjectURL(url);
  photoUrls.clear();
}

/** Simulation switches for development mode. Never active for customers. */
export interface DevSim {
  /** image used instead of the live camera feed */
  cameraImage: HTMLImageElement | null;
  /** treat the pose as matched regardless of the detector */
  forceMatch: boolean;
  /** draw landmark skeletons and match numbers over the camera */
  showLandmarks: boolean;
  /** next print job outcome */
  printOutcome: "real" | "fail" | "succeed";
}

interface Store {
  state: AppState;
  dispatch: (a: Action) => void;
  settings: Settings;
  updateSettings: (fn: (s: Settings) => Settings) => void;
  layout: CardLayout;
  /** active partner theme */
  brand: BrandTheme;
  devMode: boolean;
  dev: DevSim;
  setDev: (p: Partial<DevSim>) => void;
  adminOpen: boolean;
  setAdminOpen: (v: boolean) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}

const devFromUrl = () =>
  typeof location !== "undefined" &&
  new URLSearchParams(location.search).has("dev") &&
  ["localhost", "127.0.0.1"].includes(location.hostname);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [state, rawDispatch] = useReducer(reducer, initialState);
  const [dev, setDevState] = useState<DevSim>({ cameraImage: null, forceMatch: false, showLandmarks: false, printOutcome: "real" });
  const [adminOpen, setAdminOpen] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => configureSound(settings.sound), [settings.sound]);

  const dispatch = useCallback((a: Action) => {
    const before = stateRef.current;
    const after = reducer(before, a);
    if (after === before) {
      if (a.type === "RESET") log("warn", "session", "reset refused while a print job is active");
      return;
    }
    if (a.type === "START") bump("sessionsStarted");
    if (a.type === "PHOTO_TAKEN") bump("photosTaken");
    if (a.type === "PRINT_SUCCEEDED" && !before.session?.print.simulated) bump("printsSucceeded");
    if (a.type === "PRINT_FAILED") {
      bump("printsFailed");
      log("error", "print", a.error);
    }
    if (a.type === "RESET") {
      if (before.stage === "done") bump("sessionsCompleted");
      else if (before.session) bump("sessionsAbandoned");
      clearPhotos();
    }
    stateRef.current = after;
    rawDispatch(a);
  }, []);

  const updateSettings = useCallback((fn: (s: Settings) => Settings) => {
    setSettings((prev) => {
      const next = fn(structuredClone(prev));
      saveSettings(next);
      return next;
    });
  }, []);

  const setDev = useCallback((p: Partial<DevSim>) => setDevState((d) => ({ ...d, ...p })), []);
  const devMode = settings.devMode || devFromUrl();
  const layout = useMemo(() => cardLayout(settings.card), [settings.card]);
  const brand = useMemo(() => brandById(settings.brandId), [settings.brandId]);
  // renderers read the active theme synchronously, so set it before children render
  setActiveBrand(brand);
  useLayoutEffect(() => applyBrandToDocument(brand), [brand]);

  // Dev simulations never leak into customer mode.
  useEffect(() => {
    if (!devMode) setDevState({ cameraImage: null, forceMatch: false, showLandmarks: false, printOutcome: "real" });
  }, [devMode]);

  const value = useMemo(
    () => ({ state, dispatch, settings, updateSettings, layout, brand, devMode, dev, setDev, adminOpen, setAdminOpen }),
    [state, dispatch, settings, updateSettings, layout, brand, devMode, dev, setDev, adminOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
