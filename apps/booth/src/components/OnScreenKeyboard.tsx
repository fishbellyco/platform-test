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
}: {
  onKey: (s: string) => void;
  onBackspace: () => void;
  onDone?: () => void;
  full: boolean;
}) {
  const [shift, setShift] = useState(false);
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
      className={`chip h-[5.4vh] min-w-0 flex-1 bg-white text-[2.4vh] font-extrabold disabled:opacity-35 ${cls}`}
      data-testid={`key-${k}`}
    >
      {shift ? k.toUpperCase() : k}
    </button>
  );
  return (
    <div className="flex flex-col gap-[0.9vh]" data-testid="osk">
      {ROWS.map((r, i) => (
        <div key={r} className="flex gap-[0.4vw]" style={{ paddingInline: `${i * 1.1}vw` }}>
          {r.split("").map((k) => key(k))}
        </div>
      ))}
      <div className="flex gap-[0.4vw]">{SYMBOLS.map((k) => key(k, "text-[2vh]"))}</div>
      <div className="flex gap-[0.4vw]">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setShift((s) => !s);
          }}
          className={`chip h-[5.4vh] w-[16%] text-[2vh] font-black uppercase ${shift ? "bg-cobalt text-cream" : "bg-butter"}`}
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
          className="chip h-[5.4vh] flex-1 bg-white text-[2vh] font-black uppercase disabled:opacity-35"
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
          className="chip h-[5.4vh] w-[16%] bg-bubblegum text-[2.4vh] font-black"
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
            className="chip h-[5.4vh] w-[16%] bg-ink text-[2vh] font-black uppercase text-cream"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}
