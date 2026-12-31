import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CHARMS, FLAVOURS, KEYRING_COLOURS } from "@fishbelly/core";
import {
  approveDesign, createSession, geometryKernel, keyringProviders, MemoryAssetStorage, MemoryStore, mockProviders, read3mf,
  runProduction, submitOptions, submitPrompt, write3mf, type Deps,
} from "../src/index";

/** A plain can with the approved outside dimensions and lever, standing in for the private master file. */
async function standInMaster(leverThickness = 1.71): Promise<Uint8Array> {
  const { Manifold } = await geometryKernel();
  const can = Manifold.cylinder(48.25, 14, 14, 96)
    .subtract(Manifold.cube([20, 30, 6.14]).translate([-10, -1.3, 1.71]))
    .subtract(Manifold.cube([20, 30, 1.71 - leverThickness + 1e-9]).translate([-10, -1.3, leverThickness]))
    .add(Manifold.cube([6, 4, 9]).translate([-3, 5.7, 47.57]))
    .add(Manifold.cube([8, 8.495, 1.2]).translate([-4, 8, 0]));
  const mesh = can.getMesh64();
  return write3mf("Stand-in", "", [
    { name: "Can", colourName: "Black", colour: KEYRING_COLOURS.black, vertices: mesh.vertProperties, triangles: mesh.triVerts },
  ]);
}
const makeDeps = (master: () => Promise<Uint8Array>): Deps => ({
  store: new MemoryStore(),
  assets: new MemoryAssetStorage(),
  providers: { ...mockProviders, assembled: keyringProviders(master) },
});
async function make(deps: Deps, options: Record<string, string>) {
  const session = await createSession(deps, { templateId: "moth_keyring_001", brandId: "moth" });
  const version = await submitOptions(deps, session.id, options);
  const approved = await approveDesign(deps, session.id, version.id);
  return { session, version, asset: await runProduction(deps, approved.id) };
}

test("keyring journey: options -> approve -> four-colour print file, held for review", async () => {
  const deps = makeDeps(() => standInMaster());
  const { session, version, asset } = await make(deps, { flavour: "margarita", text: "Fishbelly", charm: "palm" });
  assert.deepEqual(version.spec.options, { flavour: "margarita", text: "FISHBELLY", charm: "palm" });

  const status = Object.fromEntries(asset.checks.map((c) => [c.check, `${c.status} ${c.detail}`]));
  for (const key of ["can_diameter", "height", "lever_reach", "lever_thickness", "lever_slot_height", "watertight"]) {
    assert.match(status[key]!, /^pass/, `${key}: ${status[key]}`);
  }
  assert.equal(asset.outcome, "needs_review");
  assert.match(asset.packList!.join(), /Palm tree/);

  const file = (await deps.assets.get(`models/${asset.approvedDesignId}.3mf`)).content as Uint8Array;
  assert.equal(read3mf(file).length, 4);
  const jobs = await deps.store.list("jobs", { sessionId: session.id });
  assert.deepEqual(jobs.map((j) => j.kind), ["preview", "model_3d", "geometry"]);
});

test("personal text really is cut into the can", async () => {
  const white = async (text: string) => {
    const deps = makeDeps(() => standInMaster());
    const { asset } = await make(deps, { flavour: "margarita", text });
    const file = (await deps.assets.get(`models/${asset.approvedDesignId}.3mf`)).content as Uint8Array;
    // White vertices on the text panel, clear of the trim and starburst.
    const part = read3mf(file)[1]!;
    let n = 0;
    for (let i = 0; i < part.vertices.length; i += 3) {
      if (part.vertices[i]! > 11 && part.vertices[i + 2]! > 14 && part.vertices[i + 2]! < 41) n++;
    }
    return n;
  };
  const [without, with_] = await Promise.all([white(""), white("HELLO")]);
  assert.equal(without, 0);
  assert.ok(with_ > 100);
});

test("a changed lever is caught", async () => {
  const { asset } = await make(makeDeps(() => standInMaster(1.3)), { flavour: "margarita" });
  assert.equal(asset.outcome, "failed");
});

test("a design needs a flavour, and no master file means no print file", async () => {
  const deps = makeDeps(() => Promise.reject(new Error("no master")));
  const session = await createSession(deps, { templateId: "moth_keyring_001", brandId: null });
  await assert.rejects(submitOptions(deps, session.id, { text: "HI" }), /Choose a flavour/);
  await assert.rejects(submitPrompt(deps, session.id, "make it blue"), /can't be customised that way/);
  await assert.rejects(make(deps, { flavour: "margarita" }), /no master/);
});

test("every charm has its print file, preview and thumbnail", () => {
  for (const { id } of CHARMS) {
    const parts = read3mf(readFileSync(new URL(`../assets/charms/${id}.3mf`, import.meta.url)));
    assert.ok(parts.length >= 2 && parts.length <= 4, id);
    for (const ext of ["glb", "webp"]) {
      assert.ok(existsSync(new URL(`../../../apps/web/public/keyring/charms/${id}.${ext}`, import.meta.url)), `${id}.${ext}`);
    }
  }
  assert.ok(FLAVOURS.length > 0);
});
