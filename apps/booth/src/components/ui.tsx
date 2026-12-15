import type { CSSProperties, ReactNode } from "react";
import { referenceBox, REFERENCE_ASPECT, type PoseDef } from "../poses/poses";
import { sfx } from "../lib/sound";
import { useViewport } from "../lib/hooks";
import { activeBrand } from "../brands";

/**
 * The active partner's logo. Uses the approved file when supplied; otherwise a clearly
 * labelled placeholder (never a recreation of the partner's wordmark).
 * `size` sets the logo height via font-size (1em = cap height of the placeholder).
 */
export function Logo({ className = "", size = "text-3xl", variant = "dark" }: { className?: string; size?: string; variant?: "dark" | "light" }) {
  const b = activeBrand();
  const url = variant === "light" ? b.logo.light : b.logo.dark;
  if (url)
    return (
      <div className={`${size} flex items-center ${className}`}>
        <img src={url} alt={b.name} className="h-[1.6em] w-auto" draggable={false} />
      </div>
    );
  if (b.logo.textIsWordmark)
    return (
      <div className={`display ${size} flex items-center gap-[0.35em] whitespace-nowrap ${className}`}>
        <span>Fishbelly</span>
        <Star className="h-[0.9em] w-[0.9em]" />
        <span>Nail Club</span>
      </div>
    );
  return (
    <div className={`${size} flex ${className}`} data-testid="logo-placeholder" title="Placeholder: the approved logo file has not been supplied">
      <div className={`inline-flex flex-col items-center border border-dashed px-[0.6em] pb-[0.25em] pt-[0.35em] leading-none ${variant === "light" ? "border-on-dark/50 text-on-dark" : "border-ink/40 text-ink"}`}>
        <span className="whitespace-nowrap font-sans text-[1em] tracking-[0.34em]" style={{ marginRight: "-0.34em" }}>
          {b.logo.placeholderText.toUpperCase()}
        </span>
        <span className="mt-[0.35em] whitespace-nowrap font-sans text-[max(8px,0.26em)] tracking-[0.2em] opacity-70">LOGO PLACEHOLDER</span>
      </div>
    </div>
  );
}

/** Discreet technology-partner credit ("Powered by Fishbelly"). */
export function PoweredBy({ className = "" }: { className?: string }) {
  const a = activeBrand().attribution;
  if (!a) return null;
  return (
    <div className={`eyebrow text-[max(10px,1.1vh)] opacity-60 ${className}`} data-testid="powered-by">
      {a}
    </div>
  );
}

export const STEPS = ["hands", "pose", "camera", "review", "studio", "preview"] as const;

/** Quiet progress cue: "02 — 06". */
export function Progress({ step, className = "" }: { step: (typeof STEPS)[number]; className?: string }) {
  const i = STEPS.indexOf(step) + 1;
  return (
    <div className={`eyebrow flex items-center gap-3 text-[max(10px,1.2vh)] ${className}`} aria-label={`Step ${i} of ${STEPS.length}`}>
      <span>{String(i).padStart(2, "0")}</span>
      <span className="h-px w-[max(14px,3vw)] bg-current opacity-40" />
      <span className="opacity-50">{String(STEPS.length).padStart(2, "0")}</span>
    </div>
  );
}

