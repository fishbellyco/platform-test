import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { CardStage, type CardMeta } from "../studio/CardStage";
import { countChars, MAX_TEXT_CHARS, newId, STICKER_BASE_MM, type ElementPatch, type DesignOp, type FontKey, type TextElement } from "../studio/design";
import { layoutForFrame } from "../studio/frames";
import { brandStickers, frameFor } from "../brands";
import { FrameThumb, StickerThumb } from "../components/Thumbs";
import { OnScreenKeyboard } from "../components/OnScreenKeyboard";
import { ColorPicker } from "../components/ColorPicker";
import { BigButton, ChipButton, Logo, TextButton } from "../components/ui";
import { formatClock, useNow, useOnce, useViewport } from "../lib/hooks";
import { sfx } from "../lib/sound";
import { formatCardDate } from "../config/card";

type Tab = "frames" | "stickers" | "text";

type StickerFilter = "all" | "everyday" | "decorate" | "occasions";
const STICKER_FILTERS: { id: StickerFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "everyday", label: "Everyday" },
  { id: "decorate", label: "Decorate" },
  { id: "occasions", label: "Occasions" },
];

export { useViewport } from "../lib/hooks";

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
  const { state, dispatch, layout, settings, brand } = useStore();
  const copy = brand.copy.studio;
  const calm = brand.motion === "calm";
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
    setToast(copy.warning);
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
  // (phones stack the card above the tools; it shrinks while the keyboard is open)
  const compact = vp.compact;
  const typing = compact && tab === "text" && selected?.kind === "text";
  const middleW = vp.w - Math.max(vp.w * 0.36, 340) - Math.max(vp.w * 0.17, 220) - 10;
  const cardH = compact
    ? Math.min(vp.h * (typing ? 0.25 : 0.4), ((vp.w * 0.8) / layout.width) * layout.height)
    : Math.min(vp.h * 0.86, ((middleW * 0.86) / layout.width) * layout.height);
  const scale = cardH / layout.height;

  /** Where a new element goes: the free spot furthest from what is already on the card. */
  const spawnPoint = (kind: "sticker" | "text") => {
    const L = layoutForFrame(layout, frameFor(design.frameId, brand));
    const s = L.slots[0];
    // between the photo and the bottom edge; the locked logo / meta sit above stickers anyway
    const bandY = Math.min((s.y + s.h + L.height) / 2, L.height - 8);
    const cx = L.width / 2;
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
          // (inside the photo first: the band below it holds the locked date and card number)
          [{ x: cx, y: s.y + s.h * 0.85 }, { x: cx, y: s.y + s.h * 0.15 }, { x: cx, y: s.y + s.h / 2 }, band[0]]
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
    let spot = at ?? spawnPoint("sticker");
    if (!at) {
      // keep a new sticker wholly on the card (wide ones such as the wordmark included)
      const def = stickers.find((st) => st.id === stickerId);
      const w = STICKER_BASE_MM * (def?.size ?? 1);
      const h = (w * (def?.h ?? 100)) / 100;
      const m = 3;
      spot = {
        x: Math.min(layout.width - w / 2 - m, Math.max(w / 2 + m, spot.x)),
        y: Math.min(layout.height - h / 2 - m, Math.max(h / 2 + m, spot.y)),
      };
    }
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

  /** brand accent, or the brand background on dark frames, so new text is always legible */
  const defaultTextColour = () => {
    const hex = design.frameColors.primary.replace("#", "");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
    const dark = 0.299 * r + 0.587 * g + 0.114 * b < 110;
    return dark ? (brand.cssVars["--c-bg"] ?? "#ffffff") : (brand.cssVars["--c-accent"] ?? "#242321");
  };

  const addText = () => {
    const id = newId("tx");
    const spot = spawnPoint("text");
    const el: TextElement = {
      id,
      kind: "text",
      text: "",
      font: "serif",
      color: calm ? defaultTextColour() : "#e8112d",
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

  const stickers = useMemo(() => brandStickers(brand).filter((s) => !settings.library.disabledStickers.includes(s.id)), [brand, settings.library.disabledStickers]);
  const [stickerFilter, setStickerFilter] = useState<StickerFilter>("all");
  // the filter row only appears when the theme's stickers use these categories
  const hasFilters = useMemo(() => stickers.some((st) => STICKER_FILTERS.some((f) => f.id === st.category)), [stickers]);
  const shownStickers = useMemo(
    () => (!hasFilters || stickerFilter === "all" ? stickers : stickers.filter((st) => st.category === stickerFilter)),
    [stickers, stickerFilter, hasFilters],
  );
  const frames = brand.frames.filter((f) => !settings.library.disabledFrames.includes(f.id));
  const frame = frameFor(design.frameId, brand);

  const tabsBar = (
    <div className={calm ? "flex border-b border-line" : "grid grid-cols-3 gap-2"}>
      {(["frames", "stickers", "text"] as Tab[]).map((t) => (
        <button
          key={t}
          data-testid={`tab-${t}`}
          onClick={() => {
            sfx.tap();
            setTab(t);
          }}
          className={
            calm
              ? `eyebrow -mb-px flex-1 border-b-2 py-[1.5vh] text-[min(1.6vh,1vw)] transition-colors duration-300 ${tab === t ? "border-ink text-ink" : "border-transparent text-muted"}`
              : `chip py-[1.4vh] text-[min(2.4vh,1.5vw)] font-black uppercase ${tab === t ? "bg-ink text-cream" : "bg-cream"}`
          }
        >
          {copy.tabs[t]}
        </button>
      ))}
    </div>
  );
  const panel = (
    <div
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-[1.4vh] ${calm ? "bg-surface px-0" : "rounded-3xl border-4 border-ink bg-cream"}`}
      style={{ touchAction: "pan-y" }}
    >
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
                className={
                  calm
                    ? `flex flex-col items-center gap-1 border p-1.5 transition-colors duration-300 ${design.frameId === f.id ? "border-ink" : "border-transparent"}`
                    : `flex flex-col items-center gap-1 rounded-2xl border-[3px] p-1.5 ${design.frameId === f.id ? "border-cherry bg-blush" : "border-transparent"}`
                }
              >
                <FrameThumb frameId={f.id} colors={design.frameId === f.id ? design.frameColors : f.defaults} layout={layout} photo={design.photos[0]} height={compact ? Math.min(vp.h * 0.11, vp.w * 0.27) : vp.h * 0.13} />
                <span className={`text-center leading-tight ${calm ? "text-[max(10px,1.25vh)] text-muted" : "text-[1.4vh] font-extrabold uppercase"}`}>{f.name}</span>
              </button>
            ))}
          </div>
          {frame.colorable && (
            <div className={`flex flex-col gap-3 p-3 ${calm ? "border-t border-line px-1 pt-4" : "rounded-2xl bg-blush"}`} data-testid="frame-colours">
              <span className={calm ? "eyebrow text-[max(10px,1.3vh)] text-muted" : "text-[1.8vh] font-black uppercase"}>{copy.frameColour}</span>
              <ColorPicker value={design.frameColors.primary} onChange={(c) => op({ op: "frameColors", colors: { primary: c } }, "frame-primary")} />
              {frame.accent !== false && (
                <>
                  <span className={calm ? "eyebrow text-[max(10px,1.3vh)] text-muted" : "text-[1.8vh] font-black uppercase"}>{copy.accentColour}</span>
                  <ColorPicker value={design.frameColors.secondary} onChange={(c) => op({ op: "frameColors", colors: { secondary: c } }, "frame-secondary")} />
                </>
              )}
            </div>
          )}
        </div>
      )}
      {tab === "stickers" && (
        <div className="flex flex-col gap-[1.8vh]" data-testid="sticker-list">
          {hasFilters && (
            <div className={compact ? "grid grid-cols-4 gap-1.5" : "flex flex-wrap gap-2"} role="tablist" aria-label="Sticker filters">
              {STICKER_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={stickerFilter === f.id}
                  data-testid={`sticker-filter-${f.id}`}
                  style={compact ? { letterSpacing: "0.06em" } : undefined}
                  onClick={() => {
                    sfx.tap();
                    setStickerFilter(f.id);
                  }}
                  className={
                    calm
                      ? `eyebrow min-h-10 border transition-colors ${compact ? "px-0 text-[10px]" : "px-[1.1em] text-[max(10px,1.2vh)]"} duration-300 ${stickerFilter === f.id ? "border-ink bg-ink text-bg" : "border-line text-muted"}`
                      : `chip px-4 py-2 text-[1.6vh] font-black uppercase ${stickerFilter === f.id ? "bg-ink text-cream" : "bg-cream"}`
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          {/* stickers sit straight on the panel: no boxes, no captions; wide ones take two cells */}
          <div className={`grid grid-flow-row-dense gap-x-[max(8px,1vw)] gap-y-[max(8px,1.4vh)] ${compact ? "grid-cols-4" : "grid-cols-5"}`}>
            {shownStickers.map((s) => {
              const wide = s.h < 50;
              return (
                <button
                  key={s.id}
                  type="button"
                  data-testid={`sticker-${s.id}`}
                  onPointerDown={startPaletteDrag(s.id)}
                  className={`flex items-center justify-center transition-transform duration-200 active:scale-95 ${wide ? "col-span-2 aspect-[2/1]" : "aspect-square"}`}
                  style={{ touchAction: "none" }}
                  aria-label={s.name}
                >
                  <StickerThumb def={s} fill balanced />
                </button>
              );
            })}
          </div>
        </div>
      )}
      {tab === "text" && (
        <TextPanel selected={selected?.kind === "text" ? selected : null} onAdd={addText} op={op} onDone={() => setSelectedId(null)} />
      )}
    </div>
  );
  const cardEl = (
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
  );
  const toastEl = (
    <>
      {toast && (
        <div
          className={
            calm
              ? "pop-in absolute top-[2.6vh] border-b border-accent bg-bg/90 px-5 py-2 text-[max(13px,1.9vh)] text-accent editorial"
              : "pop-in absolute top-[3vh] rounded-full border-4 border-ink bg-cherry px-8 py-3 text-[2.4vh] font-black text-cream"
          }
          data-testid="time-warning"
        >
          {toast}
        </div>
      )}
    </>
  );
  const selectedChips = (
    <>
        <ChipButton disabled={!selected} testId="duplicate" onClick={() => {
          if (!selected) return;
          const id = newId(selected.kind === "text" ? "tx" : "st");
          op({ op: "duplicate", id: selected.id, newId: id });
          setSelectedId(id);
        }}>
          ⧉ Copy
        </ChipButton>
        <ChipButton disabled={!selected} color={calm ? "cream" : "bubblegum"} testId="delete" onClick={() => selected && op({ op: "remove", id: selected.id })}>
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
    </>
  );
  const finish = () => {
    setSelectedId(null);
    dispatch({ type: "FINISH_DESIGN" });
  };
  const overlays = (
    <>
    {ghost && (
      <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2" style={{ left: ghost.x, top: ghost.y }}>
        {(() => {
          const def = stickers.find((s) => s.id === ghost.stickerId)!;
          const w = STICKER_BASE_MM * scale * (def.size ?? 1);
          return <StickerThumb def={def} size={Math.round(Math.max(w, (w * def.h) / 100))} pad={1} />;
        })()}
      </div>
    )}
    {confirmReset && (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/60" data-testid="confirm-reset">
        <div className={`pop-in flex flex-col items-center gap-6 px-14 py-10 ${calm ? "bg-surface" : "rounded-[36px] border-[5px] border-ink bg-cream"}`}>
          <span className="display text-[5vh]">{copy.clearTitle}</span>
          <span className={`text-[2.2vh] ${calm ? "text-muted" : ""}`}>{copy.clearBody} (The timer keeps running.)</span>
          <div className="flex gap-6">
            <BigButton color={calm ? "secondary" : "cream"} className={calm ? "py-[2.2vh] text-[max(13px,1.8vh)]" : ""} onClick={() => setConfirmReset(false)} testId="reset-cancel">
              Keep it
            </BigButton>
            <BigButton
              color={calm ? "primary" : "cherry"}
              className={calm ? "py-[2.2vh] text-[max(13px,1.8vh)]" : ""}
              testId="reset-confirm"
              onClick={() => {
                setSelectedId(null);
                op({ op: "reset", frameId: brand.defaultFrame, colors: frameFor(brand.defaultFrame, brand).defaults });
                setConfirmReset(false);
              }}
            >
              Clear it
            </BigButton>
          </div>
        </div>
      </div>
    )}
    </>
  );

  if (compact)
    return (
      <div className={`screen-in safe-pad flex h-full flex-col ${calm ? "bg-bg" : "bg-cream"}`} data-testid="studio">
        <header className="flex items-center justify-between gap-3 px-[5vw]">
          <h1 className="display min-w-0 truncate text-[20px] leading-tight">{copy.title}</h1>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" className="h-10 w-10 text-[20px] disabled:opacity-30" disabled={!session.history?.past.length} onClick={() => { sfx.tap(); dispatch({ type: "UNDO" }); }} data-testid="undo" aria-label="Undo">
              ↶
            </button>
            <button type="button" className="h-10 w-10 text-[20px] disabled:opacity-30" disabled={!session.history?.future.length} onClick={() => { sfx.tap(); dispatch({ type: "REDO" }); }} data-testid="redo" aria-label="Redo">
              ↷
            </button>
            <span className={`display ml-2 text-[18px] tabular-nums transition-colors duration-700 ${warning ? "text-accent" : ""}`} data-testid="studio-timer" aria-label={copy.timeLeft}>
              {formatClock(remaining)}
            </span>
          </div>
        </header>
        <section className="relative flex shrink-0 items-center justify-center py-[1.4vh]">
          {cardEl}
          {toastEl}
        </section>
        <div
          className="flex shrink-0 gap-2 overflow-x-auto px-[5vw] pb-[1vh] [&_.chip]:shrink-0 [&_.chip]:whitespace-nowrap [&_.chip]:px-3 [&_.chip]:py-2 [&_.chip]:text-[12px] [&_.chip]:normal-case [&_.chip]:font-normal"
          style={{ touchAction: "pan-x" }}
          data-testid="selected-tools"
        >
          {selected ? selectedChips : <span className="py-2 text-[12px] text-muted">Tap a sticker or text on your card to move, size or turn it.</span>}
        </div>
        <div className="shrink-0 px-[5vw]">{tabsBar}</div>
        <div className="flex min-h-0 flex-1 flex-col px-[5vw]">{panel}</div>
        <footer className="flex shrink-0 items-center gap-3 px-[5vw] pt-[1vh]">
          <TextButton onClick={() => setConfirmReset(true)} testId="reset-design" className="shrink-0 text-muted">
            {copy.startAgain}
          </TextButton>
          <BigButton color={calm ? "primary" : "cherry"} className="flex-1 py-[1.8vh] text-[14px] leading-none" onClick={finish} testId="finish-design">
            {copy.finish}
          </BigButton>
        </footer>
        {overlays}
      </div>
    );

  return (
    <div className={`screen-in flex h-full ${calm ? "bg-bg" : "bg-cream"}`} data-testid="studio">
      {/* ---------- tools ---------- */}
      <section
        className={`flex w-[max(36vw,340px)] shrink-0 flex-col gap-[1.6vh] px-[1.6vw] py-[2.4vh] ${calm ? "border-r border-line bg-surface" : "border-r-[5px] border-ink bg-bubblegum"}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="display text-[min(5vh,2.9vw)] leading-[1.05]">{copy.title}</h1>
            {calm && <p className="editorial mt-[0.6vh] text-[min(2.2vh,1.3vw)] text-muted">{copy.subtitle}</p>}
          </div>
          <div className="hidden pt-[0.8vh] xl:block">
            <Logo size="text-[1.4vh]" />
          </div>
        </div>
        {tabsBar}
        {panel}
      </section>

      {/* ---------- card ---------- */}
      <section className={`relative flex flex-1 items-center justify-center ${calm ? "bg-bg" : "bg-cream"}`}>
        {!calm && (
          <div
            className="absolute inset-0 opacity-40"
            style={{ backgroundImage: "radial-gradient(#ffb8d9 2px, transparent 2px)", backgroundSize: "26px 26px" }}
          />
        )}
        {cardEl}
        {toastEl}
      </section>

      {/* ---------- actions ---------- */}
      <aside
        className={`flex w-[max(17vw,220px)] shrink-0 flex-col gap-[1.4vh] px-[1.2vw] py-[2.4vh] [&_.chip]:px-2 [&_.chip]:text-[min(1.9vh,1.15vw)] ${
          calm ? "border-l border-line bg-surface [&_.chip]:normal-case [&_.chip]:font-normal" : "border-l-[5px] border-ink bg-butter"
        }`}
      >
        {calm ? (
          <div className="flex items-baseline justify-between border-b border-line pb-[1.2vh]" data-testid="studio-timer">
            <span className={`eyebrow text-[max(10px,1.2vh)] ${warning ? "text-accent" : "text-muted"}`}>{copy.timeLeft}</span>
            <span className={`display text-[3.6vh] tabular-nums transition-colors duration-700 ${warning ? "text-accent" : ""}`}>{formatClock(remaining)}</span>
          </div>
        ) : (
          <div
            className={`rounded-3xl border-4 border-ink px-3 py-2 text-center ${warning ? "pulse-ring bg-cherry text-cream" : "bg-cream"}`}
            data-testid="studio-timer"
          >
            <div className="text-[1.5vh] font-black uppercase">{copy.timeLeft}</div>
            <div className="display text-[5vh] tabular-nums">{formatClock(remaining)}</div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <ChipButton onClick={() => dispatch({ type: "UNDO" })} disabled={!session.history?.past.length} testId="undo">
            ↶ Undo
          </ChipButton>
          <ChipButton onClick={() => dispatch({ type: "REDO" })} disabled={!session.history?.future.length} testId="redo">
            Redo ↷
          </ChipButton>
        </div>
        <div className={`mt-1 ${calm ? "eyebrow text-[max(10px,1.2vh)] text-muted" : "text-[1.5vh] font-black uppercase"}`}>Selected</div>
        <div className="grid grid-cols-2 gap-2">{selectedChips}</div>
        <div className="flex-1" />
        <label className={`flex items-center gap-2 ${calm ? "text-[max(12px,1.6vh)] text-muted" : "text-[1.6vh] font-black uppercase"}`}>
          <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} className="h-6 w-6 accent-ink" data-testid="guides" />
          Snap guides
        </label>
        {calm ? (
          <TextButton onClick={() => setConfirmReset(true)} testId="reset-design" className="self-center text-muted">
            {copy.startAgain}
          </TextButton>
        ) : (
          <ChipButton color="cream" onClick={() => setConfirmReset(true)} testId="reset-design">
            {copy.startAgain}
          </ChipButton>
        )}
        <BigButton color={calm ? "primary" : "cherry"} className={calm ? "px-2 py-[2.6vh] text-[max(13px,1.8vh)] leading-none" : "px-2 py-5 text-[3vh] leading-none"} onClick={finish} testId="finish-design">
          {copy.finish}
        </BigButton>
      </aside>
      {overlays}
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
  const { brand } = useStore();
  const copy = brand.copy.studio;
  const calm = brand.motion === "calm";
  const { compact } = useViewport();
  const fontCss = (f: FontKey) => {
    const e = brand.fonts.editor[f];
    const italic = e.style.includes("italic");
    const weight = e.style.match(/\d+/)?.[0];
    return { fontFamily: e.family, fontStyle: italic ? "italic" : "normal", fontWeight: weight ? Number(weight) : 400 };
  };
  if (!selected)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
        <span className={`editorial ${compact ? "text-[20px]" : "text-[4vh]"}`}>{calm ? "A few words, if you like." : "Say something cute."}</span>
        <span className={`text-[max(13px,1.8vh)] ${calm ? "text-muted" : "font-bold"}`}>Up to {MAX_TEXT_CHARS} characters per text. Add as many as you like.</span>
        <BigButton color={calm ? "primary" : "cobalt"} className={calm ? "py-[2.2vh] text-[max(13px,1.8vh)]" : ""} onClick={onAdd} testId="add-text">
          ＋ {copy.addText}
        </BigButton>
      </div>
    );
  const n = countChars(selected.text);
  const set = (patch: ElementPatch, coalesce?: string) => op({ op: "update", id: selected.id, patch }, coalesce);
  return (
    <div className="flex flex-col gap-[1.2vh]" data-testid="text-panel">
      <div className="flex items-center gap-2">
        <div
          className={`flex h-[7vh] min-w-0 flex-1 items-center overflow-hidden bg-white px-4 text-[3.4vh] ${calm ? "border border-line" : "rounded-2xl border-4 border-ink"}`}
          style={{ ...fontCss(selected.font), color: selected.color }}
          data-testid="text-value"
        >
          {selected.text || <span className="font-sans text-[2.2vh] font-normal not-italic text-ink/40">{copy.typeBelow}</span>}
          <span className="ml-0.5 inline-block h-[4vh] w-[3px] animate-pulse bg-ink" />
        </div>
        <span className={`min-w-[6vw] text-center text-[max(13px,2.4vh)] font-black tabular-nums ${n >= MAX_TEXT_CHARS ? "text-accent" : ""}`} data-testid="char-count">
          {n}/{MAX_TEXT_CHARS}
        </span>
      </div>
      <OnScreenKeyboard
        compact={compact}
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
            className={`chip whitespace-nowrap py-2 ${compact ? "text-[15px]" : "text-[min(2.6vh,1.6vw)]"} ${selected.font === f ? "bg-ink text-cream" : "bg-white"}`}
            style={{ ...fontCss(f), fontStretch: !calm && f === "sans" ? "125%" : undefined, textTransform: "none", letterSpacing: "normal" }}
          >
            {brand.fonts.editor[f].label}
          </button>
        ))}
      </div>
      <ColorPicker value={selected.color} onChange={(c) => set({ color: c }, `colour:${selected.id}`)} />
      <div className="grid grid-cols-2 gap-2">
        <ChipButton color={calm ? "cream" : "cobalt"} onClick={onAdd} testId="add-another-text">
          ＋ {copy.newText}
        </ChipButton>
        <ChipButton color={calm ? "primary" : "butter"} onClick={onDone} testId="text-done">
          {copy.done}
        </ChipButton>
      </div>
    </div>
  );
}
