import { BackButton, Confetti, Logo } from "../components/ui";
import { useStore } from "../state/store";
import { sfx } from "../lib/sound";

const OPTIONS = [
  { mode: "one" as const, label: "One hand", image: "/poses/main-character.jpg", bg: "bg-butter", tilt: "-rotate-2" },
  { mode: "two" as const, label: "Two hands", image: "/poses/double-take.jpg", bg: "bg-cobalt", tilt: "rotate-2" },
];

export function HandSelect() {
  const { dispatch } = useStore();
  return (
    <div className="screen-in relative flex h-full flex-col bg-blush px-[4vw] py-[3vh]">
      <Confetti seed={8} count={8} />
      <header className="relative z-10 flex items-center justify-between">
        <BackButton onClick={() => dispatch({ type: "BACK" })} label="Start over" />
        <Logo size="text-2xl" />
        <div className="w-40" />
      </header>
      <h1 className="display relative z-10 mt-[2vh] text-center text-[6.2vw]">One hand or two?</h1>
      <div className="relative z-10 mt-[3vh] flex flex-1 items-stretch justify-center gap-[4vw] pb-[2vh]">
        {OPTIONS.map((o) => (
          <button
            key={o.mode}
            data-testid={`hands-${o.mode}`}
            onClick={() => {
              sfx.pop();
              dispatch({ type: "CHOOSE_HANDS", mode: o.mode });
            }}
            className={`group relative flex w-[40vw] flex-col overflow-hidden rounded-[36px] border-[5px] border-ink ${o.bg} ${o.tilt} shadow-[0_14px_0_#1b0f14] transition-transform active:translate-y-2 active:shadow-[0_4px_0_#1b0f14]`}
          >
            <img src={o.image} alt="" className="h-0 min-h-0 w-full flex-1 object-cover" draggable={false} />
            <span className={`display border-t-[5px] border-ink py-[2.4vh] text-[4vw] ${o.mode === "two" ? "text-cream" : "text-ink"}`}>
              {o.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
