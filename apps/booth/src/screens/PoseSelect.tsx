import { PoseOverlay, TopBar } from "../components/ui";
import { useStore } from "../state/store";
import { REFERENCE_ASPECT } from "../poses/poses";
import { resolvedPosesFor } from "../poses/customPose";
import { sfx } from "../lib/sound";

/** A lookbook of the four poses for the chosen hand mode, all visible without scrolling. */
export function PoseSelect() {
  const { state, dispatch, settings, brand } = useStore();
  const mode = state.session?.handMode ?? "one";
  const poses = resolvedPosesFor(mode, settings).filter((p) => settings.poses[p.id]?.enabled !== false);
  const copy = brand.copy;
  return (
    <div className="screen-in flex h-full flex-col bg-bg px-[5vw] py-[3.5vh]">
      <TopBar back={{ label: mode === "one" ? copy.hands.one : copy.hands.two, onClick: () => dispatch({ type: "BACK" }) }} step="pose" />
      <div className="mt-[2.4vh] flex items-end justify-between gap-6">
        <h1 className="display text-[min(4.2vw,7.6vh)]">{copy.pose.title}</h1>
        <p className="max-w-[34vw] pb-[0.8vh] text-right text-[max(14px,1.8vh)] text-muted">{copy.pose.subtitle}</p>
      </div>
      <div className="mt-[2.4vh] grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-x-[2.6vw] gap-y-[2.2vh]">
        {poses.map((p, i) => (
          <button
            key={p.id}
            data-testid={`pose-${p.id}`}
            onClick={() => {
              sfx.pop();
              dispatch({ type: "CHOOSE_POSE", poseId: p.id });
            }}
            className="pop-in group flex min-h-0 flex-col text-left"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="relative min-h-0 w-full flex-1 overflow-hidden bg-sand">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="relative h-full max-w-full" style={{ aspectRatio: REFERENCE_ASPECT }}>
                  <img src={p.image} alt="" className="h-full w-full object-cover transition-transform duration-700 ease-out group-active:scale-[1.02]" draggable={false} />
                  <PoseOverlay
                    pose={p}
                    aspect={REFERENCE_ASPECT}
                    mirrored={false}
                    colors={brand.overlay}
                    opacity={0.7}
                    lineWidth={4}
                    animate={false}
                  />
                </div>
              </div>
            </div>
            <div className="mt-[1vh] flex items-baseline gap-[1vw]">
              <span className="eyebrow text-[max(10px,1.15vh)] text-muted">{p.number}</span>
              <span className="display text-[min(1.9vw,3.4vh)]">{p.name}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
