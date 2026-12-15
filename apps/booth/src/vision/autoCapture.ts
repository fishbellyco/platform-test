// Decides when to start, cancel and complete the automatic countdown.
// Driven by one call per analysed frame; time is passed in so it is testable.

import type { MatchResult } from "./poseMatch";
import type { Pt } from "../poses/poses";

export type CapturePhase = "positioning" | "countdown" | "capture";

export interface AutoCaptureConfig {
  holdMs: number;
  /** wobble allowed during hold, in palm sizes */
  stability: number;
  countdownMs: number;
  /** countdown cancels if worst error exceeds this multiple of tolerance... */
  cancelFactor: number;
  /** ...for longer than this (absorbs single-frame tracking glitches) */
  cancelGraceMs: number;
}

export interface FrameInput {
  t: number;
  match: MatchResult;
  palms: { center: Pt; size: number }[];
}

export interface AutoCaptureState {
  phase: CapturePhase;
  /** ms the hands have been matched and steady */
  steadyMs: number;
  stable: boolean;
  countdownStart: number | null;
  /** whole seconds left to show (3, 2, 1) */
  secondsLeft: number | null;
  /** set when a countdown was just cancelled (for a friendly message) */
  cancelledAt: number | null;
}

export class AutoCapture {
  private samples: { t: number; palms: { center: Pt; size: number }[] }[] = [];
  private steadySince: number | null = null;
  private badSince: number | null = null;
  /** manual countdowns (staff/customer pressed snap) are not cancelled by the detector */
  private manual = false;
  state: AutoCaptureState = {
    phase: "positioning",
    steadyMs: 0,
    stable: false,
    countdownStart: null,
    secondsLeft: null,
    cancelledAt: null,
  };

  constructor(private cfg: AutoCaptureConfig) {}

  reset() {
    this.manual = false;
    this.samples = [];
    this.steadySince = null;
    this.badSince = null;
    this.state = {
      phase: "positioning",
      steadyMs: 0,
      stable: false,
      countdownStart: null,
      secondsLeft: null,
      cancelledAt: this.state.cancelledAt,
    };
  }

  /** Start the countdown immediately (manual capture / dev simulation). */
  forceCountdown(t: number) {
    if (this.state.phase !== "positioning") return;
    this.manual = true;
    this.state = { ...this.state, phase: "countdown", countdownStart: t, secondsLeft: Math.ceil(this.cfg.countdownMs / 1000) };
  }

  private isStable(t: number): boolean {
    const windowMs = Math.max(250, this.cfg.holdMs * 0.6);
    // keep the window, but never fewer than 3 samples: on a slow detector (a few frames a
    // second) the window alone would never hold enough to judge steadiness
    const recent = this.samples.filter((s) => t - s.t <= windowMs);
    this.samples = recent.length >= 3 ? recent : this.samples.slice(-3);
    if (this.samples.length < 3) return false;
    if (t - this.samples[0].t > windowMs * 4) return false;
    if (t - this.samples[0].t < windowMs * 0.5) return false;
    const n = this.samples[this.samples.length - 1].palms.length;
    if (this.samples.some((s) => s.palms.length !== n)) return false;
    for (let h = 0; h < n; h++) {
      let mx = 0;
      let my = 0;
      for (const s of this.samples) {
        mx += s.palms[h].center[0] / this.samples.length;
        my += s.palms[h].center[1] / this.samples.length;
      }
      const size = this.samples[this.samples.length - 1].palms[h].size || 1e-6;
      for (const s of this.samples) {
        if (Math.hypot(s.palms[h].center[0] - mx, s.palms[h].center[1] - my) / size > this.cfg.stability) return false;
      }
    }
    return true;
  }

  update(f: FrameInput): AutoCaptureState {
    const { t, match } = f;
    // keep palm samples in a stable order (by x) so hand index swaps don't read as movement
    const palms = [...f.palms].sort((a, b) => a.center[0] - b.center[0]);
    this.samples.push({ t, palms });
    const stable = this.isStable(t);

    if (this.state.phase === "capture") return this.state;

    if (this.state.phase === "countdown") {
      const bad = !this.manual && match.status !== "match" && (match.worst > this.cfg.cancelFactor || match.status !== "adjust");
      if (bad) {
        this.badSince ??= t;
        if (t - this.badSince > this.cfg.cancelGraceMs) {
          this.reset();
          this.state.cancelledAt = t;
          return this.state;
        }
      } else {
        this.badSince = null;
      }
      const elapsed = t - (this.state.countdownStart ?? t);
      if (elapsed >= this.cfg.countdownMs) {
        this.state = { ...this.state, phase: "capture", secondsLeft: 0, stable };
      } else {
        this.state = { ...this.state, secondsLeft: Math.ceil((this.cfg.countdownMs - elapsed) / 1000), stable };
      }
      return this.state;
    }

    // positioning
    if (match.status === "match" && stable) {
      this.steadySince ??= t;
    } else {
      this.steadySince = null;
    }
    const steadyMs = this.steadySince === null ? 0 : t - this.steadySince;
    if (steadyMs >= this.cfg.holdMs) {
      this.badSince = null;
      this.state = {
        ...this.state,
        phase: "countdown",
        countdownStart: t,
        secondsLeft: Math.ceil(this.cfg.countdownMs / 1000),
        steadyMs,
        stable,
      };
    } else {
      this.state = { ...this.state, steadyMs, stable };
    }
    return this.state;
  }
}
