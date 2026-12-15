// The customer journey as an explicit state machine. Pure reducer: time and
// configuration arrive in action payloads, side effects live in the UI layer.

import {
  applyOp,
  commit,
  emptyDesign,
  redo,
  replacePresent,
  startHistory,
  undo,
  type Design,
  type DesignOp,
  type History,
} from "../studio/design";
import type { HandMode } from "../poses/poses";

export type Stage = "welcome" | "hands" | "pose" | "camera" | "review" | "studio" | "preview" | "printing" | "done";

export interface Photo {
  id: string;
  url: string;
  width: number;
  height: number;
  takenAt: number;
}

export type PrintStatus = "idle" | "rendering" | "submitting" | "printing" | "awaiting-confirmation" | "failed" | "done";

export interface PrintState {
  status: PrintStatus;
  jobId: string | null;
  error: string | null;
  attempts: number;
  /** a simulation was used: never report this as a physical print */
  simulated: boolean;
}

export interface Session {
  id: string;
  cardId: string;
  startedAt: number;
  handMode: HandMode | null;
  poseId: string | null;
  mirrored: boolean;
  photos: Photo[];
  selectedPhoto: number | null;
  approvedPhoto: number | null;
  retakesUsed: number;
  studioDeadline: number | null;
  /** editing closed (timer expired) */
  locked: boolean;
  history: History | null;
  coalesceKey: string | null;
  print: PrintState;
}

export interface AppState {
  stage: Stage;
  session: Session | null;
}

export const initialState: AppState = { stage: "welcome", session: null };

export type Action =
  | { type: "START"; sessionId: string; cardId: string; now: number }
  | { type: "CHOOSE_HANDS"; mode: HandMode }
  | { type: "CHOOSE_POSE"; poseId: string }
  | { type: "SET_MIRRORED"; mirrored: boolean }
  | { type: "BACK" }
  | { type: "PHOTO_TAKEN"; photo: Photo }
  | { type: "SELECT_PHOTO"; index: number }
  | { type: "RETAKE"; maxRetakes: number }
  | { type: "APPROVE"; now: number; studioMs: number; frameId: string; frameColors: Design["frameColors"] }
  | { type: "DESIGN"; op: DesignOp; coalesce?: string }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "FINISH_DESIGN" }
  | { type: "TIMER_EXPIRED"; now: number }
  | { type: "BACK_TO_EDITOR"; now: number }
  | { type: "PRINT_START"; authorised?: boolean; simulated?: boolean }
  | { type: "PRINT_PROGRESS"; status: "submitting" | "printing" | "awaiting-confirmation"; jobId?: string }
  | { type: "PRINT_SUCCEEDED" }
  | { type: "PRINT_FAILED"; error: string }
  | { type: "PRINT_BACK_TO_PREVIEW" }
  | { type: "RESET"; force?: boolean }
  /** development mode only: move the studio deadline to test the timer */
  | { type: "DEV_SET_DEADLINE"; deadline: number };

export const freshPrint = (): PrintState => ({ status: "idle", jobId: null, error: null, attempts: 0, simulated: false });

export function retakesLeft(s: Session, maxRetakes: number) {
  return Math.max(0, maxRetakes - s.retakesUsed);
}

/** The warning shows once the customer is down to their final retake. */
export function isFinalRetakeNext(s: Session, maxRetakes: number) {
  return maxRetakes > 0 && retakesLeft(s, maxRetakes) === 1;
}

export function canEdit(s: Session, now: number) {
  return !s.locked && s.studioDeadline !== null && now < s.studioDeadline;
}

const ACTIVE_PRINT: PrintStatus[] = ["rendering", "submitting", "printing"];

export function isPrintActive(s: Session | null) {
  return !!s && ACTIVE_PRINT.includes(s.print.status);
}

