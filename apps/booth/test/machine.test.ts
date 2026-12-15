import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reducer,
  initialState,
  canEdit,
  isFinalRetakeNext,
  retakesLeft,
  currentDesign,
  type Action,
  type AppState,
  type Photo,
} from "../src/state/machine";
import { clampText, MAX_TEXT_CHARS, type TextElement } from "../src/studio/design";
import { cardLayout, captureAspect, printPixels, makeCardId } from "../src/config/card";
import { defaultSettings, mergeSettings, hashPin, DEFAULT_PIN } from "../src/config/settings";

const run = (s: AppState, ...actions: Action[]) => actions.reduce(reducer, s);
const photo = (n: number): Photo => ({ id: `p${n}`, url: `blob:${n}`, width: 2000, height: 2000, takenAt: n });
const approve = (now = 1000): Action => ({
  type: "APPROVE",
  now,
  studioMs: 300_000,
  frameId: "retro-booth",
  frameColors: { primary: "#f00", secondary: "#fff" },
});

function toReview() {
  return run(
    initialState,
    { type: "START", sessionId: "s1", cardId: "FB-AAAA-BBBB", now: 0 },
    { type: "CHOOSE_HANDS", mode: "one" },
    { type: "CHOOSE_POSE", poseId: "main-character" },
    { type: "PHOTO_TAKEN", photo: photo(0) },
  );
}

test("journey follows the required order", () => {
  let s = run(initialState, { type: "START", sessionId: "s1", cardId: "x", now: 0 });
  assert.equal(s.stage, "hands");
  s = reducer(s, { type: "CHOOSE_HANDS", mode: "two" });
  assert.equal(s.stage, "pose");
  s = reducer(s, { type: "CHOOSE_POSE", poseId: "double-take" });
  assert.equal(s.stage, "camera");
  s = reducer(s, { type: "PHOTO_TAKEN", photo: photo(0) });
  assert.equal(s.stage, "review");
  s = reducer(s, approve());
  assert.equal(s.stage, "studio");
  s = reducer(s, { type: "FINISH_DESIGN" });
  assert.equal(s.stage, "preview");
  s = reducer(s, { type: "PRINT_START" });
  assert.equal(s.stage, "printing");
  s = reducer(s, { type: "PRINT_SUCCEEDED" });
  assert.equal(s.stage, "done");
  s = reducer(s, { type: "RESET" });
  assert.deepEqual(s, initialState);
});

test("invalid actions are ignored", () => {
  const s = run(initialState, { type: "PHOTO_TAKEN", photo: photo(0) }, approve(), { type: "PRINT_START" });
  assert.equal(s, initialState);
});

test("back buttons change hand mode and pose", () => {
  let s = run(initialState, { type: "START", sessionId: "s", cardId: "c", now: 0 }, { type: "CHOOSE_HANDS", mode: "one" });
  s = reducer(s, { type: "BACK" });
  assert.equal(s.stage, "hands");
  assert.equal(s.session!.handMode, null);
});

test("one photo plus at most four retakes, warning before the final one", () => {
  const max = 4;
  let s = toReview();
  for (let i = 1; i <= 4; i++) {
    assert.equal(isFinalRetakeNext(s.session!, max), i === 4, `warning state before retake ${i}`);
    s = reducer(s, { type: "RETAKE", maxRetakes: max });
    assert.equal(s.stage, "camera");
    s = reducer(s, { type: "PHOTO_TAKEN", photo: photo(i) });
  }
  assert.equal(s.session!.photos.length, 5);
  assert.equal(retakesLeft(s.session!, max), 0);
  const blocked = reducer(s, { type: "RETAKE", maxRetakes: max });
  assert.equal(blocked.stage, "review");
});

test("customer can pick an earlier photo to approve", () => {
  let s = toReview();
  s = run(s, { type: "RETAKE", maxRetakes: 4 }, { type: "PHOTO_TAKEN", photo: photo(1) }, { type: "SELECT_PHOTO", index: 0 }, approve());
  assert.equal(s.session!.approvedPhoto, 0);
  assert.equal(currentDesign(s.session)!.photos[0], "blob:0");
});

test("studio deadline is fixed and returning to the editor never extends it", () => {
  let s = run(toReview(), approve(1000));
  const deadline = s.session!.studioDeadline!;
  assert.equal(deadline, 301_000);
  s = run(s, { type: "FINISH_DESIGN" }, { type: "BACK_TO_EDITOR", now: 200_000 });
  assert.equal(s.stage, "studio");
  assert.equal(s.session!.studioDeadline, deadline);
  s = run(s, { type: "FINISH_DESIGN" }, { type: "BACK_TO_EDITOR", now: 301_000 });
  assert.equal(s.stage, "preview");
  assert.equal(s.session!.locked, true);
});

test("timer expiry keeps the design and locks editing", () => {
  let s = run(toReview(), approve(0), {
    type: "DESIGN",
    op: { op: "add", element: { id: "t1", kind: "text", text: "hello", font: "serif", color: "#000", x: 1, y: 1, rotation: 0, scale: 1 } },
  });
  const early = reducer(s, { type: "TIMER_EXPIRED", now: 100 });
  assert.equal(early.stage, "studio", "expiry before the deadline is ignored");
  s = reducer(s, { type: "TIMER_EXPIRED", now: 300_000 });
  assert.equal(s.stage, "preview");
  assert.equal(currentDesign(s.session)!.elements.length, 1);
  assert.equal(canEdit(s.session!, 300_000), false);
});

