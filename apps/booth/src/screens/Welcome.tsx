import { useMemo } from "react";
import { BigButton, Confetti, Logo, Star } from "../components/ui";
import { useStore } from "../state/store";
import { CardStage } from "../studio/CardStage";
import type { Design } from "../studio/design";
import { formatCardDate, makeCardId } from "../config/card";
import { randomId } from "../lib/hooks";
import { sfx } from "../lib/sound";

const EXAMPLES: { design: Design; rot: number }[] = [
  {
    rot: -9,
    design: {
      frameId: "gingham",
      frameColors: { primary: "#e8112d", secondary: "#fff8e7" },
      photos: ["/poses/main-character.jpg"],
      elements: [
        { id: "a", kind: "sticker", stickerId: "cherries", x: 44, y: 54, rotation: 12, scale: 0.9 },
        { id: "b", kind: "text", text: "cherry on top", font: "serif", color: "#e8112d", x: 27, y: 66, rotation: -4, scale: 1.05 },
        { id: "c", kind: "sticker", stickerId: "sparkle", x: 10, y: 16, rotation: 0, scale: 0.55 },
      ],
    },
  },
  {
    rot: 6,
    design: {
      frameId: "stars",
      frameColors: { primary: "#2340ff", secondary: "#ffe98a" },
      photos: ["/poses/double-take.jpg"],
      elements: [
        { id: "a", kind: "text", text: "BESTIES", font: "sans", color: "#ffe98a", x: 27, y: 67, rotation: -3, scale: 1.2 },
        { id: "b", kind: "sticker", stickerId: "disco", x: 45, y: 72, rotation: 8, scale: 0.6 },
        { id: "c", kind: "sticker", stickerId: "heart", x: 9, y: 54, rotation: -16, scale: 0.55 },
      ],
    },
  },
  {
    rot: -4,
    design: {
      frameId: "fishbelly",
      frameColors: { primary: "#ffb8d9", secondary: "#e8112d" },
      photos: ["/poses/show-off.jpg"],
      elements: [
        { id: "a", kind: "sticker", stickerId: "fish", x: 40, y: 70, rotation: -8, scale: 1.1 },
        { id: "b", kind: "sticker", stickerId: "nailed-it", x: 20, y: 64, rotation: -6, scale: 1.25 },
      ],
    },
  },
  {
    rot: 10,
    design: {
      frameId: "film",
      frameColors: { primary: "#1b0f14", secondary: "#ffe98a" },
      photos: ["/poses/hold-me.jpg"],
      elements: [
        { id: "a", kind: "text", text: "hold me", font: "serif", color: "#ffb8d9", x: 27, y: 66, rotation: 0, scale: 1.4 },
        { id: "b", kind: "sticker", stickerId: "bow", x: 45, y: 13, rotation: 14, scale: 0.6 },
        { id: "c", kind: "sticker", stickerId: "xoxo", x: 27, y: 74, rotation: 0, scale: 0.8 },
      ],
    },
  },
];

export function Welcome() {
  const { dispatch, layout } = useStore();
  const meta = useMemo(() => ({ date: formatCardDate(new Date()), cardId: makeCardId() }), []);
  const start = () => {
    sfx.go();
    // kiosk: go full screen on the first real customer tap (requires a user gesture)
    if (document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => undefined);
    dispatch({ type: "START", sessionId: randomId(), cardId: makeCardId(), now: Date.now() });
  };
  const scale = Math.min(window.innerHeight * 0.0062, window.innerWidth * 0.0034);
  return (
    <div className="screen-in relative flex h-full w-full overflow-hidden bg-bubblegum" onClick={start} data-testid="welcome">
      <Confetti seed={3} count={16} />
      <div className="pointer-events-none absolute -left-[8vw] top-[-10vh] h-[60vh] w-[60vh] rounded-full bg-butter/70" />
      <div className="pointer-events-none absolute bottom-[-20vh] right-[28vw] h-[50vh] w-[50vh] rounded-full bg-cherry/90" />
      <section className="relative z-10 flex w-[48%] flex-col justify-center gap-8 pl-[5vw]">
        <Logo size="text-[2.4vw]" />
        <h1 className="display text-[7.4vw] leading-[0.86]">
          Good nails
          <br />
          deserve a
          <br />
          <span className="editorial normal-case text-cherry">little photoshoot.</span>
        </h1>
        <div>
          <BigButton
            silent
            testId="lets-snap"
            className="pulse-ring wiggle px-16 py-7 text-[3.2vw]"
          >
            Let's snap!
          </BigButton>
        </div>
      </section>
      <section className="relative z-0 flex w-[52%] items-center justify-center">
        <Star className="spin-slow absolute h-[70vh] w-[70vh] text-cream/50" />
        <div className="relative grid grid-cols-2 gap-[2vw]">
          {EXAMPLES.map((ex, i) => (
            <div
              key={i}
              className="float overflow-hidden rounded-[14px] card-shadow"
              style={{ ["--r" as string]: `${ex.rot}deg`, animationDelay: `${-i * 1.3}s`, marginTop: i % 2 ? "6vh" : 0 }}
            >
              <CardStage design={ex.design} layout={layout} meta={meta} scale={scale} mode="view" />
            </div>
          ))}
        </div>
      </section>
      <div className="absolute bottom-0 left-0 right-0 z-10 overflow-hidden border-t-4 border-ink bg-ink py-3 text-cream">
        <div className="marquee display flex w-[200%] whitespace-nowrap text-2xl">
          {Array.from({ length: 2 }, (_, k) => (
            <span key={k} className="flex w-1/2 justify-around">
              <span>★ snap your set</span>
              <span className="text-butter">★ make it yours</span>
              <span>★ print a collectible</span>
              <span className="text-bubblegum">★ collect them all</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