export function reducer(state: AppState, a: Action): AppState {
  const s = state.session;
  const set = (stage: Stage, session: Session | null = s) => ({ stage, session });
  const patch = (p: Partial<Session>, stage: Stage = state.stage) => set(stage, { ...s!, ...p });

  if (a.type === "RESET") {
    if (isPrintActive(s) && !a.force) return state; // never interrupt an active print job
    return initialState;
  }

  if (a.type === "DEV_SET_DEADLINE") {
    if (!s || (state.stage !== "studio" && state.stage !== "preview")) return state;
    return patch({ studioDeadline: a.deadline });
  }

  switch (state.stage) {
    case "welcome":
      if (a.type === "START")
        return set("hands", {
          id: a.sessionId,
          cardId: a.cardId,
          startedAt: a.now,
          handMode: null,
          poseId: null,
          mirrored: false,
          photos: [],
          selectedPhoto: null,
          approvedPhoto: null,
          retakesUsed: 0,
          studioDeadline: null,
          locked: false,
          history: null,
          coalesceKey: null,
          print: freshPrint(),
        });
      return state;

    case "hands":
      if (a.type === "CHOOSE_HANDS") return patch({ handMode: a.mode, poseId: null, mirrored: false }, "pose");
      if (a.type === "BACK") return initialState;
      return state;

    case "pose":
      if (a.type === "CHOOSE_POSE") return patch({ poseId: a.poseId, mirrored: false }, "camera");
      if (a.type === "BACK") return patch({ handMode: null, poseId: null }, "hands");
      return state;

    case "camera":
      if (a.type === "SET_MIRRORED") return patch({ mirrored: a.mirrored });
      if (a.type === "PHOTO_TAKEN") {
        const photos = [...s!.photos, a.photo];
        return patch({ photos, selectedPhoto: photos.length - 1 }, "review");
      }
      // Changing pose is only possible before the first photo.
      if (a.type === "BACK" && s!.photos.length === 0) return patch({ poseId: null }, "pose");
      // After a retake was started the customer can return to their earlier shots.
      if (a.type === "BACK" && s!.photos.length > 0) {
        return patch({ retakesUsed: s!.retakesUsed - 1, selectedPhoto: s!.photos.length - 1 }, "review");
      }
      return state;

    case "review":
      if (a.type === "SELECT_PHOTO" && a.index >= 0 && a.index < s!.photos.length) return patch({ selectedPhoto: a.index });
      if (a.type === "RETAKE") {
        if (s!.retakesUsed >= a.maxRetakes) return state;
        return patch({ retakesUsed: s!.retakesUsed + 1 }, "camera");
      }
      if (a.type === "APPROVE" && s!.selectedPhoto !== null) {
        const photo = s!.photos[s!.selectedPhoto];
        const design = emptyDesign(photo.url, a.frameId, a.frameColors);
        return patch(
          {
            approvedPhoto: s!.selectedPhoto,
            studioDeadline: a.now + a.studioMs,
            history: startHistory(design),
            locked: false,
          },
          "studio",
        );
      }
      return state;

    case "studio": {
      const h = s!.history!;
      if (a.type === "DESIGN") {
        const next = applyOp(h.present, a.op);
        const same = a.coalesce && a.coalesce === s!.coalesceKey;
        return patch({ history: same ? replacePresent(h, next) : commit(h, next), coalesceKey: a.coalesce ?? null });
      }
      if (a.type === "UNDO") return patch({ history: undo(h), coalesceKey: null });
      if (a.type === "REDO") return patch({ history: redo(h), coalesceKey: null });
      if (a.type === "FINISH_DESIGN") return patch({ coalesceKey: null }, "preview");
      if (a.type === "TIMER_EXPIRED" && s!.studioDeadline !== null && a.now >= s!.studioDeadline)
        return patch({ locked: true, coalesceKey: null }, "preview");
      return state;
    }

    case "preview":
      if (a.type === "TIMER_EXPIRED" && s!.studioDeadline !== null && a.now >= s!.studioDeadline) return patch({ locked: true });
      if (a.type === "BACK_TO_EDITOR") {
        if (!canEdit(s!, a.now)) return patch({ locked: true });
        return set("studio");
      }
      // First print, or an authorised retry after a failure: never a silent duplicate.
      if (a.type === "PRINT_START" && (s!.print.status === "idle" || (s!.print.status === "failed" && a.authorised)))
        return patch(
          {
            locked: true,
            print: {
              ...s!.print,
              status: "rendering",
              attempts: s!.print.attempts + 1,
              error: null,
              simulated: !!a.simulated,
            },
          },
          "printing",
        );
      return state;

    case "printing": {
      const p = s!.print;
      if (a.type === "PRINT_PROGRESS" && p.status !== "failed" && p.status !== "done")
        return patch({ print: { ...p, status: a.status, jobId: a.jobId ?? p.jobId } });
      if (a.type === "PRINT_SUCCEEDED" && p.status !== "failed") return patch({ print: { ...p, status: "done" } }, "done");
      if (a.type === "PRINT_FAILED") return patch({ print: { ...p, status: "failed", error: a.error } });
      if (a.type === "PRINT_START" && p.status === "failed" && a.authorised)
        return patch({
          print: { ...p, status: "rendering", attempts: p.attempts + 1, error: null, simulated: !!a.simulated },
        });
      if (a.type === "PRINT_BACK_TO_PREVIEW" && p.status === "failed")
        return set("preview"); // design is kept; status stays "failed" so a retry still needs authorisation
      return state;
    }

    case "done":
      return state;
  }
}

export function currentDesign(s: Session | null): Design | null {
  return s?.history?.present ?? null;
}
