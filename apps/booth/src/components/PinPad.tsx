import { useState } from "react";
import { sfx } from "../lib/sound";

export function PinPad({
  title,
  subtitle,
  check,
  onSuccess,
  onCancel,
}: {
  title: string;
  subtitle?: string;
  check: (pin: string) => boolean;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [pin, setPin] = useState("");
  const [bad, setBad] = useState(false);
  const press = (k: string) => {
    sfx.tap();
    setBad(false);
    if (k === "⌫") return setPin((p) => p.slice(0, -1));
    if (k === "OK") {
      if (check(pin)) onSuccess();
      else {
        sfx.error();
        setBad(true);
        setPin("");
      }
      return;
    }
    setPin((p) => (p.length < 8 ? p + k : p));
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/80" data-testid="pinpad">
      <div className="flex w-[420px] flex-col gap-4 rounded-[32px] border-4 border-ink bg-cream p-8">
        <div className="display text-center text-3xl">{title}</div>
        {subtitle && <div className="text-center text-lg">{subtitle}</div>}
        <div className={`flex h-14 items-center justify-center rounded-2xl border-4 border-ink bg-white text-4xl tracking-[0.4em] ${bad ? "border-cherry" : ""}`}>
          {pin.replace(/./g, "●") || <span className="text-lg tracking-normal opacity-40">{bad ? "Try again" : "Enter PIN"}</span>}
        </div>
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"].map((k) => (
            <button
              key={k}
              data-testid={`pin-${k}`}
              onClick={() => press(k)}
              className={`chip h-16 text-2xl font-black ${k === "OK" ? "bg-cherry text-cream" : "bg-white"}`}
            >
              {k}
            </button>
          ))}
        </div>
        <button className="chip bg-butter py-3 text-lg font-bold uppercase" onClick={onCancel} data-testid="pin-cancel">
          Cancel
        </button>
      </div>
    </div>
  );
}
