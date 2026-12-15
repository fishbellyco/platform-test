// All operator-configurable behaviour lives here. Persisted locally on the kiosk.
// Pure module: no DOM access at import time so it can be unit tested in Node.

export type Rotation = 0 | 90 | 180 | 270;
export type PrintMode = "service" | "browser" | "download";

export interface PoseTolerance {
  /** max palm-centre offset, in palm sizes */
  position: number;
  /** allowed relative size difference (0.35 = ±35%) */
  scale: number;
  /** allowed hand rotation difference, degrees */
  angleDeg: number;
  /** allowed finger-spread difference, degrees */
  spreadDeg: number;
  /** allowed mean landmark distance after normalisation, in palm sizes */
  shape: number;
}

export interface PoseOverride {
  enabled?: boolean;
  tolerance?: Partial<PoseTolerance>;
  /** staff-supplied reference photo with landmarks and outline derived from it */
  custom?: { image: string; landmarks: [number, number][][]; outline: string[] };
}

export interface Settings {
  version: 2;
  adminPinHash: string;
  devMode: boolean;
  /** active partner theme (see src/brands) */
  brandId: string;
  camera: {
    deviceId: string | null;
    width: number;
    height: number;
    rotation: Rotation;
    mirror: boolean;
    /** digital zoom (crop), 1 = full frame */
    zoom: number;
    /** crop pan, -1..1 */
    offsetX: number;
    offsetY: number;
  };
  detection: {
    minDetectionConfidence: number;
    minPresenceConfidence: number;
    minTrackingConfidence: number;
    /** global multiplier on every tolerance; >1 is more forgiving */
    forgiveness: number;
    /** how long hands must stay matched and still before the countdown starts */
    holdMs: number;
    /** max palm-centre wobble (in palm sizes) over the hold window */
    stability: number;
    /** countdown cancels when the worst error exceeds this multiple of the tolerance */
    cancelFactor: number;
    /** show the manual "snap now" button prominently after this many seconds */
    manualFallbackAfterSec: number;
  };
  overlay: {
    /** use the active brand's overlay colours instead of the ones below */
    brandColors: boolean;
    color: string;
    nearColor: string;
    matchColor: string;
    opacity: number;
    lineWidth: number;
  };
  poses: Record<string, PoseOverride>;
  timing: {
    countdownSec: number;
    maxRetakes: number;
    studioSec: number;
    warningSec: number;
    idleSec: number;
    idleWarningSec: number;
    doneResetSec: number;
  };
  printer: {
    mode: PrintMode;
    serviceUrl: string;
    printerName: string;
    media: string;
    format: "png" | "jpeg";
    retryRequiresPin: boolean;
    jobTimeoutSec: number;
    /**
     * Partner themes whose approved logo is missing render a labelled placeholder.
     * Such cards are refused by real printers unless staff allow it (test prints only).
     */
    allowPlaceholderBranding: boolean;
  };
  card: {
    widthMm: number;
    heightMm: number;
    dpi: number;
    bleedMm: number;
    safeMm: number;
    cornerMm: number;
  };
  sound: { enabled: boolean; volume: number };
  branding: { salonName: string; showSalonName: boolean };
  library: { disabledFrames: string[]; disabledStickers: string[] };
}

export const DEFAULT_PIN = "2468";

