import { useEffect, useRef, useState } from "react";

/** Wall-clock "now", re-rendering every `ms`. Timers are derived from deadlines, not decremented. */
export function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Calls `fn` once when `cond` first becomes true (resets when it goes false). */
export function useOnce(cond: boolean, fn: () => void) {
  const fired = useRef(false);
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    if (cond && !fired.current) {
      fired.current = true;
      cb.current();
    }
    if (!cond) fired.current = false;
  }, [cond]);
}

export function formatClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function randomId() {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => n.toString(36)).join("");
}

export type Viewport = {
  w: number;
  h: number;
  /** a phone or tablet held upright (any portrait window under 1000px): screens stack vertically */
  compact: boolean;
  /** a phone on its side: too short for any layout, so we ask for it to be turned upright */
  phoneLandscape: boolean;
};

function readViewport(): Viewport {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return { w, h, compact: h >= w && w < 1000, phoneLandscape: h < 500 && w > h };
}

/** Window size, live. Kiosk screens keep the landscape layout; phones get the compact one. */
export function useViewport(): Viewport {
  const [vp, setVp] = useState(readViewport);
  useEffect(() => {
    const on = () => setVp(readViewport());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return vp;
}

/** A phone or small tablet (touch first, small screen), as opposed to the booth's touchscreen. */
export function isHandheld() {
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return coarse && Math.min(screen.width, screen.height) < 600;
}
