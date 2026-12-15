import { Confetti, TopBar } from "../components/ui";
import { useStore } from "../state/store";
import { sfx } from "../lib/sound";
import { useViewport } from "../lib/hooks";

export function HandSelect() {
  const { dispatch, brand } = useStore();
  const copy = brand.copy.hands;
  const { compact } = useViewport();
  const options = [
    { mode: "one" as const, n: "01", label: copy.one, image: brand.handImages.one },
    { mode: "two" as const, n: "02", label: copy.two, image: brand.handImages.two },
  ];
  return (
    <div className={`screen-in relative flex h-full flex-col bg-bg ${compact ? "safe-pad px-[6vw]" : "px-[5vw] py-[3.5vh]"}`}>
      <Confetti seed={8} count={8} />
      <TopBar back={{ label: copy.back, onClick: () => dispatch({ type: "BACK" }) }} step="hands" />
      <div className={`relative z-10 text-center ${compact ? "mt-[2.4vh]" : "mt-[4vh]"}`}>
        <h1 className={`display ${compact ? "text-[min(8vw,4.4vh)]" : "text-[min(4.6vw,8.4vh)]"}`}>{copy.title}</h1>
        <p className={`mt-[1.4vh] text-muted ${compact ? "text-[14px]" : "text-[max(15px,2vh)]"}`}>{copy.subtitle}</p>
      </div>
      <div className={`relative z-10 flex min-h-0 flex-1 justify-center pb-[1vh] ${compact ? "mt-[2.4vh] flex-col gap-[2.4vh]" : "mt-[4.5vh] gap-[3.6vw]"}`}>
        {options.map((o) => (
          <button
            key={o.mode}
            data-testid={`hands-${o.mode}`}
            onClick={() => {
              sfx.pop();
              dispatch({ type: "CHOOSE_HANDS", mode: o.mode });
            }}
            className={`group flex min-h-0 flex-col text-left ${compact ? "w-full flex-1" : "w-[36vw]"}`}
          >
            <div className="relative min-h-0 w-full flex-1 overflow-hidden bg-sand">
              <img
                src={o.image}
                alt=""
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-active:scale-[1.02]"
                draggable={false}
              />
            </div>
            <div className={`flex items-baseline justify-between border-t border-ink/20 ${compact ? "mt-[1vh] pt-[0.8vh]" : "mt-[1.8vh] pt-[1.4vh]"}`}>
              <span className={`display ${compact ? "text-[18px]" : "text-[min(2.6vw,4.6vh)]"}`}>{o.label}</span>
              <span className="eyebrow text-[max(10px,1.2vh)] text-muted">{o.n}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
