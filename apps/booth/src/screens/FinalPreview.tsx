import { useStore } from "../state/store";
import { canEdit, currentDesign } from "../state/machine";
import { CardStage } from "../studio/CardStage";
import { BigButton, ChipButton, Confetti, Logo } from "../components/ui";
import { formatClock, useNow } from "../lib/hooks";
import { useCardMeta, useViewport } from "./Studio";
import { useEffect } from "react";
import { useAuthorisedRetry } from "./Printing";
import { sfx } from "../lib/sound";

export function FinalPreview() {
  const { state, dispatch, layout, devMode, dev } = useStore();
  const s = state.session!;
  const design = currentDesign(s)!;
  const meta = useCardMeta();
  const now = useNow(500);
  const vp = useViewport();
  const editable = canEdit(s, now);
  const remaining = (s.studioDeadline ?? now) - now;
  const failedBefore = s.print.status === "failed";
  const retry = useAuthorisedRetry();

  useEffect(() => {
    if (!s.locked && s.studioDeadline !== null && now >= s.studioDeadline) dispatch({ type: "TIMER_EXPIRED", now });
  }, [now, s.locked, s.studioDeadline, dispatch]);

  const scale = Math.min(vp.h * 0.8, ((vp.w * 0.4) / layout.width) * layout.height) / layout.height;
  return (
    <div className="screen-in relative flex h-full bg-cobalt text-cream" data-testid="preview">
      <Confetti seed={33} count={14} />
      <div className="relative z-10 flex flex-1 items-center justify-center">
        <div
          className="pop-in overflow-hidden card-shadow"
          style={{ borderRadius: layout.corner * scale, transform: "rotate(-3deg)", width: layout.width * scale, height: layout.height * scale }}
          data-testid="final-card"
        >
          <CardStage design={design} layout={layout} meta={meta} scale={scale} mode="view" />
        </div>
      </div>
      <aside className="relative z-10 flex w-[44vw] flex-col justify-center gap-[3.4vh] pr-[5vw]">
        <Logo size="text-xl" />
        <h1 className="display text-[10vh] leading-[0.88]">
          Ready to
          <br />
          <span className="editorial normal-case text-butter">make it real?</span>
        </h1>
        {s.locked && !failedBefore && <div className="text-[2.4vh] font-bold">Time's up, and it looks amazing. Your design is saved.</div>}
        <BigButton
          color="cherry"
          className="py-7 text-[5.2vh]"
          testId="print"
          onClick={() => {
            if (failedBefore) return retry.request();
            sfx.go();
            dispatch({ type: "PRINT_START", simulated: devMode && dev.printOutcome !== "real" });
          }}
        >
          {failedBefore ? "Retry print" : "Print my card"}
        </BigButton>
        {failedBefore && <div className="text-[2.2vh] font-bold">A team member needs to approve the retry.</div>}
        {retry.pad}
        {editable && !failedBefore && (
          <ChipButton color="butter" className="self-start text-[2.2vh]" onClick={() => dispatch({ type: "BACK_TO_EDITOR", now: Date.now() })} testId="back-to-editor">
            ← Keep editing ({formatClock(remaining)} left)
          </ChipButton>
        )}
      </aside>
    </div>
  );
}
