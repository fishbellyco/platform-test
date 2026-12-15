import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultSettings, loadSettings } from "../src/config/settings";

const store = (v: unknown) => ({ getItem: () => JSON.stringify(v) });

test("camera is mirrored by default", () => {
  assert.equal(defaultSettings().camera.mirror, true);
  assert.equal(loadSettings(undefined).camera.mirror, true);
});

test("settings saved before v2 pick up the mirrored default", () => {
  const old = { version: 1, camera: { mirror: false, zoom: 1.5 } };
  const s = loadSettings(store(old));
  assert.equal(s.camera.mirror, true);
  assert.equal(s.camera.zoom, 1.5);
  assert.equal(s.version, 2);
});

test("an explicit choice saved under v2 is kept", () => {
  const s = loadSettings(store({ version: 2, camera: { mirror: false } }));
  assert.equal(s.camera.mirror, false);
});