test("undo, redo and text edit coalescing", () => {
  let s = run(toReview(), approve(0));
  const el: TextElement = { id: "t", kind: "text", text: "", font: "sans", color: "#000", x: 0, y: 0, rotation: 0, scale: 1 };
  s = reducer(s, { type: "DESIGN", op: { op: "add", element: el } });
  for (const t of ["h", "hi", "hi!"]) s = reducer(s, { type: "DESIGN", op: { op: "update", id: "t", patch: { text: t } }, coalesce: "type:t" });
  assert.equal((currentDesign(s.session)!.elements[0] as TextElement).text, "hi!");
  s = reducer(s, { type: "UNDO" });
  assert.equal(currentDesign(s.session)!.elements[0] && (currentDesign(s.session)!.elements[0] as TextElement).text, "");
  s = reducer(s, { type: "UNDO" });
  assert.equal(currentDesign(s.session)!.elements.length, 0);
  s = run(s, { type: "REDO" }, { type: "REDO" });
  assert.equal((currentDesign(s.session)!.elements[0] as TextElement).text, "hi!");
});

test("text elements are limited to 15 characters including spaces", () => {
  assert.equal(MAX_TEXT_CHARS, 15);
  assert.equal(clampText("nails nails nails!"), "nails nails nai");
  assert.equal(Array.from(clampText("★".repeat(20))).length, 15);
  let s = run(toReview(), approve(0));
  s = reducer(s, {
    type: "DESIGN",
    op: { op: "add", element: { id: "t", kind: "text", text: "x".repeat(40), font: "serif", color: "#000", x: 0, y: 0, rotation: 0, scale: 1 } },
  });
  s = reducer(s, { type: "DESIGN", op: { op: "update", id: "t", patch: { text: "y".repeat(40) } } });
  assert.equal((currentDesign(s.session)!.elements[0] as TextElement).text.length, 15);
});

test("layering and duplication", () => {
  let s = run(toReview(), approve(0));
  const mk = (id: string) => ({ id, kind: "sticker" as const, stickerId: "star", x: 0, y: 0, rotation: 0, scale: 1 });
  s = run(s, { type: "DESIGN", op: { op: "add", element: mk("a") } }, { type: "DESIGN", op: { op: "add", element: mk("b") } });
  s = reducer(s, { type: "DESIGN", op: { op: "forward", id: "a" } });
  assert.deepEqual(currentDesign(s.session)!.elements.map((e) => e.id), ["b", "a"]);
  s = reducer(s, { type: "DESIGN", op: { op: "duplicate", id: "b", newId: "c" } });
  assert.deepEqual(currentDesign(s.session)!.elements.map((e) => e.id), ["b", "a", "c"]);
  s = reducer(s, { type: "DESIGN", op: { op: "frame", frameId: "gingham" } });
  assert.equal(currentDesign(s.session)!.elements.length, 3, "switching frames keeps stickers and text");
});

test("print failure keeps the design, retry needs authorisation, active print blocks reset", () => {
  let s = run(toReview(), approve(0), { type: "FINISH_DESIGN" }, { type: "PRINT_START" });
  assert.equal(reducer(s, { type: "RESET" }), s, "cannot reset while printing");
  assert.equal(reducer(s, { type: "PRINT_START" }), s, "no duplicate submission");
  s = reducer(s, { type: "PRINT_FAILED", error: "paper jam" });
  assert.equal(s.session!.print.status, "failed");
  assert.ok(currentDesign(s.session));
  assert.equal(reducer(s, { type: "PRINT_START" }), s, "unauthorised retry refused");
  s = reducer(s, { type: "PRINT_BACK_TO_PREVIEW" });
  assert.equal(s.stage, "preview");
  assert.equal(reducer(s, { type: "PRINT_START" }), s, "still needs authorisation from the preview");
  s = reducer(s, { type: "PRINT_START", authorised: true });
  assert.equal(s.session!.print.status, "rendering");
  assert.equal(s.session!.print.attempts, 2);
});

test("reset clears every trace of the session", () => {
  const s = run(toReview(), approve(0), { type: "RESET" });
  assert.equal(s.session, null);
  assert.equal(s.stage, "welcome");
});

test("default card is 54 x 85.6 mm and prints at >= 638 x 1011 px", () => {
  const s = defaultSettings();
  const l = cardLayout(s.card);
  assert.equal(l.width, 54);
  assert.equal(l.height, 85.6);
  const px = printPixels(l);
  assert.ok(px.trimWidth >= 638 && px.trimHeight >= 1011, `${px.trimWidth}x${px.trimHeight}`);
  assert.ok(Math.abs(l.width / l.height - 0.631) < 0.001);
  assert.equal(captureAspect(l), 1);
  const slot = l.slots[0];
  assert.ok(slot.y > l.header.y + l.header.h - 0.01 && slot.y + slot.h < l.footer.y);
});

test("card ids are short and unambiguous", () => {
  const id = makeCardId();
  assert.match(id, /^FB-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});

test("settings merge keeps new defaults and clamps bad values", () => {
  const s = mergeSettings(defaultSettings(), { timing: { maxRetakes: 99, countdownSec: 3 }, extra: 1 });
  assert.equal(s.timing.maxRetakes, 10);
  assert.equal(s.timing.studioSec, 300);
  assert.equal(s.adminPinHash, hashPin(DEFAULT_PIN));
});
