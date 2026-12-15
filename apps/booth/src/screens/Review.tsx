import { useStore } from "../state/store";
import { isFinalRetakeNext, retakesLeft } from "../state/machine";
import { BigButton, Confetti, TopBar } from "../components/ui";
import { frameFor } from "../brands";
import { sfx } from "../lib/sound";
import { useViewport } from "../lib/hooks";

export function Review() {
  const { state, dispatch, settings, brand } = useStore();
  const copy = brand.copy.review;
  const calm = brand.motion === "calm";
  const { compact } = useViewport();
  const s = state.session!;
  const max = settings.timing.maxRetakes;
  const left = retakesLeft(s, max);
  const sel = s.selectedPhoto ?? s.photos.length - 1;
  const photo = s.photos[sel];
  const warn = isFinalRetakeNext(s, max);

  const approve = () => {
    sfx.success();
    const off = settings.library.disabledFrames;
    const frameId = !off.includes(brand.defaultFrame) ? brand.defaultFrame : (brand.frames.find((f) => !off.includes(f.id))?.id ?? brand.defaultFrame);
    dispatch({
      type: "APPROVE",
      now: Date.now(),
      studioMs: settings.timing.studioSec * 1000,
      frameId,
      frameColors: frameFor(frameId, brand).defaults,
    });
  };

  return (
    <div className={`screen-in relative flex h-full flex-col ${compact ? "safe-pad px-[6vw]" : "px-[4vw] py-[3.5vh]"} ${calm ? "bg-bg" : "bg-butter"}`} data-testid="review">
      <Confetti seed={21} count={10} />
      <TopBar step="review" />
      <div className={`relative z-10 flex min-h-0 flex-1 ${compact ? "flex-col gap-[2vh] pt-[2vh]" : ""}`}>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <figure className={`pop-in relative flex max-h-full bg-surface p-[1.4vh] pb-[6vh] card-shadow ${calm ? "" : "rotate-[-2deg] rounded-[18px] border-[5px] border-ink"}`}>
            <img
              key={photo.id}
              src={photo.url}
              alt="Your photo"
              className={`object-contain ${compact ? "max-h-full max-w-[74vw]" : "h-[68vh] max-w-[50vw]"} ${calm ? "" : "rounded-[10px]"}`}
              style={{ aspectRatio: photo.width / photo.height }}
              draggable={false}
              data-testid="review-photo"
            />
            <figcaption className={`absolute bottom-[1.6vh] left-0 right-0 text-center ${calm ? "eyebrow text-[max(10px,1.2vh)] text-muted" : "editorial text-[3.4vh]"}`}>
              {copy.shotOf(sel + 1, s.photos.length)}
            </figcaption>
          </figure>
        </div>
        <aside className={`flex flex-col justify-center ${compact ? "gap-[1.4vh]" : "w-[36vw] gap-[2.6vh]"}`}>
          <h1 className={`display leading-[1.02] ${compact ? "text-center text-[min(8vw,4.2vh)]" : "text-[min(8vh,4.6vw)]"}`}>{copy.title}</h1>
          {warn && (
            <div className={calm ? "border-l-2 border-accent py-1 pl-4" : "wiggle rounded-3xl border-4 border-ink bg-cherry px-5 py-3 text-center text-cream"} data-testid="last-warning">
              <span className={calm ? "editorial text-[2.8vh] text-accent" : "display text-[3vh]"}>{copy.lastShot}</span>
            </div>
          )}
          <BigButton color={calm ? "primary" : "cherry"} className={calm ? "py-[2.6vh] text-[max(14px,2vh)]" : "py-6 text-[5vh]"} onClick={approve} testId="love-it">
            {copy.love}
          </BigButton>
          <BigButton
            color={calm ? "secondary" : "cream"}
            className={calm ? "py-[2.2vh] text-[max(13px,1.8vh)]" : "py-4 text-[3.4vh]"}
            disabled={left === 0}
            onClick={() => dispatch({ type: "RETAKE", maxRetakes: max })}
            testId="retake"
          >
            {left === 0 ? copy.noRetakes : copy.retake}
          </BigButton>
          <div className={`text-center ${calm ? "text-[max(12px,1.6vh)] text-muted" : "text-[2.4vh] font-bold"}`} data-testid="retakes-left">
            {left === 0 ? copy.pickFavourite : copy.retakesLeft(left)}
          </div>
          {s.photos.length > 1 && (
            <div className="flex justify-center gap-3" data-testid="photo-strip">
              {s.photos.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => {
                    sfx.tap();
                    dispatch({ type: "SELECT_PHOTO", index: i });
                  }}
                  className={`${compact ? "h-[7vh]" : "h-[11vh]"} overflow-hidden transition-all duration-300 ${
                    calm
                      ? `border ${i === sel ? "border-ink opacity-100" : "border-transparent opacity-55"}`
                      : `rounded-xl border-4 ${i === sel ? "scale-110 border-cherry" : "border-ink opacity-70"}`
                  }`}
                  style={{ aspectRatio: p.width / p.height }}
                  data-testid={`thumb-${i}`}
                >
                  <img src={p.url} alt="" className="h-full w-full object-cover" draggable={false} />
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
