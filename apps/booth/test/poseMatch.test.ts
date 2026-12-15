import { test } from "node:test";
import assert from "node:assert/strict";
import { matchPose, FEEDBACK_TEXT } from "../src/vision/poseMatch";
import { AutoCapture } from "../src/vision/autoCapture";
import { POSES, POSE_BY_ID, posesFor, referenceHandsInFrame, referenceBox, type Pt } from "../src/poses/poses";
import { DEFAULT_TOLERANCE } from "../src/config/settings";

const ASPECT = 1;
const opts = { aspect: ASPECT, forgiveness: 1 };
const ref = (id: string, mirrored = false) => referenceHandsInFrame(POSE_BY_ID[id], ASPECT, mirrored);
const shift = (hands: Pt[][], dx: number, dy: number) => hands.map((h) => h.map(([x, y]) => [x + dx, y + dy] as Pt));
const scale = (hands: Pt[][], k: number) =>
  hands.map((h) => {
    const cx = h.reduce((s, p) => s + p[0], 0) / h.length;
    const cy = h.reduce((s, p) => s + p[1], 0) / h.length;
    return h.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k] as Pt);
  });

test("there are exactly four poses per hand mode, eight in total", () => {
  assert.equal(POSES.length, 8);
  assert.equal(posesFor("one").length, 4);
  assert.equal(posesFor("two").length, 4);
  for (const p of POSES) {
    assert.equal(p.landmarks.length, p.hands === "one" ? 1 : 2);
    for (const h of p.landmarks) assert.equal(h.length, 21);
    assert.ok(p.outline.length > 0, `${p.id} has an outline`);
  }
});

test("reference photo is contain-fitted into the capture frame", () => {
  const b = referenceBox(1);
  assert.equal(b.w, 1);
  assert.ok(Math.abs(b.h - 0.8) < 1e-9);
  assert.ok(Math.abs(b.y - 0.1) < 1e-9);
});

test("every pose matches its own reference", () => {
  for (const p of POSES) {
    const r = matchPose(ref(p.id), ref(p.id), p.tolerance, opts);
    assert.equal(r.status, "match", p.id);
    assert.equal(r.feedback, "hold");
  }
});

test("two-hand matching is independent of detection order", () => {
  for (const p of posesFor("two")) {
    const hands = ref(p.id);
    const r = matchPose([hands[1], hands[0]], hands, p.tolerance, opts);
    assert.equal(r.status, "match", p.id);
    assert.deepEqual(r.assignment, [1, 0]);
  }
});

test("small natural variations are forgiven", () => {
  const p = POSE_BY_ID["main-character"];
  const varied = scale(shift(ref(p.id), 0.03, -0.02), 1.12);
  assert.equal(matchPose(varied, ref(p.id), p.tolerance, opts).status, "match");
});

test("wrong hand count never matches", () => {
  const one = POSE_BY_ID["main-character"];
  const two = POSE_BY_ID["double-take"];
  assert.equal(matchPose([], ref(one.id), one.tolerance, opts).status, "no-hands");
  assert.equal(matchPose(ref(two.id), ref(one.id), one.tolerance, opts).feedback, "only-one");
  assert.equal(matchPose([ref(two.id)[0]], ref(two.id), two.tolerance, opts).feedback, "need-two");
});

test("position feedback points the right way", () => {
  const p = POSE_BY_ID["main-character"];
  assert.equal(matchPose(shift(ref(p.id), 0.5, 0), ref(p.id), p.tolerance, opts).feedback, "left");
  assert.equal(matchPose(shift(ref(p.id), -0.5, 0), ref(p.id), p.tolerance, opts).feedback, "right");
  assert.equal(FEEDBACK_TEXT.left, "A little to the left");
});

test("hands too small asks the customer to move closer", () => {
  const p = POSE_BY_ID["main-character"];
  const r = matchPose(scale(ref(p.id), 0.5), ref(p.id), p.tolerance, opts);
  assert.equal(r.status, "adjust");
  assert.equal(r.feedback, "closer");
});

