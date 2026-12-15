import { useEffect, useState } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { CardStage } from "../studio/CardStage";
import { renderCard } from "../studio/exportCard";
import { runPrint } from "../print/printClient";
import { BigButton, Logo, Star } from "../components/ui";
import { hasApprovedLogo } from "../brands";
import { PinPad } from "../components/PinPad";
import { hashPin } from "../config/settings";
import { useCardMeta, useViewport } from "./Studio";
import { sfx } from "../lib/sound";
import { log } from "../lib/log";

/** Attempts already started (guards against double submission, e.g. React StrictMode re-running effects). */
const started = new Set<string>();

/** Staff PIN (when configured) before a failed print may be sent again. */
export function useAuthorisedRetry() {
  const { settings, dispatch, devMode, dev } = useStore();
  const [asking, setAsking] = useState(false);
  const simulated = devMode && dev.printOutcome !== "real";
  const go = () => dispatch({ type: "PRINT_START", authorised: true, simulated });
  const request = () => (settings.printer.retryRequiresPin ? setAsking(true) : go());
  const pad = asking ? (
    <PinPad
      title="Retry print"
      subtitle="Team member PIN"
      check={(pin) => hashPin(pin) === settings.adminPinHash}
      onCancel={() => setAsking(false)}
      onSuccess={() => {
        setAsking(false);
        go();
      }}
    />
  ) : null;
  return { request, pad };
}

