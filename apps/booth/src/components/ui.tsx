import type { CSSProperties, ReactNode } from "react";
import { referenceBox, REFERENCE_ASPECT, type PoseDef } from "../poses/poses";
import { sfx } from "../lib/sound";

export function Logo({ className = "", size = "text-3xl" }: { className?: string; size?: string }) {
  return (
    <div className={`display ${size} flex items-center gap-[0.35em] whitespace-nowrap ${className}`}>
      <span>Fishbelly</span>
      <Star className="h-[0.9em] w-[0.9em]" />
      <span>Nail Club</span>
    </div>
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
  color?: "cherry" | "cobalt" | "butter" | "cream" | "ink" | "mint" | "bubblegum";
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