test("a different pose does not match (incorrect positioning cannot trigger capture)", () => {
  for (const mode of ["one", "two"] as const) {
    for (const target of posesFor(mode)) {
      for (const other of posesFor(mode)) {
        if (other.id === target.id) continue;
        const r = matchPose(ref(other.id), ref(target.id), target.tolerance, opts);
        assert.notEqual(r.status, "match", `${other.id} must not match ${target.id}`);
      }
    }
  }
});

test("mirrored reference matches the other hand", () => {
  const p = POSE_BY_ID["show-off"];
  const r = matchPose(ref(p.id, true), ref(p.id, true), p.tolerance, opts);
  assert.equal(r.status, "match");
  const wrong = matchPose(ref(p.id, true), ref(p.id, false), p.tolerance, opts);
  assert.notEqual(wrong.status, "match");
});

test("tolerances are configurable via forgiveness", () => {
  const p = POSE_BY_ID["main-character"];
  const off = shift(ref(p.id), 0.12, 0);
  assert.notEqual(matchPose(off, ref(p.id), DEFAULT_TOLERANCE, { aspect: 1, forgiveness: 0.5 }).status, "match");
  assert.equal(matchPose(off, ref(p.id), DEFAULT_TOLERANCE, { aspect: 1, forgiveness: 2.5 }).status, "match");
});

const cfg = { holdMs: 600, stability: 0.12, countdownMs: 3000, cancelFactor: 1.6, cancelGraceMs: 250 };

function feed(ac: AutoCapture, hands: Pt[][], target: Pt[][], from: number, to: number, step = 66) {
  const p = POSE_BY_ID["main-character"];
  let st = ac.state;
  for (let t = from; t <= to; t += step) {
    const match = matchPose(hands, target, p.tolerance, opts);
    const palms = hands.map((h) => ({ center: h[9], size: 0.2 }));
    st = ac.update({ t, match, palms });
  }
  return st;
}

test("matched, steady hands start the countdown and capture after it completes", () => {
  const ac = new AutoCapture(cfg);
  const target = ref("main-character");
  let st = feed(ac, target, target, 0, 400);
  assert.equal(st.phase, "positioning");
  st = feed(ac, target, target, 466, 1500);
  assert.equal(st.phase, "countdown");
  assert.ok(st.secondsLeft! <= 3 && st.secondsLeft! >= 1);
  st = feed(ac, target, target, 1566, 5000);
  assert.equal(st.phase, "capture");
});

test("incorrect positioning never starts the countdown", () => {
  const ac = new AutoCapture(cfg);
  const target = ref("main-character");
  const st = feed(ac, shift(target, 0.35, 0), target, 0, 10000);
  assert.equal(st.phase, "positioning");
});

test("moving out of position during the countdown cancels it", () => {
  const ac = new AutoCapture(cfg);
  const target = ref("main-character");
  let st = feed(ac, target, target, 0, 1500);
  assert.equal(st.phase, "countdown");
  st = feed(ac, shift(target, 0.4, 0), target, 1566, 2200);
  assert.equal(st.phase, "positioning");
  assert.ok(st.cancelledAt !== null);
});

test("a single glitchy frame does not cancel the countdown", () => {
  const ac = new AutoCapture(cfg);
  const target = ref("main-character");
  feed(ac, target, target, 0, 1500);
  let st = feed(ac, [], target, 1566, 1566);
  assert.equal(st.phase, "countdown");
  st = feed(ac, target, target, 1632, 5000);
  assert.equal(st.phase, "capture");
});

test("a slow detector (a few frames a second) still reaches the countdown", () => {
  const ac = new AutoCapture(cfg);
  const target = ref("main-character");
  const st = feed(ac, target, target, 0, 3000, 450);
  assert.notEqual(st.phase, "positioning");
});

test("a slow detector still refuses unsteady hands", () => {
  const ac = new AutoCapture(cfg);
  const target = ref("main-character");
  let st = ac.state;
  for (let i = 0, t = 0; t <= 4000; i++, t += 450) {
    const h = shift(target, i % 2 ? 0.04 : -0.04, 0);
    const match = matchPose(h, target, POSE_BY_ID["main-character"].tolerance, opts);
    st = ac.update({ t, match, palms: h.map((x) => ({ center: x[9], size: 0.2 })) });
  }
  assert.equal(st.phase, "positioning");
});