export function Printing() {
  const { state, dispatch, layout, settings, devMode, dev, brand } = useStore();
  const copy = brand.copy.printing;
  const calm = brand.motion === "calm";
  const s = state.session!;
  const p = s.print;
  const design = currentDesign(s)!;
  const meta = useCardMeta();
  const vp = useViewport();
  const retry = useAuthorisedRetry();

  useEffect(() => {
    if (p.status !== "rendering") return;
    const key = `${s.cardId}#${p.attempts}`;
    if (started.has(key)) return;
    started.add(key);
    (async () => {
      try {
        const simulate = devMode && dev.printOutcome !== "real" ? dev.printOutcome : null;
        // the partner's artwork must not go to a real printer with a placeholder logo
        if (!simulate && !hasApprovedLogo(brand) && !settings.printer.allowPlaceholderBranding)
          throw new Error(
            `Printing is blocked: the approved ${brand.name} logo has not been installed. Staff: add the logo files, or allow placeholder branding in Admin › Brand.`,
          );
        const image = await renderCard(design, layout, meta, settings.printer.format);
        const outcome = await runPrint({
          printer: settings.printer,
          card: settings.card,
          jobKey: s.cardId,
          attempt: p.attempts,
          image,
          simulate,
          onStatus: (status, jobId) => dispatch({ type: "PRINT_PROGRESS", status, jobId }),
        });
        if (outcome === "needs-confirmation") dispatch({ type: "PRINT_PROGRESS", status: "awaiting-confirmation" });
        else {
          sfx.success();
          dispatch({ type: "PRINT_SUCCEEDED" });
        }
      } catch (e) {
        log("error", "print", e);
        sfx.error();
        dispatch({ type: "PRINT_FAILED", error: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, [p.status, p.attempts]); // eslint-disable-line react-hooks/exhaustive-deps

  const compact = vp.compact;
  const scale = (vp.h * (compact ? 0.36 : 0.42)) / layout.height;
  const cardW = layout.width * scale;
  const cardH = layout.height * scale;

  const heading = (t: string, cls = "") => <h1 className={`display leading-[1.02] ${cls}`}>{t}</h1>;

  if (p.status === "failed")
    return (
      <div className={`screen-in flex h-full flex-col items-center justify-center gap-[3vh] ${compact ? "px-[7vw]" : "px-[10vw]"} text-center ${calm ? "bg-bg" : "bg-butter"}`} data-testid="print-failed">
        <Logo size="text-[max(14px,2vh)]" />
        {heading(copy.failedTitle, compact ? "text-[min(8vw,4.4vh)]" : "text-[min(7.6vh,4.4vw)]")}
        <p className={`${compact ? "" : "max-w-[50vw]"} text-[max(14px,2.2vh)] ${calm ? "text-muted" : "font-bold"}`}>{copy.failedBody}</p>
        <p className={`${compact ? "" : "max-w-[60vw]"} text-[max(11px,1.6vh)] opacity-60`} data-testid="print-error">
          {p.error}
        </p>
        <div className={compact ? "flex w-full flex-col gap-3" : "flex gap-6"}>
          <BigButton color={calm ? "primary" : "cherry"} className={calm ? "py-[2.4vh] text-[max(13px,1.9vh)]" : ""} onClick={retry.request} testId="print-retry">
            {copy.retry}
          </BigButton>
          <BigButton color={calm ? "secondary" : "cream"} className={calm ? "py-[2.4vh] text-[max(13px,1.9vh)]" : ""} onClick={() => dispatch({ type: "PRINT_BACK_TO_PREVIEW" })} testId="print-back">
            {copy.seeCard}
          </BigButton>
        </div>
        {retry.pad}
      </div>
    );

  if (p.status === "awaiting-confirmation")
    return (
      <div className={`screen-in flex h-full flex-col items-center justify-center gap-[4vh] ${compact ? "px-[7vw]" : "px-[10vw]"} text-center ${calm ? "bg-sand" : "bg-blush"}`} data-testid="print-confirm">
        {heading(copy.confirmTitle, compact ? "text-[min(8vw,4.4vh)]" : "text-[min(7.6vh,4.4vw)]")}
        <p className={`text-[max(13px,2vh)] ${calm ? "text-muted" : "font-bold opacity-70"}`}>
          {settings.printer.mode === "download" ? "The print file was exported." : "The card was sent through the system print dialog."} {copy.confirmBody}
        </p>
        <div className={compact ? "flex w-full flex-col gap-3" : "flex gap-6"}>
          <BigButton
            color={calm ? "primary" : "mint"}
            className={calm ? "py-[2.4vh] text-[max(13px,1.9vh)]" : ""}
            onClick={() => {
              sfx.success();
              dispatch({ type: "PRINT_SUCCEEDED" });
            }}
            testId="print-yes"
          >
            {copy.confirmYes}
          </BigButton>
          <BigButton
            color={calm ? "secondary" : "cream"}
            className={calm ? "py-[2.4vh] text-[max(13px,1.9vh)]" : ""}
            onClick={() => dispatch({ type: "PRINT_FAILED", error: "Card did not come out of the printer" })}
            testId="print-no"
          >
            {copy.confirmNo}
          </BigButton>
        </div>
      </div>
    );

  return (
    <div className={`screen-in flex h-full flex-col items-center justify-center gap-[3vh] ${calm ? "bg-bg" : "bg-bubblegum"}`} data-testid="printing">
      {devMode && dev.printOutcome !== "real" && (
        <div className="fixed left-0 right-0 top-0 bg-[repeating-linear-gradient(45deg,#ffe98a,#ffe98a_20px,#1b0f14_20px,#1b0f14_40px)] py-2 text-center">
          <span className="rounded bg-cream px-3 py-1 font-black">DEV SIMULATION · nothing is being printed</span>
        </div>
      )}
      {/* printer */}
      <div className="relative flex flex-col items-center">
        {calm ? (
          <div className="relative z-10 flex h-[9vh] w-[min(44vh,84vw)] items-end justify-center rounded-[4px] bg-ink">
            <span className="absolute left-5 top-[2vh] h-1.5 w-1.5 rounded-full bg-olive" />
            <div className="mb-[1.6vh] h-[6px] rounded-full bg-black/70" style={{ width: cardW + 24 }} />
          </div>
        ) : (
          <div className="relative z-10 flex h-[16vh] w-[44vh] items-end justify-center rounded-t-[30px] rounded-b-[14px] border-[5px] border-ink bg-cream shadow-[0_10px_0_#1b0f14]">
            <div className="absolute left-6 top-5 flex gap-2">
              <span className="h-4 w-4 animate-pulse rounded-full bg-mint" />
              <span className="h-4 w-4 rounded-full bg-butter" />
            </div>
            <Star className="spin-slow absolute right-6 top-4 h-8 w-8 text-cherry" />
            <div className="mb-4 h-4 rounded-full bg-ink" style={{ width: cardW + 24 }} />
          </div>
        )}
        <div className={`relative overflow-hidden ${calm ? "-mt-[1.6vh]" : "-mt-[2.6vh]"}`} style={{ width: cardW + 10, height: cardH + 10 }}>
          <div
            className="mx-auto overflow-hidden card-shadow"
            style={{ width: cardW, height: cardH, borderRadius: layout.corner * scale, animation: `print-out ${calm ? "7s" : "5.5s"} cubic-bezier(.4,.1,.3,1) both` }}
          >
            <CardStage design={design} layout={layout} meta={meta} scale={scale} mode="view" />
          </div>
        </div>
      </div>
      {heading(copy.title, `text-center ${compact ? "px-[6vw] text-[min(8vw,4.4vh)]" : "text-[min(6.4vh,3.8vw)]"}`)}
      <p className={`text-[max(12px,1.8vh)] ${calm ? "eyebrow text-muted" : "font-bold opacity-70"}`} data-testid="print-status">
        {p.status === "rendering" ? copy.steps.rendering : p.status === "submitting" ? copy.steps.submitting : copy.steps.printing}
      </p>
    </div>
  );
}
