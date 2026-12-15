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