/** Small, dependency-free string hash (FNV-1a, 32-bit, salted). Good enough for a staff PIN on a kiosk. */
export function hashPin(pin: string): string {
  let h = 0x811c9dc5;
  const s = `fishbelly-booth:${pin}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export const DEFAULT_TOLERANCE: PoseTolerance = {
  position: 0.75,
  scale: 0.4,
  angleDeg: 30,
  spreadDeg: 22,
  shape: 0.5,
};

export function defaultSettings(): Settings {
  return {
    version: 2,
    adminPinHash: hashPin(DEFAULT_PIN),
    devMode: false,
    brandId: "townhouse",
    camera: { deviceId: null, width: 3840, height: 2160, rotation: 0, mirror: true, zoom: 1, offsetX: 0, offsetY: 0 },
    detection: {
      minDetectionConfidence: 0.4,
      minPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
      forgiveness: 1,
      holdMs: 700,
      stability: 0.12,
      cancelFactor: 1.6,
      manualFallbackAfterSec: 12,
    },
    overlay: { brandColors: true, color: "#fff8e7", nearColor: "#ffe98a", matchColor: "#32e0a0", opacity: 0.9, lineWidth: 7 },
    poses: {},
    timing: {
      countdownSec: 3,
      maxRetakes: 4,
      studioSec: 300,
      warningSec: 30,
      idleSec: 60,
      idleWarningSec: 12,
      doneResetSec: 15,
    },
    printer: {
      mode: "browser",
      serviceUrl: "",
      printerName: "",
      media: "",
      format: "png",
      retryRequiresPin: true,
      jobTimeoutSec: 120,
      allowPlaceholderBranding: false,
    },
    card: { widthMm: 54, heightMm: 85.6, dpi: 300, bleedMm: 1.5, safeMm: 3, cornerMm: 3 },
    sound: { enabled: true, volume: 0.6 },
    branding: { salonName: "", showSalonName: false },
    library: { disabledFrames: [], disabledStickers: [] },
  };
}

type Obj = Record<string, unknown>;
function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Deep-merge stored settings over defaults so new fields get sensible values after upgrades. */
export function mergeSettings(base: Settings, stored: unknown): Settings {
  const merge = (a: unknown, b: unknown): unknown => {
    if (!isObj(a) || !isObj(b)) return b === undefined ? a : typeof b === typeof a || a === null ? b : a;
    const out: Obj = { ...a };
    for (const k of Object.keys(b)) out[k] = k in a ? merge(a[k], b[k]) : b[k];
    return out;
  };
  return sanitize(merge(base, stored) as Settings);
}

const clamp = (v: number, lo: number, hi: number, d: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Keep values inside ranges that the app can actually run with. */
export function sanitize(s: Settings): Settings {
  const d = defaultSettings();
  s.timing.countdownSec = Math.round(clamp(s.timing.countdownSec, 1, 10, d.timing.countdownSec));
  s.timing.maxRetakes = Math.round(clamp(s.timing.maxRetakes, 0, 10, d.timing.maxRetakes));
  s.timing.studioSec = Math.round(clamp(s.timing.studioSec, 30, 1800, d.timing.studioSec));
  s.timing.warningSec = Math.round(clamp(s.timing.warningSec, 5, s.timing.studioSec - 1, d.timing.warningSec));
  s.timing.idleSec = Math.round(clamp(s.timing.idleSec, 15, 600, d.timing.idleSec));
  s.timing.idleWarningSec = Math.round(clamp(s.timing.idleWarningSec, 5, 60, d.timing.idleWarningSec));
  s.timing.doneResetSec = Math.round(clamp(s.timing.doneResetSec, 5, 120, d.timing.doneResetSec));
  s.card.widthMm = clamp(s.card.widthMm, 25, 300, d.card.widthMm);
  s.card.heightMm = clamp(s.card.heightMm, 25, 300, d.card.heightMm);
  s.card.dpi = Math.round(clamp(s.card.dpi, 150, 1200, d.card.dpi));
  s.card.bleedMm = clamp(s.card.bleedMm, 0, 10, d.card.bleedMm);
  s.card.safeMm = clamp(s.card.safeMm, 0, 15, d.card.safeMm);
  s.card.cornerMm = clamp(s.card.cornerMm, 0, 15, d.card.cornerMm);
  s.detection.forgiveness = clamp(s.detection.forgiveness, 0.4, 3, 1);
  s.camera.zoom = clamp(s.camera.zoom, 1, 4, 1);
  s.camera.offsetX = clamp(s.camera.offsetX, -1, 1, 0);
  s.camera.offsetY = clamp(s.camera.offsetY, -1, 1, 0);
  if (![0, 90, 180, 270].includes(s.camera.rotation)) s.camera.rotation = 0;
  s.sound.volume = clamp(s.sound.volume, 0, 1, d.sound.volume);
  return s;
}

const KEY = "fishbelly.booth.settings.v1";

export function loadSettings(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): Settings {
  try {
    const raw = storage?.getItem(KEY);
    if (raw) {
      const stored = JSON.parse(raw);
      // v2: the camera is mirrored by default (like a mirror, so hands are easy to line up
      // with the guide); settings saved before then still carry the old default.
      if (stored && typeof stored === "object" && (stored.version ?? 1) < 2) {
        if (stored.camera) delete stored.camera.mirror;
        stored.version = 2;
      }
      return mergeSettings(defaultSettings(), stored);
    }
  } catch {
    /* corrupted settings fall back to defaults */
  }
  return defaultSettings();
}

export function saveSettings(s: Settings, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage) {
  storage?.setItem(KEY, JSON.stringify(s));
}
