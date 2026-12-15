import { useStore } from "../state/store";
import { canEdit, currentDesign } from "../state/machine";
import { CardStage } from "../studio/CardStage";
import { BigButton, Confetti, TextButton, TopBar } from "../components/ui";
import { formatClock, useNow } from "../lib/hooks";
import { useCardMeta, useViewport } from "./Studio";
import { useEffect } from "react";
import { useAuthorisedRetry } from "./Printing";
import { sfx } from "../lib/sound";

export function FinalPreview() {
  const { state, dispatch, layout, devMode, dev, brand } = useStore();
  const copy = brand.copy.preview;
  const calm = brand.motion === "calm";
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

  const compact = vp.compact;
  const scale = compact
    ? Math.min(vp.h * 0.5, ((vp.w * 0.7) / layout.width) * layout.height) / layout.height
    : Math.min(vp.h * 0.76, ((vp.w * 0.4) / layout.width) * layout.height) / layout.height;
  return (
    <div className={`screen-in relative flex h-full flex-col ${compact ? "safe-pad px-[6vw]" : "px-[4vw] py-[3.5vh]"} ${calm ? "bg-bg text-ink" : "bg-cobalt text-cream"}`} data-testid="preview">
      <Confetti seed={33} count={14} />
      <TopBar step="preview" />
      <div className={`relative z-10 flex min-h-0 flex-1 ${compact ? "flex-col gap-[2.4vh] pt-[2vh]" : ""}`}>
        <div className="flex flex-1 items-center justify-center">
          <div
            className="pop-in overflow-hidden card-shadow"
            style={{ borderRadius: layout.corner * scale, transform: calm ? undefined : "rotate(-3deg)", width: layout.width * scale, height: layout.height * scale }}
            data-testid="final-card"
          >
            <CardStage design={design} layout={layout} meta={meta} scale={scale} mode="view" />
          </div>
        </div>
        <aside className={`flex flex-col justify-center ${compact ? "items-stretch gap-[1.6vh] text-center" : "w-[42vw] gap-[3vh]"}`}>
          <div>
            <h1 className={`display leading-[1.02] ${compact ? "text-[min(8vw,4.2vh)]" : "text-[min(8.4vh,4.8vw)]"}`}>{copy.title}</h1>
            <p className={`mt-[1vh] ${compact ? "editorial text-[15px] text-muted" : calm ? "editorial text-[min(3.4vh,2vw)] text-muted" : "editorial text-[4vh] text-butter"}`}>{copy.subtitle}</p>
          </div>
          {s.locked && !failedBefore && <div className={`text-[max(13px,1.9vh)] ${calm ? "text-muted" : "font-bold"}`}>{copy.timeUp}</div>}
          <BigButton
            color={calm ? "primary" : "cherry"}
            className={compact ? "w-full py-[2.2vh] text-[14px]" : calm ? "self-start px-[4vw] py-[2.8vh] text-[max(14px,2.1vh)]" : "py-7 text-[5.2vh]"}
            testId="print"
            onClick={() => {
              if (failedBefore) return retry.request();
              sfx.go();
              dispatch({ type: "PRINT_START", simulated: devMode && dev.printOutcome !== "real" });
            }}
          >
            {failedBefore ? copy.retry : copy.print}
          </BigButton>
          {failedBefore && <div className={`text-[max(13px,1.9vh)] ${calm ? "text-muted" : "font-bold"}`}>{copy.needsTeam}</div>}
          {retry.pad}
          {editable && !failedBefore && (
            <TextButton className={`${compact ? "self-center" : "self-start"} border-b border-current pb-1`} onClick={() => dispatch({ type: "BACK_TO_EDITOR", now: Date.now() })} testId="back-to-editor">
              {copy.keepEditing(formatClock(remaining))}
            </TextButton>
          )}
        </aside>
      </div>
    </div>
  );
}
