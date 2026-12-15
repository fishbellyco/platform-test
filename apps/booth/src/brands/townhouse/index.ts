// Townhouse — the active partner theme. Colours, fonts, logo slots and stickers come from
// the Townhouse × Fishbelly asset kit (theme.json, provisional); frames follow the kit's
// frame overview image; copy follows the rebrand brief and the kit's guidelines.
// See docs/brands/townhouse/ for the source documents.

import kit from "./theme.json";
import type { BrandTheme } from "../types";
import type { StickerDef } from "../../studio/stickers";
import { TOWNHOUSE_STICKER_ASSETS, TOWNHOUSE_STICKERS_MISSING } from "./stickers";
import { STICKER_BASE_MM } from "../../studio/design";
import { TOWNHOUSE_FRAMES, TOWNHOUSE_SWATCHES, TH, TH_SANS, TH_SERIF } from "./frames";

const C = kit.colors;

/**
 * Balanced sizes on the card. Every sticker is sized by its visible artwork (not its PNG
 * canvas, which may carry transparent margins) so that it covers about the same area,
 * ~14 mm square: wide ones stay wide, tall ones stay tall. Sparse shapes (the chrome
 * sparkle) get up to a quarter more so they don't look undersized next to solid ones.
 */
const STICKER_TARGET_MM = 14;
const STICKER_MAX_W_MM = 26; // the wordmark stays well inside the 54 mm card
function balancedSize(a: (typeof TOWNHOUSE_STICKER_ASSETS)[number]) {
  const [, , cw, ch] = a.content;
  const hr = (ch * a.height) / (cw * a.width); // visible height / width
  const sparse = Math.min(1.25, Math.max(0.92, (a.coverage / 0.65) ** -0.3));
  const w = Math.min(STICKER_MAX_W_MM, (STICKER_TARGET_MM * sparse) / Math.sqrt(hr));
  return { h: 100 * hr, size: w / STICKER_BASE_MM };
}

// The approved PNG stickers, drawn as supplied (see scripts/import_stickers.py).
const stickers: StickerDef[] = TOWNHOUSE_STICKER_ASSETS.map((a) => ({
  id: `th-${a.id}`,
  name: a.name,
  category: a.category,
  ...balancedSize(a),
  parts: [{ image: a.url, content: a.content, aspect: a.width / a.height }],
}));

const logo = kit.logo as { dark: string | null; light: string | null; approvedAssetsMissing: boolean };

