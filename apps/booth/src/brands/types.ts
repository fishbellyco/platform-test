// A partner theme: everything that makes the booth look and read like one salon brand.
// Screens, the card renderer and the print path read the active theme; none of them
// hard-code a brand. Add a partner by adding a folder next to ./townhouse and listing
// it in ./index.ts.

import type { FrameDef } from "../studio/frames";
import type { StickerDef } from "../studio/stickers";
import type { Design } from "../studio/design";

export interface BrandCopy {
  welcome: { title: string; subtitle: string; cta: string; tapHint: string };
  hands: { title: string; subtitle: string; one: string; two: string; back: string };
  pose: { title: string; subtitle: string };
  camera: {
    title: string;
    subtitle: string;
    changePose: string;
    myPhotos: string;
    otherHand: string;
    snap: string;
    snapNow: string;
    warming: string;
    cancelled: string;
    noDetector: string;
    cameraTrouble: string;
    askTeam: string;
    tryAgain: string;
  };
  review: {
    title: string;
    love: string;
    retake: string;
    noRetakes: string;
    retakesLeft: (n: number) => string;
    pickFavourite: string;
    lastShot: string;
    shotOf: (i: number, n: number) => string;
  };
  studio: {
    title: string;
    subtitle: string;
    tabs: { frames: string; stickers: string; text: string };
    timeLeft: string;
    warning: string;
    finish: string;
    startAgain: string;
    clearTitle: string;
    clearBody: string;
    addText: string;
    newText: string;
    done: string;
    typeBelow: string;
    frameColour: string;
    accentColour: string;
  };
  preview: { title: string; subtitle: string; print: string; retry: string; keepEditing: (time: string) => string; timeUp: string; needsTeam: string };
  printing: {
    title: string;
    steps: { rendering: string; submitting: string; printing: string };
    confirmTitle: string;
    confirmBody: string;
    confirmYes: string;
    confirmNo: string;
    failedTitle: string;
    failedBody: string;
    retry: string;
    seeCard: string;
  };
  done: { title: string; subtitle: string; body: string; finish: (s: number) => string };
  idle: { title: string; body: string; stay: string };
}

export interface EditorFont {
  label: string;
  /** CSS / canvas font-family list */
  family: string;
  /** canvas font style + weight, e.g. "italic 400" */
  style: string;
}

export interface BrandTheme {
  id: string;
  name: string;
  /** "provisional" until the partner has approved colours, fonts and artwork */
  status: "approved" | "provisional";
  logo: {
    /** logo for light backgrounds; null = not supplied */
    dark: string | null;
    /** logo for dark backgrounds; null = not supplied */
    light: string | null;
    /** set only once the partner has supplied and approved the files */
    approved: boolean;
    /** name shown inside the clearly labelled placeholder */
    placeholderText: string;
    /** square brand mark (used as the browser/home-screen icon) */
    badge?: string | null;
    /** true when the text itself is the brand's own wordmark (no placeholder label needed) */
    textIsWordmark?: boolean;
  };
  /** technology-partner attribution, shown small on welcome and completion only */
  attribution: string | null;
  /** CSS custom properties applied to :root (colours, fonts, buttons) */
  cssVars: Record<string, string>;
  fonts: { serif: string; sans: string; editor: { serif: EditorFont; sans: EditorFont } };
  /** "calm": restrained transitions; "playful": confetti, wobbles, tilts */
  motion: "calm" | "playful";
  copy: BrandCopy;
  frames: FrameDef[];
  defaultFrame: string;
  stickers: StickerDef[];
  swatches: string[];
  /** dotted pose outline colours */
  overlay: { color: string; nearColor: string; matchColor: string };
  /** card identifier prefix, e.g. TH-7K2Q-9MXA */
  cardIdPrefix: string;
  /** width / height of the captured photo; frames' photo windows use this aspect */
  photoAspect?: number;
  /** example cards on the welcome screen */
  examples: { design: Design; rot: number }[];
  /** images for the one / two hand choice */
  handImages: { one: string; two: string };
  /** brand assets that are still missing or unapproved (reported in admin) */
  missingAssets: string[];
}
