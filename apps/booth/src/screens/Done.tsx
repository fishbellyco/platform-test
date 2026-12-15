import { useEffect, useRef } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { CardStage } from "../studio/CardStage";
import { BigButton, Confetti, Logo, PoweredBy } from "../components/ui";
import { useNow } from "../lib/hooks";
import { useCardMeta, useViewport } from "./Studio";

export function Done() {
  const { state, dispatch, layout, settings, brand } = useStore();
  const copy = brand.copy.done;
  const calm = brand.motion === "calm";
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

  const compact = vp.compact;
  const scale = (vp.h * (compact ? 0.3 : 0.5)) / layout.height;
  const cardW = layout.width * scale;
  const cardH = layout.height * scale;
  return (
    <div className={`screen-in relative flex h-full ${compact ? "safe-pad flex-col" : ""} ${calm ? "bg-bg text-ink" : "bg-cherry text-cream"}`} data-testid="done">
      <Confetti seed={77} count={22} />
      <div className={`relative z-10 flex flex-1 items-end justify-center ${compact ? "pb-[3vh]" : "pb-[10vh]"}`}>
        {/* wallet */}
        <div className="relative" style={{ width: cardW * 1.5, height: cardH * 0.95 }}>
          <div className={`absolute inset-x-0 bottom-0 h-full ${calm ? "rounded-[6px] bg-ink/90" : "rounded-[30px] border-[5px] border-ink bg-ink"}`} />
          <div
            className="absolute left-1/2 -translate-x-1/2"
            style={{ bottom: cardH * 0.18, animation: calm ? "into-wallet-calm 2.6s cubic-bezier(.4,0,.2,1) .3s both" : "into-wallet 2.2s cubic-bezier(.3,.8,.3,1) .3s both" }}
          >
            <div className="overflow-hidden card-shadow" style={{ width: cardW, height: cardH, borderRadius: layout.corner * scale }}>
              <CardStage design={design} layout={layout} meta={meta} scale={scale} mode="view" />
            </div>
          </div>
          <div
            className={`absolute inset-x-0 bottom-0 flex h-[58%] flex-col items-center justify-center ${
              calm ? "rounded-[6px] bg-sand text-ink shadow-[0_18px_40px_-20px_rgba(36,35,33,0.45)]" : "rounded-[26px] border-[5px] border-ink bg-bubblegum text-ink shadow-[0_12px_0_#1b0f14]"
            }`}
          >
            <Logo size="text-[2vh]" />
            <div className={`mt-3 h-px w-2/3 ${calm ? "bg-ink/20" : "h-1 rounded-full bg-ink/20"}`} />
          </div>
        </div>
      </div>
      <aside className={`relative z-10 flex flex-col justify-center ${compact ? "items-center gap-[1.6vh] px-[7vw] text-center" : "w-[46vw] gap-[3vh] pr-[5vw]"}`}>
        {s.print.simulated && (
          <div className="relative z-20 border-2 border-dashed border-error bg-surface p-3 font-mono text-[max(12px,1.6vh)] text-error" data-testid="simulated-banner">
            DEV SIMULATION · nothing was printed
          </div>
        )}
        {calm && !compact && <Logo size="text-[max(14px,2.2vh)]" />}
        <h1 className={`display leading-[0.98] ${compact ? "text-[min(9vw,4.8vh)]" : "text-[min(10vh,5.2vw)]"}`}>{copy.title}</h1>
        <p className={`editorial ${compact ? "text-[16px] text-muted" : calm ? "text-[min(3.8vh,2.2vw)] text-muted" : "text-[4vh] text-butter"}`}>{copy.subtitle}</p>
        <p className={`text-[max(13px,2vh)] ${calm ? "" : "font-bold"}`}>{copy.body}</p>
        <BigButton
          color={calm ? "secondary" : "cream"}
          className={`${compact ? "w-full" : "self-start"} ${calm ? "px-[3vw] py-[2.2vh] text-[max(13px,1.8vh)]" : ""}`}
          onClick={() => dispatch({ type: "RESET" })}
          testId="finish"
        >
          {copy.finish(left)}
        </BigButton>
        <PoweredBy className={compact ? "mt-[1vh]" : "mt-[3vh]"} />
      </aside>
    </div>
  );
}
