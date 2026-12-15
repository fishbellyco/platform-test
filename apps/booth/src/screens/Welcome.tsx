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
  // card height ~ 46vh, never wider than the column allows
  const scale = Math.min((window.innerHeight * 0.46) / layout.height, (window.innerWidth * 0.17) / layout.width);
  const cw = layout.width * scale;
  const ch = layout.height * scale;
  const [a, b, c, d] = brand.examples;
  const card = (ex: typeof a) => (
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

      {/* collectible cards: a fanned set, and one card slipping into a wallet */}
      <section className="pointer-events-none relative z-0 flex w-[54%] items-center justify-center">
        <div className="relative" style={{ width: cw * 2.6, height: ch * 1.55 }}>
          <div className="float absolute" style={{ left: 0, top: ch * 0.12, ["--r" as string]: `${a.rot}deg`, animationDelay: "-1s" }}>
            {card(a)}
          </div>
          <div className="float absolute" style={{ left: cw * 0.82, top: 0, zIndex: 2, ["--r" as string]: `${b.rot}deg`, animationDelay: "-3s" }}>
            {card(b)}
          </div>
          <div className="float absolute" style={{ left: cw * 1.62, top: ch * 0.18, ["--r" as string]: `${c.rot}deg`, animationDelay: "-5s" }}>
            {card(c)}
          </div>
          {/* wallet */}
          <div className="absolute" style={{ left: cw * 0.55, top: ch * 0.86, width: cw * 1.5, height: ch * 0.68, zIndex: 3 }}>
            <div className="deal absolute" style={{ left: cw * 0.25, bottom: ch * 0.3, ["--r" as string]: `${d.rot}deg`, ["--r0" as string]: "-14deg", ["--fx" as string]: "120px", ["--tx" as string]: "0px", ["--ty" as string]: `${ch * 0.55}px` }}>
              {card(d)}
            </div>
            <div className="absolute inset-x-0 bottom-0 flex h-[62%] flex-col items-center justify-center gap-[0.8vh] rounded-[10px] bg-sand card-shadow">
              <Logo size="text-[max(9px,1.1vh)]" />
              <span className="eyebrow text-[max(8px,0.9vh)] text-muted">Card wallet</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
