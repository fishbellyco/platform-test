import { useEffect, useState } from "react";
import { useStore } from "../state/store";
import { currentDesign } from "../state/machine";
import { CardStage } from "../studio/CardStage";
import { renderCard } from "../studio/exportCard";
import { runPrint } from "../print/printClient";
import { BigButton, Logo, Star } from "../components/ui";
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
  const { state, dispatch, layout, settings, devMode, dev } = useStore();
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
        const image = await renderCard(design, layout, meta, settings.printer.format);
        const outcome = await runPrint({
          printer: settings.printer,
          card: settings.card,
          jobKey: s.cardId,
          attempt: p.attempts,
          image,
          simulate: devMode && dev.printOutcome !== "real" ? dev.printOutcome : null,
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

  const scale = (vp.h * 0.42) / layout.height;
  const cardW = layout.width * scale;
  const cardH = layout.height * scale;

  if (p.status === "failed")
    return (
      <div className="screen-in flex h-full flex-col items-center justify-center gap-[3vh] bg-butter text-center" data-testid="print-failed">
        <Logo size="text-xl" />
        <h1 className="display text-[9vh] leading-[0.9]">
          Uh oh!
          <br />
          <span className="editorial normal-case text-cherry">The printer needs a hand.</span>
        </h1>
        <p className="max-w-[50vw] text-[2.6vh] font-bold">Don't worry, your card is safe. Please ask a team member to help.</p>
        <p className="text-[1.8vh] opacity-60" data-testid="print-error">{p.error}</p>
        <div className="flex gap-6">
          <BigButton color="cherry" onClick={retry.request} testId="print-retry">
            Retry print
          </BigButton>
          <BigButton color="cream" onClick={() => dispatch({ type: "PRINT_BACK_TO_PREVIEW" })} testId="print-back">
            See my card
          </BigButton>
        </div>
        {retry.pad}
      </div>
    );

  if (p.status === "awaiting-confirmation")
    return (
      <div className="screen-in flex h-full flex-col items-center justify-center gap-[4vh] bg-blush text-center" data-testid="print-confirm">
        <h1 className="display text-[8vh] leading-[0.9]">
          Did your card
          <br />
          <span className="editorial normal-case text-cherry">come out?</span>
        </h1>
        <p className="text-[2.2vh] font-bold opacity-70">
          {settings.printer.mode === "download" ? "The print file was exported." : "The card was sent through the system print dialog."} Please check the printer.
        </p>
        <div className="flex gap-6">
          <BigButton color="mint" onClick={() => { sfx.success(); dispatch({ type: "PRINT_SUCCEEDED" }); }} testId="print-yes">
            Yes, got it!
          </BigButton>
          <BigButton color="cream" onClick={() => dispatch({ type: "PRINT_FAILED", error: "Card did not come out of the printer" })} testId="print-no">
            No, it didn't
          </BigButton>
        </div>
      </div>
    );

  return (
    <div className="screen-in flex h-full flex-col items-center justify-center gap-[3vh] bg-bubblegum" data-testid="printing">
      {devMode && dev.printOutcome !== "real" && (
        <div className="fixed left-0 right-0 top-0 bg-[repeating-linear-gradient(45deg,#ffe98a,#ffe98a_20px,#1b0f14_20px,#1b0f14_40px)] py-2 text-center">
          <span className="rounded bg-cream px-3 py-1 font-black">DEV SIMULATION · nothing is being printed</span>
        </div>
      )}
      {/* printer */}
      <div className="relative flex flex-col items-center">
        <div className="relative z-10 flex h-[16vh] w-[44vh] items-end justify-center rounded-t-[30px] rounded-b-[14px] border-[5px] border-ink bg-cream shadow-[0_10px_0_#1b0f14]">
          <div className="absolute left-6 top-5 flex gap-2">
            <span className="h-4 w-4 animate-pulse rounded-full bg-mint" />
            <span className="h-4 w-4 rounded-full bg-butter" />
          </div>
          <Star className="spin-slow absolute right-6 top-4 h-8 w-8 text-cherry" />
          <div className="mb-4 h-4 rounded-full bg-ink" style={{ width: cardW + 24 }} />
        </div>
        <div className="relative -mt-[2.6vh] overflow-hidden" style={{ width: cardW + 10, height: cardH + 10 }}>
          <div
            className="mx-auto overflow-hidden card-shadow"
            style={{ width: cardW, height: cardH, borderRadius: layout.corner * scale, animation: "print-out 5.5s cubic-bezier(.4,.1,.3,1) both" }}
          >
            <CardStage design={design} layout={layout} meta={meta} scale={scale} mode="view" />
          </div>
        </div>
      </div>
      <h1 className="display text-center text-[6vh] leading-[0.95]">
        A little masterpiece
        <br />
        <span className="editorial normal-case">is on its way…</span>
      </h1>
      <p className="text-[2vh] font-bold opacity-70" data-testid="print-status">
        {p.status === "rendering" ? "Getting your card ready" : p.status === "submitting" ? "Sending to the printer" : "Printing"}
      </p>
    </div>
  );
}
