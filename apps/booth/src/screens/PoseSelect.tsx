import { BackButton, Burst, Logo, PoseOverlay } from "../components/ui";
import { useStore } from "../state/store";
import { REFERENCE_ASPECT } from "../poses/poses";
import { resolvedPosesFor } from "../poses/customPose";
import { sfx } from "../lib/sound";

const TILE_BG = ["bg-butter", "bg-cobalt", "bg-cherry", "bg-cream"];

export function PoseSelect() {
  const { state, dispatch, settings } = useStore();
  const mode = state.session?.handMode ?? "one";
  const poses = resolvedPosesFor(mode, settings).filter((p) => settings.poses[p.id]?.enabled !== false);
  return (
    <div className="screen-in flex h-full flex-col bg-bubblegum px-[3vw] py-[2.5vh]">
      <header className="flex items-center justify-between">
        <BackButton onClick={() => dispatch({ type: "BACK" })} label={mode === "one" ? "One hand" : "Two hands"} />
        <h1 className="display text-[4.4vw]">What's your angle?</h1>
        <Logo size="text-xl" className="w-[18vw] justify-end" />
      </header>
      <div className="mt-[2vh] grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-[1.6vw]">
        {poses.map((p, i) => (
          <button
            key={p.id}
            data-testid={`pose-${p.id}`}
            onClick={() => {
              sfx.pop();
              dispatch({ type: "CHOOSE_POSE", poseId: p.id });
            }}
            className={`pop-in relative flex min-h-0 items-center gap-[1.4vw] overflow-hidden rounded-[28px] border-[4px] border-ink p-[1vw] ${TILE_BG[i % 4]} shadow-[0_10px_0_#1b0f14] active:translate-y-1.5 active:shadow-[0_3px_0_#1b0f14]`}
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <div className="relative h-full overflow-hidden rounded-[20px] border-[3px] border-ink" style={{ aspectRatio: REFERENCE_ASPECT }}>
              <img src={p.image} alt="" className="h-full w-full object-cover" draggable={false} />
              <PoseOverlay
                pose={p}
                aspect={REFERENCE_ASPECT}
                mirrored={false}
                colors={settings.overlay}
                opacity={0.75}
                lineWidth={5}
                animate={false}
              />
              <Burst label={p.number} className="absolute left-2 top-2 h-[9vh] w-[9vh] text-ink" />
            </div>
            <div className={`flex min-w-0 flex-1 flex-col items-start gap-2 text-left ${i % 4 === 1 || i % 4 === 2 ? "text-cream" : "text-ink"}`}>
              <span className="editorial rounded-full border-[3px] border-ink bg-cream px-4 py-1 text-[2.2vw] leading-tight text-ink">{p.name}</span>
              <span className="text-[1.25vw] font-semibold leading-snug opacity-90">{p.description}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