export const townhouse: BrandTheme = {
  id: "townhouse",
  name: "Townhouse",
  status: kit.status === "approved" ? "approved" : "provisional",
  logo: {
    dark: logo.dark,
    light: logo.light,
    approved: !logo.approvedAssetsMissing && !!logo.dark && !!logo.light,
    placeholderText: "Townhouse",
  },
  attribution: "Powered by Fishbelly",
  cssVars: {
    "--c-bg": C.background,
    "--c-surface": C.surface,
    "--c-ink": C.ink,
    "--c-muted": C.muted,
    "--c-line": C.line,
    "--c-sand": C.sand,
    "--c-accent": C.accent,
    "--c-on-accent": C.background,
    "--c-blush": C.blush,
    "--c-olive": C.olive,
    "--c-error": C.error,
    "--c-dark": "#1C1B19",
    "--c-on-dark": C.background,
    "--c-bubblegum": C.sand,
    "--c-cherry": C.accent,
    "--c-cobalt": C.ink,
    "--c-butter": "#EFE7DC",
    "--c-cream": C.background,
    "--c-mint": C.olive,
    "--f-head": TH_SERIF,
    "--f-serif": TH_SERIF,
    "--f-body": TH_SANS,
    "--head-weight": "400",
    "--head-style": "normal",
    "--head-stretch": "normal",
    "--head-tracking": "-0.012em",
    "--head-leading": "1.04",
    "--head-transform": "none",
    "--em-weight": "400",
    "--em-variation": "normal",
    "--btn-font": TH_SANS,
    "--btn-weight": "400",
    "--btn-stretch": "normal",
    "--btn-tracking": "0.18em",
    "--btn-transform": "uppercase",
    "--btn-border": "1px",
    "--btn-radius": "2px",
    "--btn-shadow": "none",
    "--btn-shadow-active": "none",
    "--btn-press": "scale(0.985)",
    "--chip-border": "1px",
    "--chip-radius": "2px",
    "--chip-shadow": "none",
    "--chip-tracking": "0.12em",
    "--card-shadow": "0 1px 2px rgba(36,35,33,0.08), 0 28px 56px -28px rgba(36,35,33,0.45)",
  },
  fonts: {
    serif: TH_SERIF,
    sans: TH_SANS,
    editor: {
      serif: { label: "Serif", family: TH_SERIF, style: "italic 400" },
      sans: { label: "Sans", family: TH_SANS, style: "normal" },
    },
  },
  motion: "calm",
  copy: {
    welcome: { title: "The Finishing Touch", subtitle: "Your manicure. Your moment.", cta: "Capture your set", tapHint: "Touch anywhere to begin" },
    hands: {
      title: "Make it your moment.",
      subtitle: "Choose how you'd like to capture your manicure.",
      one: "One hand",
      two: "Two hands",
      back: "Start again",
    },
    pose: { title: "What's your angle?", subtitle: "Choose a pose. We'll guide your hands into place." },
    camera: {
      title: "Match your hands to the outline.",
      subtitle: "Hold still when the outline turns green. We'll take the photo for you.",
      changePose: "Change pose",
      myPhotos: "My photos",
      otherHand: "Use my other hand",
      snap: "Take the photo",
      snapNow: "Take it now",
      warming: "Preparing the camera…",
      cancelled: "Hold that pose",
      noDetector: "Tap “Take the photo” when you're ready",
      cameraTrouble: "The camera isn't available right now.",
      askTeam: "Please ask a member of the team.",
      tryAgain: "Try again",
    },
    review: {
      title: "Picture perfect?",
      love: "Love it",
      retake: "Take another",
      noRetakes: "No more retakes",
      retakesLeft: (n) => `${n} retake${n === 1 ? "" : "s"} left`,
      pickFavourite: "Choose your favourite below",
      lastShot: "One last shot. Make it yours.",
      shotOf: (i, n) => `${i} / ${n}`,
    },
    studio: {
      title: "Make it yours.",
      subtitle: "A little piece of your Townhouse moment.",
      tabs: { frames: "Frames", stickers: "Stickers", text: "Text" },
      timeLeft: "Time left",
      warning: "Time for the finishing touches.",
      finish: "Finish design",
      startAgain: "Start again",
      clearTitle: "Clear your card?",
      clearBody: "This removes your stickers and text. Your photo stays.",
      addText: "Add text",
      newText: "New text",
      done: "Done",
      typeBelow: "Type below…",
      frameColour: "Frame colour",
      accentColour: "Accent colour",
    },
    preview: {
      title: "A moment worth keeping.",
      subtitle: "Your own little piece of Townhouse.",
      print: "Print my card",
      retry: "Retry print",
      keepEditing: (t) => `Keep editing · ${t}`,
      timeUp: "Time's up. Your design has been saved.",
      needsTeam: "A member of the team needs to approve the retry.",
    },
    printing: {
      title: "Making your moment permanent.",
      steps: { rendering: "Preparing your card", submitting: "Sending to the printer", printing: "Printing" },
      confirmTitle: "Has your card printed?",
      confirmBody: "Please check the printer.",
      confirmYes: "Yes, it's here",
      confirmNo: "No, it hasn't",
      failedTitle: "We couldn't print your card.",
      failedBody: "Your design is safe. Please ask a member of the team.",
      retry: "Retry print",
      seeCard: "View my card",
    },
    done: {
      title: "Until your next set.",
      subtitle: "One manicure. One memory. Yours to keep.",
      body: "Collect your card from the printer.",
      finish: (s) => `Finish · ${s}`,
    },
    idle: { title: "Still there?", body: "We'll get ready for the next guest in a moment.", stay: "I'm still here" },
  },
  frames: TOWNHOUSE_FRAMES,
  defaultFrame: "the-signature",
  stickers,
  swatches: TOWNHOUSE_SWATCHES,
  overlay: { color: "#F7F4EF", nearColor: "#E8C9C8", matchColor: "#9DB08A" },
  cardIdPrefix: "TH",
  photoAspect: 0.8,
  examples: [
    {
      rot: -7,
      design: {
        frameId: "after-hours",
        frameColors: { primary: TH.burgundy, secondary: TH.ivory },
        photos: ["/poses/main-character.jpg"],
        elements: [{ id: "a", kind: "sticker", stickerId: "th-chrome-sparkle", x: 44, y: 22, rotation: 0, scale: 0.55 }],
      },
    },
    {
      rot: 5,
      design: {
        frameId: "the-signature",
        frameColors: { primary: TH.paper, secondary: TH.ink },
        photos: ["/poses/double-take.jpg"],
        elements: [
          { id: "a", kind: "text", text: "date night", font: "serif", color: "#742C3B", x: 27, y: 66, rotation: -3, scale: 0.9 },
          { id: "b", kind: "sticker", stickerId: "th-cherries", x: 44, y: 54, rotation: 10, scale: 0.6 },
        ],
      },
    },
    {
      rot: -3,
      design: {
        frameId: "the-editorial",
        frameColors: { primary: TH.lavender, secondary: TH.ink },
        photos: ["/poses/show-off.jpg"],
        elements: [{ id: "a", kind: "sticker", stickerId: "th-satin-bow", x: 45, y: 62, rotation: 12, scale: 0.6 }],
      },
    },
    {
      rot: 8,
      design: {
        frameId: "on-film",
        frameColors: { primary: TH.film, secondary: TH.ivory },
        photos: ["/poses/hold-me.jpg"],
        elements: [{ id: "a", kind: "sticker", stickerId: "th-red-hearts", x: 38, y: 50, rotation: -10, scale: 0.5 }],
      },
    },
  ],
  handImages: { one: "/poses/main-character.jpg", two: "/poses/double-take.jpg" },
  missingAssets: [
    "Approved Townhouse logo, dark version (expected at public/brands/townhouse/logo-dark.svg): a labelled placeholder is shown instead",
    "Approved Townhouse logo, light version (expected at public/brands/townhouse/logo-light.svg): a labelled placeholder is shown instead",
    "Licensed Townhouse fonts: using Georgia / Arial fallbacks from the asset kit",
    "Approved colour palette: the kit's colours are marked provisional",
    ...TOWNHOUSE_STICKERS_MISSING.map((n) => `${n} sticker: on the approved list, but no artwork was supplied`),
    "Partner approval of frames, stickers and copy",
  ],
};
