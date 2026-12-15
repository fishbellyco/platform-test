import { useState } from "react";
import { sfx } from "../lib/sound";

const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["!", "?", ".", ",", "'", "&", "♥", "★", "#", "@", "-", ":)"];

/** Touch keyboard for the kiosk (no OS keyboard is available in kiosk mode). */
export function OnScreenKeyboard({
  onKey,
  onBackspace,
  onDone,
  full,
  compact,
}: {
  onKey: (s: string) => void;
  onBackspace: () => void;
  onDone?: () => void;
  full: boolean;
  /** phone-sized keys */
  compact?: boolean;
}) {
  const [shift, setShift] = useState(false);
  const h = compact ? "h-[38px]" : "h-[5.4vh]";
  const gap = compact ? "gap-[3px]" : "gap-[0.4vw]";
  const key = (k: string, cls = "") => (
    <button
      key={k}
      type="button"
      disabled={full}
      onPointerDown={(e) => {
        e.preventDefault();
        sfx.tap();
        onKey(shift ? k.toUpperCase() : k);
        if (shift) setShift(false);
      }}
      className={`chip ${h} min-w-0 flex-1 bg-white px-0 ${compact ? "text-[15px]" : "text-[2.4vh]"} font-extrabold disabled:opacity-35 ${cls}`}
      data-testid={`key-${k}`}
    >
      {shift ? k.toUpperCase() : k}
    </button>
  );
  return (
    <div className={`flex flex-col ${compact ? "gap-[5px]" : "gap-[0.9vh]"}`} data-testid="osk">
      {ROWS.map((r, i) => (
        <div key={r} className={`flex ${gap}`} style={{ paddingInline: compact ? i * 6 : `${i * 1.1}vw` }}>
          {r.split("").map((k) => key(k))}
        </div>
      ))}
      <div className={`flex ${gap}`}>{SYMBOLS.map((k) => key(k, compact ? "!text-[12px]" : "text-[2vh]"))}</div>
      <div className={`flex ${gap}`}>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setShift((s) => !s);
          }}
          className={`chip ${h} w-[16%] ${compact ? "text-[11px]" : "text-[2vh]"} font-black uppercase ${shift ? "bg-cobalt text-cream" : "bg-butter"}`}
          data-testid="key-shift"
        >
          ⇧ ABC
        </button>
        <button
          type="button"
          disabled={full}
          onPointerDown={(e) => {
            e.preventDefault();
            sfx.tap();
            onKey(" ");
          }}
          className={`chip ${h} flex-1 bg-white ${compact ? "text-[12px]" : "text-[2vh]"} font-black uppercase disabled:opacity-35`}
          data-testid="key-space"
        >
          space
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            sfx.tap();
            onBackspace();
          }}
          className={`chip ${h} w-[16%] bg-bubblegum ${compact ? "text-[16px]" : "text-[2.4vh]"} font-black`}
          data-testid="key-backspace"
        >
          ⌫
        </button>
        {onDone && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onDone();
            }}
            className={`chip ${h} w-[16%] bg-ink text-[2vh] font-black uppercase text-cream`}
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}