/** Text-only back action with an arrow. */
export function TextButton({ children, onClick, testId, className = "", ariaLabel }: { children: ReactNode; onClick: () => void; testId?: string; className?: string; ariaLabel?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={ariaLabel}
      onClick={() => {
        sfx.tap();
        onClick();
      }}
      className={`eyebrow min-h-12 text-[max(11px,1.35vh)] transition-opacity active:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

/** Consistent screen header: back action, logo, progress. */
export function TopBar({ back, step, dark }: { back?: { label: string; onClick: () => void; testId?: string }; step?: (typeof STEPS)[number]; dark?: boolean }) {
  const { compact } = useViewport();
  return (
    <header className={`relative z-10 grid items-center ${compact ? "grid-cols-[1fr_auto_1fr] gap-2" : "grid-cols-3"}`}>
      <div className="justify-self-start">
        {back && (
          <TextButton onClick={back.onClick} testId={back.testId ?? "back"} className={compact ? "min-w-12 text-left text-[18px] tracking-normal" : ""} ariaLabel={back.label}>
            {compact ? "←" : <>←&nbsp;&nbsp;{back.label}</>}
          </TextButton>
        )}
      </div>
      <Logo size={compact ? "text-[11px]" : "text-[max(12px,1.7vh)]"} className="justify-self-center" variant={dark ? "light" : "dark"} />
      <div className="justify-self-end">{step && <Progress step={step} />}</div>
    </header>
  );
}

export function Star({ className = "", fill = "currentColor", style }: { className?: string; fill?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden>
      <path
        d="M50 4 L62 37 L97 38 L69 59 L79 94 L50 73 L21 94 L31 59 L3 38 L38 37 Z"
        fill={fill}
        stroke="none"
      />
    </svg>
  );
}

export function Heart({ className = "", fill = "currentColor", style }: { className?: string; fill?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 90" className={className} style={style} aria-hidden>
      <path d="M50 86 C20 64 4 46 4 27 C4 12 16 3 29 3 C39 3 46 9 50 17 C54 9 61 3 71 3 C84 3 96 12 96 27 C96 46 80 64 50 86 Z" fill={fill} />
    </svg>
  );
}

export function Squiggle({ className = "", stroke = "currentColor", style }: { className?: string; stroke?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 40" className={className} style={style} aria-hidden>
      <path d="M4 20 Q 20 2 36 20 T 68 20 T 100 20 T 132 20 T 164 20 T 196 20" fill="none" stroke={stroke} strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

/** Scalloped starburst badge, like the numbered stickers on the reference sheets. */
export function Burst({ label, className = "", fill = "var(--color-butter)" }: { label: string; className?: string; fill?: string }) {
  const pts: string[] = [];
  const n = 14;
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? 40 : 50;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`);
  }
  return (
    <div className={`${/\b(absolute|fixed)\b/.test(className) ? "" : "relative "}${className}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full drop-shadow">
        <polygon points={pts.join(" ")} fill={fill} />
      </svg>
      <span className="editorial relative flex h-full w-full items-center justify-center text-[1.6em] leading-none">{label}</span>
    </div>
  );
}

type BtnProps = {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  color?: "cherry" | "cobalt" | "butter" | "cream" | "ink" | "mint" | "bubblegum" | "primary" | "secondary" | "accent" | "light";
  testId?: string;
  silent?: boolean;
};

const COLORS: Record<NonNullable<BtnProps["color"]>, string> = {
  cherry: "bg-cherry text-cream",
  cobalt: "bg-cobalt text-cream",
  butter: "bg-butter text-ink",
  cream: "bg-cream text-ink",
  ink: "bg-ink text-cream",
  mint: "bg-mint text-ink",
  bubblegum: "bg-bubblegum text-ink",
  primary: "bg-ink text-surface",
  secondary: "bg-transparent text-ink",
  accent: "bg-accent text-on-accent border-accent",
  light: "bg-on-dark text-dark border-on-dark",
};

export function BigButton({ children, onClick, className = "", disabled, color = "cherry", testId, silent }: BtnProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={() => {
        if (!silent) sfx.tap();
        onClick?.();
      }}
      className={`btn ${COLORS[color]} px-10 py-5 text-3xl ${className}`}
    >
      {children}
    </button>
  );
}

export function ChipButton({ children, onClick, className = "", disabled, color = "cream", testId }: BtnProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={() => {
        sfx.tap();
        onClick?.();
      }}
      className={`chip ${COLORS[color]} px-5 py-3 text-lg font-extrabold uppercase disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function BackButton({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  if (activeBrand().motion === "calm")
    return (
      <TextButton onClick={onClick} testId="back">
        ←&nbsp;&nbsp;{label}
      </TextButton>
    );
  return (
    <ChipButton onClick={onClick} className="flex items-center gap-2" testId="back">
      <span className="text-2xl leading-none">←</span> {label}
    </ChipButton>
  );
}

export type OverlayState = "idle" | "near" | "match";

/**
 * Dotted-line pose outline drawn in capture-frame coordinates.
 * The SVG fills its parent, which must have the capture aspect ratio.
 */
export function PoseOverlay({
  pose,
  aspect,
  mirrored,
  state = "idle",
  colors,
  opacity = 0.9,
  lineWidth = 7,
  animate = true,
}: {
  pose: PoseDef;
  aspect: number;
  mirrored: boolean;
  state?: OverlayState;
  colors: { color: string; nearColor: string; matchColor: string };
  opacity?: number;
  lineWidth?: number;
  animate?: boolean;
}) {
  const W = 1000;
  const H = W / aspect;
  const b = referenceBox(aspect);
  const refH = 1000 / REFERENCE_ASPECT;
  const sx = (b.w * W) / 1000;
  const sy = (b.h * H) / refH;
  const color = state === "match" ? colors.matchColor : state === "near" ? colors.nearColor : colors.color;
  const transform = `translate(${b.x * W + (mirrored ? b.w * W : 0)} ${b.y * H}) scale(${mirrored ? -sx : sx} ${sy})`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full" data-testid="pose-overlay" data-state={state}>
      <g transform={transform} style={{ opacity, transition: "opacity 200ms" }}>
        {pose.outline.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={lineWidth / sx}
            strokeDasharray={`${0.1 / sx} ${(lineWidth * 2.6) / sx}`}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={animate ? "dash-march" : undefined}
            style={{
              transition: "stroke 220ms",
              filter: state === "match" ? `drop-shadow(0 0 ${12 / sx}px ${colors.matchColor})` : "drop-shadow(0 2px 3px rgba(0,0,0,.35))",
            }}
          />
        ))}
      </g>
    </svg>
  );
}

/** Scattered decorative shapes for backgrounds. */
export function Confetti({ seed = 1, count = 14, className = "" }: { seed?: number; count?: number; className?: string }) {
  if (activeBrand().motion === "calm") return null;
  let x = seed * 9301 + 49297;
  const rnd = () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
  const palette = ["var(--color-cherry)", "var(--color-cobalt)", "var(--color-butter)", "var(--color-cream)"];
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const kind = i % 3;
        const style: CSSProperties = {
          left: `${rnd() * 100}%`,
          top: `${rnd() * 100}%`,
          width: `${2 + rnd() * 3.5}vw`,
          ["--r" as string]: `${rnd() * 60 - 30}deg`,
          animationDelay: `${-rnd() * 5}s`,
          opacity: 0.85,
        };
        const fill = palette[Math.floor(rnd() * palette.length)];
        return (
          <div key={i} className="float absolute" style={style}>
            {kind === 0 ? <Star fill={fill} className="w-full" /> : kind === 1 ? <Heart fill={fill} className="w-full" /> : <Squiggle stroke={fill} className="w-full" />}
          </div>
        );
      })}
    </div>
  );
}
