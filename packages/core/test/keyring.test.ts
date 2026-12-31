import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHARMS, CIRCUMFERENCE, enforceConstraints, evaluateMeasurements, FLAVOURS, getTemplate, labelLayout, missingOptions,
  personalTextRings, TEXT_AREA,
} from "../src/index";

const template = getTemplate("moth_keyring_001")!;
const options = (o: Record<string, unknown>) => enforceConstraints({ options: o }, template);

test("text is upper-cased, trimmed and held to 10 characters", () => {
  assert.equal(options({ text: "  fish  belly " }).spec.options?.text, "FISH BELLY");
  const long = options({ text: "abcdefghijklm" });
  assert.equal(long.spec.options?.text, "ABCDEFGHIJ");
  assert.match(long.adjustments.join(), /up to 10/);
  assert.equal(options({ text: "zoe\u0308" }).spec.options?.text, "ZOË", "combining accents count as one letter");
});

test("characters the label font can't print are dropped, with a note", () => {
  const { spec, adjustments } = options({ text: "<b>🍸 Al" });
  assert.equal(spec.options?.text, "B AL");
  assert.equal(adjustments.length, 1);
});

test("unknown flavours and charms never reach the design", () => {
  const { spec } = options({ flavour: "cola", charm: "../../etc", handle: "gold" });
  assert.deepEqual(spec.options, {});
  assert.deepEqual(missingOptions(spec, template), ["flavour"]);
  assert.deepEqual(missingOptions(options({ flavour: FLAVOURS[0]!.id }).spec, template), []);
});

test("five flavours and ten charms, all distinct", () => {
  assert.equal(new Set(FLAVOURS.map((f) => f.id)).size, 5);
  assert.equal(new Set(CHARMS.map((c) => c.id)).size, 10);
});

test("the widest possible text fits its panel and stays thick enough to print", () => {
  for (const text of ["WWWWWWWWWW", "I", "Æ".repeat(10), "FISH BELLY"]) {
    const { rings, capMm } = personalTextRings(text);
    const flat = rings.flat();
    const s = flat.filter((_, i) => i % 2 === 0);
    const z = flat.filter((_, i) => i % 2 === 1);
    assert.ok(Math.min(...z) >= TEXT_AREA.bottom - 0.01 && Math.max(...z) <= TEXT_AREA.top + 0.01, text);
    // Clear of the longest label line and the starburst on one side and the lever pocket on the other.
    assert.ok(Math.min(...s) > 22 && Math.max(...s) < 32, `${text}: ${Math.min(...s)}..${Math.max(...s)}`);
    // Bold stems are about a fifth of the capital height; a 0.4 mm nozzle needs 0.4 mm.
    assert.ok(capMm * 0.2 >= 0.4, `${text}: capitals ${capMm.toFixed(2)} mm`);
  }
});

test("every flavour's own lettering stays on the front panel", () => {
  for (const flavour of FLAVOURS) {
    for (const shape of labelLayout(flavour, "")) {
      const flat = shape.rings.flat();
      const s = flat.filter((_, i) => i % 2 === 0);
      const z = flat.filter((_, i) => i % 2 === 1);
      assert.ok(Math.max(...s.map(Math.abs)) <= CIRCUMFERENCE / 2 + 1e-9);
      if (shape.part === "title" || shape.part === "details") {
        assert.ok(Math.min(...s) > -13 && Math.max(...s) < 20, `${flavour.id} ${shape.part}: ${Math.max(...s)}`);
        assert.ok(Math.min(...z) > 13.6, `${flavour.id} ${shape.part} runs into the starburst`);
      }
    }
  }
});

test("a perfect mesh still waits for the lever to be signed off on a real print", () => {
  const extra = { can_diameter: 28, front_to_back: 28, lever_root_thickness: 1.733, lever_tip_thickness: 1.041, lever_mouth_height: 10.411 };
  const m = { heightMm: 56.57, maxDiameterMm: null, baseDiameterMm: null, minWallThicknessMm: null, watertight: true, extra };
  assert.equal(evaluateMeasurements(m, template).outcome, "needs_review");
  assert.equal(evaluateMeasurements({ ...m, extra: { ...extra, lever_root_thickness: 1.4 } }, template).outcome, "failed");
  const signed = { ...template, validation: { ...template.validation, signOffs: { lever_print_trial: true } } };
  assert.equal(evaluateMeasurements(m, signed).outcome, "production_ready");
});
