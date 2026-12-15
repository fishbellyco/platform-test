import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { CardStage, type CardMeta } from "../studio/CardStage";
import { countChars, MAX_TEXT_CHARS, newId, type ElementPatch, type DesignOp, type FontKey, type TextElement } from "../studio/design";
import { DEFAULT_FRAME, FRAMES, frameFor } from "../studio/frames";
import { allStickers } from "../studio/stickers";
import { FrameThumb, StickerThumb } from "../components/Thumbs";
import { OnScreenKeyboard } from "../components/OnScreenKeyboard";
import { ColorPicker } from "../components/ColorPicker";
import { BigButton, ChipButton, Logo } from "../components/ui";
import { formatClock, useNow, useOnce } from "../lib/hooks";
import { sfx } from "../lib/sound";
import { formatCardDate } from "../config/card";

type Tab = "frames" | "stickers" | "text";

export function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return vp;
}

export function useCardMeta(): CardMeta {
  const { state, settings } = useStore();
  const s = state.session!;
  return useMemo(
    () => ({
      date: formatCardDate(new Date(s.startedAt)),
      cardId: s.cardId,
      salon: settings.branding.showSalonName && settings.branding.salonName ? settings.branding.salonName : undefined,
    }),
    [s.startedAt, s.cardId, settings.branding.showSalonName, settings.branding.salonName],
  );
}

