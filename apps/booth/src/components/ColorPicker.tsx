import { useState } from "react";
import { activeBrand } from "../brands";

function hsvToHex(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`;
}

function hexToHsv(hex: string): [number, number, number] {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h * 60) + 360) % 360, max ? d / max : 0, max];
}

/** Swatches plus a full touch-friendly hue / saturation-brightness picker. */
export function ColorPicker({ value, onChange, onCommit }: { value: string; onChange: (hex: string) => void; onCommit?: () => void }) {
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value));
  const [open, setOpen] = useState(false);

  const drag = (fn: (x: number, y: number) => void) => (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent | React.PointerEvent) => {
      const r = el.getBoundingClientRect();
      fn(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)));
    };
    move(e);
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      onCommit?.();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };

  const set = (h: number, s: number, v: number) => {
    setHsv([h, s, v]);
    onChange(hsvToHex(h, s, v));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {activeBrand().swatches.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setHsv(hexToHsv(c));
              onChange(c);
              onCommit?.();
            }}
            className={`h-[clamp(32px,4.6vh,44px)] w-[clamp(32px,4.6vh,44px)] rounded-full border-[length:var(--chip-border)] ${value.toLowerCase() === c.toLowerCase() ? "scale-110 border-cobalt ring-4 ring-cobalt/30" : "border-ink"}`}
            style={{ background: c }}
            aria-label={c}
            data-testid={`swatch-${c.slice(1)}`}
          />
        ))}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="h-[clamp(32px,4.6vh,44px)] rounded-full border-[length:var(--chip-border)] border-ink px-3 text-sm font-black uppercase"
          style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}
          data-testid="custom-colour"
        >
          <span className="rounded-full bg-cream px-2">any</span>
        </button>
      </div>
      {open && (
        <div className="flex gap-3">
          <div
            className="relative h-36 flex-1 touch-none rounded-2xl border-[3px] border-ink"
            style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hsvToHex(hsv[0], 1, 1)})` }}
            onPointerDown={drag((x, y) => set(hsv[0], x, 1 - y))}
          >
            <div
              className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow"
              style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, background: value }}
            />
          </div>
          <div
            className="relative h-36 w-12 touch-none rounded-2xl border-[3px] border-ink"
            style={{ background: "linear-gradient(to bottom, red, yellow, lime, cyan, blue, magenta, red)" }}
            onPointerDown={drag((_x, y) => set(y * 360, hsv[1] || 1, hsv[2] || 1))}
          >
            <div className="pointer-events-none absolute left-1/2 h-3 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white" style={{ top: `${(hsv[0] / 360) * 100}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
