import { useMemo } from "react";
import { BigButton, Confetti, Logo, PoweredBy } from "../components/ui";
import { useStore } from "../state/store";
import { CardStage } from "../studio/CardStage";
import { formatCardDate, makeCardId } from "../config/card";
import { randomId } from "../lib/hooks";
import { sfx } from "../lib/sound";

export function Welcome() {
  const { dispatch, layout, brand } = useStore();
  const copy = brand.copy.welcome;
  const meta = useMemo(() => ({ date: formatCardDate(new Date()), cardId: makeCardId(Math.random, brand.cardIdPrefix) }), [brand]);
  const start = () => {
    sfx.go();
    // kiosk: go full screen on the first real customer tap (requires a user gesture)
    if (document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => undefined);
    dispatch({ type: "START", sessionId: randomId(), cardId: makeCardId(Math.random, brand.cardIdPrefix), now: Date.now() });
  };
  // three cards side by side with clear space between them: ~44vh tall, never wider than the column allows
  const scale = Math.min((window.innerHeight * 0.44) / layout.height, (window.innerWidth * 0.145) / layout.width);
  const cw = layout.width * scale;
  const ch = layout.height * scale;
  const gap = cw * 0.22;
  const shown = brand.examples.slice(0, 3);
  const card = (ex: (typeof shown)[number]) => (
    <div className="overflow-hidden card-shadow" style={{ width: cw, height: ch, borderRadius: layout.corner * scale }}>
      <CardStage design={ex.design} layout={layout} meta={meta} scale={scale} mode="view" />
    </div>
  );

  return (
    <div className="screen-in relative flex h-full w-full overflow-hidden bg-bg" onClick={start} data-testid="welcome">
      <Confetti seed={3} count={16} />
      <section className="relative z-10 flex w-[46%] flex-col justify-between py-[7vh] pl-[6vw]">
        <Logo size="text-[max(14px,2.2vh)]" className="self-start" />
        <div className="flex flex-col gap-[3.2vh]">
          <h1 className="display text-[min(7vw,13vh)]">{copy.title}</h1>
          <p className="editorial text-[min(2.6vw,4.4vh)] text-muted">{copy.subtitle}</p>
          <div className="mt-[2vh]">
            <BigButton silent testId="lets-snap" color="primary" className="pulse-ring wiggle px-[3.2vw] py-[2.6vh] text-[max(14px,1.9vh)]">
              {copy.cta}
            </BigButton>
          </div>
        </div>
        <div className="flex items-end justify-between pr-[4vw]">
          <span className="eyebrow text-[max(10px,1.2vh)] text-muted">{copy.tapHint}</span>
          <PoweredBy />
        </div>
      </section>

      {/* collectible cards: three finished examples, side by side */}
      <section className="pointer-events-none relative z-0 flex w-[54%] items-center justify-center">
        <div className="relative" style={{ width: cw * 3 + gap * 2, height: ch * 1.12 }}>
          {shown.map((ex, i) => (
            <div
              key={ex.design.frameId}
              className="float absolute"
              style={{
                left: i * (cw + gap),
                top: i === 1 ? 0 : ch * 0.1,
                ["--r" as string]: `${Math.max(-3, Math.min(3, ex.rot))}deg`,
                animationDelay: `${-2 * i - 1}s`,
              }}
            >
              {card(ex)}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