export function Studio() {
  const { state, dispatch, layout, settings } = useStore();
  const session = state.session!;
  const design = currentDesign(session)!;
  const meta = useCardMeta();
  const vp = useViewport();
  const now = useNow(250);
  const [tab, setTab] = useState<Tab>("frames");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [guides, setGuides] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ stickerId: string; x: number; y: number } | null>(null);
  const cardBox = useRef<HTMLDivElement>(null);

  const remaining = (session.studioDeadline ?? now) - now;
  const warning = remaining <= settings.timing.warningSec * 1000;

  const op = useCallback((o: DesignOp, coalesce?: string) => dispatch({ type: "DESIGN", op: o, coalesce }), [dispatch]);
  const selected = design.elements.find((e) => e.id === selectedId) ?? null;

  // ---- timer ----
  useOnce(warning && remaining > 0, () => {
    sfx.chime();
    setToast("30 seconds left! Time for the finishing touches.");
    setTimeout(() => setToast(null), 5000);
  });
  useEffect(() => {
    if (remaining <= 0) dispatch({ type: "TIMER_EXPIRED", now: Date.now() });
  }, [remaining, dispatch]);

  // drop the selection if undo removed the element; tidy away empty text boxes
  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    const prev = design.elements.find((e) => e.id === prevSel.current);
    if (prevSel.current && prevSel.current !== selectedId && prev?.kind === "text" && !prev.text.trim()) {
      op({ op: "remove", id: prev.id });
    }
    prevSel.current = selectedId;
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (selectedId && !design.elements.some((e) => e.id === selectedId)) setSelectedId(null);
  }, [design, selectedId]);

  const select = (id: string | null) => {
    setSelectedId(id);
    const el = design.elements.find((e) => e.id === id);
    if (el?.kind === "text") setTab("text");
  };

  // ---- sizes ----
  // the middle column is what the two side panels leave (see their widths below)
  const middleW = vp.w - Math.max(vp.w * 0.36, 340) - Math.max(vp.w * 0.17, 220) - 10;
  const cardH = Math.min(vp.h * 0.86, ((middleW * 0.86) / layout.width) * layout.height);
  const scale = cardH / layout.height;

  /** Where a new element goes: the free spot furthest from what is already on the card. */
  const spawnPoint = (kind: "sticker" | "text") => {
    const s = layout.slots[0];
    const bandY = (s.y + s.h + layout.footer.y) / 2;
    const cx = layout.width / 2;
    const band = [
      { x: cx, y: bandY },
      { x: s.x + s.w * 0.2, y: bandY },
      { x: s.x + s.w * 0.8, y: bandY },
    ];
    const corners = [
      { x: s.x + s.w * 0.12, y: s.y + s.h * 0.12 },
      { x: s.x + s.w * 0.88, y: s.y + s.h * 0.12 },
      { x: s.x + s.w * 0.88, y: s.y + s.h * 0.88 },
      { x: s.x + s.w * 0.12, y: s.y + s.h * 0.88 },
    ];
    const candidates = kind === "text"
        ? // text can be as wide as the card, so it stays centred and only moves up or down
          [band[0], { x: cx, y: s.y + s.h * 0.85 }, { x: cx, y: s.y + s.h * 0.15 }]
         : [...corners, ...band.slice(1), band[0]];
    // the first preferred spot that is clear wins; when none is, the emptiest one
    const clearance = (c: { x: number; y: number }) => Math.min(Infinity, ...design.elements.map((e) => Math.hypot(e.x - c.x, e.y - c.y)));
    const CLEAR_MM = 12;
    let best = candidates[0];
    let bestD = -1;
    for (const c of candidates) {
      const d = clearance(c);
      if (d >= CLEAR_MM) return c;
      if (d > bestD) {
        best = c;
        bestD = d;
      }
    }
    return best;
  };

  const addSticker = (stickerId: string, at?: { x: number; y: number }) => {
    const id = newId("st");
    const spot = at ?? spawnPoint("sticker");
    op({
      op: "add",
      element: {
        id,
        kind: "sticker",
        stickerId,
        x: spot.x,
        y: spot.y,
        rotation: Math.round((Math.random() - 0.5) * 24),
        scale: 1,
      },
    });
    sfx.pop();
    setSelectedId(id);
  };

  const addText = () => {
    const id = newId("tx");
    const spot = spawnPoint("text");
    const el: TextElement = {
      id,
      kind: "text",
      text: "",
      font: "serif",
      color: "#e8112d",
      x: spot.x,
      y: spot.y,
      rotation: 0,
      scale: 1,
    };
    op({ op: "add", element: el });
    setSelectedId(id);
    setTab("text");
  };

  // physical keyboard support (staff testing / kiosks with keyboards)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selected) return;
      if (selected.kind === "text" && tab === "text") {
        if (e.key === "Backspace") op({ op: "update", id: selected.id, patch: { text: Array.from(selected.text).slice(0, -1).join("") } }, `type:${selected.id}`);
        else if (e.key.length === 1 && countChars(selected.text) < MAX_TEXT_CHARS)
          op({ op: "update", id: selected.id, patch: { text: selected.text + e.key } }, `type:${selected.id}`);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") op({ op: "remove", id: selected.id });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, tab, op]);

  // ---- drag a sticker from the palette onto the card ----
  const startPaletteDrag = (stickerId: string) => (e: React.PointerEvent) => {
    const start = { x: e.clientX, y: e.clientY };
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 12) dragging = true;
      if (dragging) setGhost({ stickerId, x: ev.clientX, y: ev.clientY });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setGhost(null);
      if (!dragging) return addSticker(stickerId);
      const r = cardBox.current?.getBoundingClientRect();
      if (r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
        addSticker(stickerId, { x: (ev.clientX - r.left) / scale, y: (ev.clientY - r.top) / scale });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const stickers = useMemo(() => allStickers().filter((s) => !settings.library.disabledStickers.includes(s.id)), [settings.library.disabledStickers]);
  const frames = FRAMES.filter((f) => !settings.library.disabledFrames.includes(f.id));
  const frame = frameFor(design.frameId);

  return (
    <div className="screen-in flex h-full bg-cream" data-testid="studio">
      {/* ---------- tools ---------- */}
      <section className="flex w-[max(36vw,340px)] shrink-0 flex-col gap-[1.6vh] border-r-[5px] border-ink bg-bubblegum px-[1.6vw] py-[2.4vh]">
        <div className="flex items-baseline justify-between">
          <h1 className="display text-[min(5.4vh,3.1vw)]">Make it yours.</h1>
          <div className="hidden xl:block">
            <Logo size="text-[1.6vh]" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(["frames", "stickers", "text"] as Tab[]).map((t) => (
            <button
              key={t}
              data-testid={`tab-${t}`}
              onClick={() => {
                sfx.tap();
                setTab(t);
              }}
              className={`chip py-[1.4vh] text-[min(2.4vh,1.5vw)] font-black uppercase ${tab === t ? "bg-ink text-cream" : "bg-cream"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-3xl border-4 border-ink bg-cream p-[1.4vh]" style={{ touchAction: "pan-y" }}>
          {tab === "frames" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-4 gap-3" data-testid="frame-list">
                {frames.map((f) => (
                  <button
                    key={f.id}
                    data-testid={`frame-${f.id}`}
                    onClick={() => {
                      sfx.pop();
                      op({ op: "frame", frameId: f.id, colors: f.defaults });
                    }}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-[3px] p-1.5 ${design.frameId === f.id ? "border-cherry bg-blush" : "border-transparent"}`}
                  >
                    <FrameThumb frameId={f.id} colors={design.frameId === f.id ? design.frameColors : f.defaults} layout={layout} photo={design.photos[0]} height={vp.h * 0.13} />
                    <span className="text-center text-[1.4vh] font-extrabold uppercase leading-tight">{f.name}</span>
                  </button>
                ))}
              </div>
              {frame.colorable && (
                <div className="flex flex-col gap-3 rounded-2xl bg-blush p-3" data-testid="frame-colours">
                  <span className="text-[1.8vh] font-black uppercase">Frame colour</span>
                  <ColorPicker value={design.frameColors.primary} onChange={(c) => op({ op: "frameColors", colors: { primary: c } }, "frame-primary")} />
                  <span className="text-[1.8vh] font-black uppercase">Accent colour</span>
                  <ColorPicker value={design.frameColors.secondary} onChange={(c) => op({ op: "frameColors", colors: { secondary: c } }, "frame-secondary")} />
                </div>
              )}
            </div>
          )}
          {tab === "stickers" && (
            <div className="grid grid-cols-5 gap-2" data-testid="sticker-list">
              {stickers.map((s) => (
                <button
                  key={s.id}
                  data-testid={`sticker-${s.id}`}
                  onPointerDown={startPaletteDrag(s.id)}
                  className="flex aspect-square items-center justify-center rounded-2xl bg-blush active:scale-95"
                  style={{ touchAction: "none" }}
                  aria-label={s.name}
                >
                  <StickerThumb def={s} size={Math.round(vp.h * 0.085)} />
                </button>
              ))}
            </div>
          )}
          {tab === "text" && (
            <TextPanel selected={selected?.kind === "text" ? selected : null} onAdd={addText} op={op} onDone={() => setSelectedId(null)} />
          )}
        </div>
      </section>

      {/* ---------- card ---------- */}
      <section className="relative flex flex-1 items-center justify-center bg-cream">
        <div
          className="absolute inset-0 opacity-40"
          style={{ backgroundImage: "radial-gradient(#ffb8d9 2px, transparent 2px)", backgroundSize: "26px 26px" }}
        />
        <div ref={cardBox} className="relative overflow-hidden card-shadow" style={{ borderRadius: layout.corner * scale, width: layout.width * scale, height: layout.height * scale }} data-testid="card-editor">
          <CardStage
            design={design}
            layout={layout}
            meta={meta}
            scale={scale}
            mode="edit"
            selectedId={selectedId}
            onSelect={select}
            onOp={op}
            showGuides={guides}
          />
        </div>
        {toast && (
          <div className="pop-in absolute top-[3vh] rounded-full border-4 border-ink bg-cherry px-8 py-3 text-[2.4vh] font-black text-cream" data-testid="time-warning">
            {toast}
          </div>
        )}
      </section>

      {/* ---------- actions ---------- */}
      <aside className="flex w-[max(17vw,220px)] shrink-0 flex-col gap-[1.4vh] border-l-[5px] border-ink bg-butter px-[1.2vw] py-[2.4vh] [&_.chip]:px-2 [&_.chip]:text-[min(1.9vh,1.15vw)]">
        <div
          className={`rounded-3xl border-4 border-ink px-3 py-2 text-center ${warning ? "pulse-ring bg-cherry text-cream" : "bg-cream"}`}
          data-testid="studio-timer"
        >
          <div className="text-[1.5vh] font-black uppercase">Time left</div>
          <div className="display text-[5vh] tabular-nums">{formatClock(remaining)}</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <ChipButton onClick={() => dispatch({ type: "UNDO" })} disabled={!session.history?.past.length} testId="undo">
            ↶ Undo
          </ChipButton>
          <ChipButton onClick={() => dispatch({ type: "REDO" })} disabled={!session.history?.future.length} testId="redo">
            Redo ↷
          </ChipButton>
        </div>
        <div className="mt-1 text-[1.5vh] font-black uppercase">Selected</div>
        <div className="grid grid-cols-2 gap-2">
          <ChipButton disabled={!selected} testId="duplicate" onClick={() => {
            if (!selected) return;
            const id = newId(selected.kind === "text" ? "tx" : "st");
            op({ op: "duplicate", id: selected.id, newId: id });
            setSelectedId(id);
          }}>
            ⧉ Copy
          </ChipButton>
          <ChipButton disabled={!selected} color="bubblegum" testId="delete" onClick={() => selected && op({ op: "remove", id: selected.id })}>
            ✕ Delete
          </ChipButton>
          <ChipButton disabled={!selected} testId="forward" onClick={() => selected && op({ op: "forward", id: selected.id })}>
            ↑ Front
          </ChipButton>
          <ChipButton disabled={!selected} testId="backward" onClick={() => selected && op({ op: "backward", id: selected.id })}>
            ↓ Back
          </ChipButton>
          <ChipButton disabled={!selected} testId="bigger" onClick={() => selected && op({ op: "update", id: selected.id, patch: { scale: selected.scale * 1.15 } })}>
            ＋ Bigger
          </ChipButton>
          <ChipButton disabled={!selected} testId="smaller" onClick={() => selected && op({ op: "update", id: selected.id, patch: { scale: selected.scale / 1.15 } })}>
            － Smaller
          </ChipButton>
          <ChipButton disabled={!selected} testId="rotate-left" onClick={() => selected && op({ op: "update", id: selected.id, patch: { rotation: selected.rotation - 15 } })}>
            ↺ Turn
          </ChipButton>
          <ChipButton disabled={!selected} testId="rotate-right" onClick={() => selected && op({ op: "update", id: selected.id, patch: { rotation: selected.rotation + 15 } })}>
            Turn ↻
          </ChipButton>
        </div>
        <div className="flex-1" />
        <label className="flex items-center gap-2 text-[1.6vh] font-black uppercase">
          <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} className="h-6 w-6 accent-cobalt" data-testid="guides" />
          Snap guides
        </label>
        <ChipButton color="cream" onClick={() => setConfirmReset(true)} testId="reset-design">
          Start again
        </ChipButton>
        <BigButton color="cherry" className="px-2 py-5 text-[3vh] leading-none" onClick={() => {
          setSelectedId(null);
          dispatch({ type: "FINISH_DESIGN" });
        }} testId="finish-design">
          Finish design
        </BigButton>
      </aside>

      {ghost && (
        <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2" style={{ left: ghost.x, top: ghost.y }}>
          <StickerThumb def={stickers.find((s) => s.id === ghost.stickerId)!} size={Math.round(13 * scale)} />
        </div>
      )}
      {confirmReset && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/70" data-testid="confirm-reset">
          <div className="pop-in flex flex-col items-center gap-6 rounded-[36px] border-[5px] border-ink bg-cream px-14 py-10">
            <span className="display text-[5vh]">Clear your card?</span>
            <span className="text-[2.2vh]">Your photo stays. Stickers, text and frame go. (The timer keeps running.)</span>
            <div className="flex gap-6">
              <BigButton color="cream" onClick={() => setConfirmReset(false)} testId="reset-cancel">
                Keep it
              </BigButton>
              <BigButton
                color="cherry"
                testId="reset-confirm"
                onClick={() => {
                  setSelectedId(null);
                  op({ op: "reset", frameId: DEFAULT_FRAME, colors: frameFor(DEFAULT_FRAME).defaults });
                  setConfirmReset(false);
                }}
              >
                Clear it
              </BigButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TextPanel({
  selected,
  onAdd,
  op,
  onDone,
}: {
  selected: TextElement | null;
  onAdd: () => void;
  op: (o: DesignOp, coalesce?: string) => void;
  onDone: () => void;
}) {
  if (!selected)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
        <span className="editorial text-[4vh]">Say something cute.</span>
        <span className="text-[1.8vh] font-bold">Up to {MAX_TEXT_CHARS} characters per text. Add as many as you like.</span>
        <BigButton color="cobalt" onClick={onAdd} testId="add-text">
          ＋ Add text
        </BigButton>
      </div>
    );
  const n = countChars(selected.text);
  const set = (patch: ElementPatch, coalesce?: string) => op({ op: "update", id: selected.id, patch }, coalesce);
  return (
    <div className="flex flex-col gap-[1.2vh]" data-testid="text-panel">
      <div className="flex items-center gap-2">
        <div
          className="flex h-[7vh] min-w-0 flex-1 items-center overflow-hidden rounded-2xl border-4 border-ink bg-white px-4 text-[3.4vh]"
          style={{ fontFamily: selected.font === "serif" ? "var(--font-serif)" : "var(--font-display)", fontStyle: selected.font === "serif" ? "italic" : "normal", fontWeight: selected.font === "serif" ? 700 : 900, color: selected.color }}
          data-testid="text-value"
        >
          {selected.text || <span className="text-[2.2vh] font-bold not-italic text-ink/40">Type below…</span>}
          <span className="ml-0.5 inline-block h-[4vh] w-[3px] animate-pulse bg-ink" />
        </div>
        <span className={`w-[6vw] text-center text-[2.4vh] font-black tabular-nums ${n >= MAX_TEXT_CHARS ? "text-cherry" : ""}`} data-testid="char-count">
          {n}/{MAX_TEXT_CHARS}
        </span>
      </div>
      <OnScreenKeyboard
        full={n >= MAX_TEXT_CHARS}
        onKey={(k) => set({ text: selected.text + k }, `type:${selected.id}`)}
        onBackspace={() => set({ text: Array.from(selected.text).slice(0, -1).join("") }, `type:${selected.id}`)}
      />
      <div className="grid grid-cols-2 gap-2">
        {(["serif", "sans"] as FontKey[]).map((f) => (
          <button
            key={f}
            data-testid={`font-${f}`}
            onClick={() => set({ font: f })}
            className={`chip whitespace-nowrap py-2 text-[min(2.6vh,1.6vw)] ${selected.font === f ? "bg-ink text-cream" : "bg-white"}`}
            style={{ fontFamily: f === "serif" ? "var(--font-serif)" : "var(--font-display)", fontStyle: f === "serif" ? "italic" : "normal", fontWeight: f === "serif" ? 700 : 900, fontStretch: f === "sans" ? "125%" : undefined }}
          >
            {f === "serif" ? "Editorial" : "BOLD SANS"}
          </button>
        ))}
      </div>
      <ColorPicker value={selected.color} onChange={(c) => set({ color: c }, `colour:${selected.id}`)} />
      <div className="grid grid-cols-2 gap-2">
        <ChipButton color="cobalt" onClick={onAdd} testId="add-another-text">
          ＋ New text
        </ChipButton>
        <ChipButton color="butter" onClick={onDone} testId="text-done">
          Done ✓
        </ChipButton>
      </div>
    </div>
  );
}
