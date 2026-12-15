import { useEffect, useRef } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { CardStage } from "../studio/CardStage";
import { BigButton, Confetti, Logo } from "../components/ui";
import { useNow } from "../lib/hooks";
import { useCardMeta, useViewport } from "./Studio";

export function Done() {
  const { state, dispatch, layout, settings } = useStore();
  const s = state.session!;
  const design = currentDesign(s)!;
  const meta = useCardMeta();
  const vp = useViewport();
  const now = useNow(250);
  const startedAt = useRef(Date.now());
  const left = Math.max(0, Math.ceil(settings.timing.doneResetSec - (now - startedAt.current) / 1000));

  useEffect(() => {
    if (left <= 0) dispatch({ type: "RESET" });
  }, [left, dispatch]);

  const scale = (vp.h * 0.5) / layout.height;
  const cardW = layout.width * scale;
  const cardH = layout.height * scale;
  return (
    <div className="screen-in relative flex h-full bg-cherry text-cream" data-testid="done">
      <Confetti seed={77} count={22} />
      <div className="relative z-10 flex flex-1 items-end justify-center pb-[8vh]">
        {/* wallet */}
        <div className="relative" style={{ width: cardW * 1.5, height: cardH * 0.95 }}>
          <div className="absolute inset-x-0 bottom-0 h-full rounded-[30px] border-[5px] border-ink bg-ink" />
          <div className="absolute left-1/2 -translate-x-1/2" style={{ bottom: cardH * 0.18, animation: "into-wallet 2.2s cubic-bezier(.3,.8,.3,1) .3s both" }}>
            <div className="overflow-hidden card-shadow" style={{ width: cardW, height: cardH, borderRadius: layout.corner * scale }}>
              <CardStage design={design} layout={layout} meta={meta} scale={scale} mode="view" />
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex h-[58%] flex-col items-center justify-center rounded-[26px] border-[5px] border-ink bg-bubblegum text-ink shadow-[0_12px_0_#1b0f14]">
            <Logo size="text-[2vh]" />
            <span className="editorial mt-1 text-[2.4vh]">collectible wallet</span>
            <div className="mt-3 h-1 w-2/3 rounded-full bg-ink/20" />
          </div>
        </div>
      </div>
      <aside className="relative z-10 flex w-[46vw] flex-col justify-center gap-[3vh] pr-[5vw]">
        {s.print.simulated && (
          <div className="relative z-20 rounded-xl border-4 border-dashed border-butter bg-cherry p-3 font-black text-butter" data-testid="simulated-banner">
            DEV SIMULATION · nothing was printed
          </div>
        )}
        <h1 className="display text-[min(10.5vh,5.2vw)] leading-[0.86]">
          You've been
          <br />
          collected.
        </h1>
        <p className="editorial text-[4vh] text-butter">New nails. New memory. New collectible.</p>
        <p className="text-[2.6vh] font-bold">Grab your card from the printer and pop it in your Fishbelly wallet!</p>
        <BigButton color="cream" className="self-start" onClick={() => dispatch({ type: "RESET" })} testId="finish">
          All done ({left})
        </BigButton>
      </aside>
    </div>
  );
}
