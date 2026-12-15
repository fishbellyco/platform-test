import { Confetti, TopBar } from "../components/ui";
import { useStore } from "../state/store";
import { sfx } from "../lib/sound";

export function HandSelect() {
  const { dispatch, brand } = useStore();
  const copy = brand.copy.hands;
  const options = [
    { mode: "one" as const, n: "01", label: copy.one, image: brand.handImages.one },
    { mode: "two" as const, n: "02", label: copy.two, image: brand.handImages.two },
  ];
  return (
    <div className="screen-in relative flex h-full flex-col bg-bg px-[5vw] py-[3.5vh]">
      <Confetti seed={8} count={8} />
      <TopBar back={{ label: copy.back, onClick: () => dispatch({ type: "BACK" }) }} step="hands" />
      <div className="relative z-10 mt-[4vh] text-center">
        <h1 className="display text-[min(4.6vw,8.4vh)]">{copy.title}</h1>
        <p className="mt-[1.4vh] text-[max(15px,2vh)] text-muted">{copy.subtitle}</p>
      </div>
      <div className="relative z-10 mt-[4.5vh] flex min-h-0 flex-1 justify-center gap-[3.6vw] pb-[1vh]">
        {options.map((o) => (
          <button
            key={o.mode}
            data-testid={`hands-${o.mode}`}
            onClick={() => {
              sfx.pop();
              dispatch({ type: "CHOOSE_HANDS", mode: o.mode });
            }}
            className="group flex w-[36vw] min-h-0 flex-col text-left"
          >
            <div className="relative min-h-0 w-full flex-1 overflow-hidden bg-sand">
              <img
                src={o.image}
                alt=""
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-active:scale-[1.02]"
                draggable={false}
              />
            </div>
            <div className="mt-[1.8vh] flex items-baseline justify-between border-t border-ink/20 pt-[1.4vh]">
              <span className="display text-[min(2.6vw,4.6vh)]">{o.label}</span>
              <span className="eyebrow text-[max(10px,1.2vh)] text-muted">{o.n}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
