import { useStore } from "../state/store";
import { isFinalRetakeNext, retakesLeft } from "../state/machine";
import { BigButton, Confetti, Logo, Star } from "../components/ui";
import { DEFAULT_FRAME, FRAME_BY_ID, FRAMES } from "../studio/frames";
import { sfx } from "../lib/sound";

export function Review() {
  const { state, dispatch, settings } = useStore();
  const s = state.session!;
  const max = settings.timing.maxRetakes;
  const left = retakesLeft(s, max);
  const sel = s.selectedPhoto ?? s.photos.length - 1;
  const photo = s.photos[sel];
  const warn = isFinalRetakeNext(s, max);

  const approve = () => {
    sfx.success();
    const off = settings.library.disabledFrames;
    const frameId = !off.includes(DEFAULT_FRAME) ? DEFAULT_FRAME : (FRAMES.find((f) => !off.includes(f.id))?.id ?? DEFAULT_FRAME);
    dispatch({
      type: "APPROVE",
      now: Date.now(),
      studioMs: settings.timing.studioSec * 1000,
      frameId,
      frameColors: FRAME_BY_ID[frameId].defaults,
    });
  };

  return (
    <div className="screen-in relative flex h-full bg-butter" data-testid="review">
      <Confetti seed={21} count={10} />
      <div className="relative z-10 flex flex-1 items-center justify-center p-[3vh]">
        <div className="pop-in relative rotate-[-2deg] rounded-[18px] border-[5px] border-ink bg-cream p-[1.6vh] pb-[7vh] card-shadow">
          <img
            key={photo.id}
            src={photo.url}
            alt="Your photo"
            className="h-[76vh] max-w-[54vw] rounded-[10px] object-contain"
            style={{ aspectRatio: photo.width / photo.height }}
            draggable={false}
            data-testid="review-photo"
          />
          <span className="editorial absolute bottom-[1.4vh] left-0 right-0 text-center text-[3.4vh]">
            shot {sel + 1} of {s.photos.length}
          </span>
        </div>
      </div>
      <aside className="relative z-10 flex w-[38vw] flex-col justify-center gap-[3vh] pr-[4vw]">
        <Logo size="text-xl" />
        <h1 className="display text-[9vh] leading-[0.9]">
          Love your
          <br />
          <span className="editorial normal-case text-cherry">shot?</span>
        </h1>
        <BigButton color="cherry" className="py-6 text-[5vh]" onClick={approve} testId="love-it">
          Love it! <Star className="inline h-[4vh] w-[4vh] align-[-0.4vh]" />
        </BigButton>
        <BigButton
          color="cream"
          className="py-4 text-[3.4vh]"
          disabled={left === 0}
          onClick={() => dispatch({ type: "RETAKE", maxRetakes: max })}
          testId="retake"
        >
          {left === 0 ? "No retakes left" : "Retake"}
        </BigButton>
        <div className="text-center text-[2.4vh] font-bold" data-testid="retakes-left">
          {left === 0 ? "Pick your favourite shot below" : `${left} retake${left === 1 ? "" : "s"} left`}
        </div>
        {warn && (
          <div className="wiggle rounded-3xl border-4 border-ink bg-cherry px-5 py-3 text-center text-cream" data-testid="last-warning">
            <span className="display text-[3vh]">One last shot!</span> <span className="editorial text-[2.6vh]">Make it count.</span>
          </div>
        )}
        {s.photos.length > 1 && (
          <div className="flex gap-3" data-testid="photo-strip">
            {s.photos.map((p, i) => (
              <button
                key={p.id}
                onClick={() => {
                  sfx.tap();
                  dispatch({ type: "SELECT_PHOTO", index: i });
                }}
                className={`h-[11vh] overflow-hidden rounded-xl border-4 transition-transform ${i === sel ? "scale-110 border-cherry" : "border-ink opacity-70"}`}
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
  );
}
