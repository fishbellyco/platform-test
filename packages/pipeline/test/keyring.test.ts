import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CHARMS, FLAVOURS, getTemplate, KEYRING_COLOURS } from "@fishbelly/core";
import {
  approveDesign, buildCan, canGlb, createSession, geometryKernel, LEVER, MemoryAssetStorage, MemoryStore, mockProviders,
  read3mf, runProduction, submitOptions, submitPrompt, write3mf, type Deps,
} from "../src/index";

const makeDeps = (): Deps => ({
  store: new MemoryStore(),
  assets: new MemoryAssetStorage(),
  providers: mockProviders,
});
async function make(deps: Deps, options: Record<string, string>) {
  const session = await createSession(deps, { templateId: "moth_keyring_001", brandId: "moth" });
  const version = await submitOptions(deps, session.id, options);
  const approved = await approveDesign(deps, session.id, version.id);
  return { session, version, asset: await runProduction(deps, approved.id) };
}

test("keyring journey: options -> approve -> four-colour print file, held for review", async () => {
  const deps = makeDeps();
  const { session, version, asset } = await make(deps, { flavour: "margarita", text: "Fishbelly", charm: "palm" });
  assert.deepEqual(version.spec.options, { flavour: "margarita", text: "FISHBELLY", charm: "palm" });

  const status = Object.fromEntries(asset.checks.map((c) => [c.check, `${c.status} ${c.detail}`]));
  for (const key of ["can_diameter", "height", "front_to_back", "lever_root_thickness", "lever_tip_thickness", "lever_mouth_height", "watertight"]) {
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
    const deps = makeDeps();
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

const canFile = (can: Awaited<ReturnType<typeof buildCan>>) => {
  const mesh = can.getMesh64();
  return write3mf("Can", "", [
    { name: "Can", colourName: "Black", colour: KEYRING_COLOURS.black, vertices: mesh.vertProperties, triangles: mesh.triVerts },
  ]);
};

test("a changed lever is caught", async () => {
  const k = await geometryKernel();
  const wanted = getTemplate("moth_keyring_001")!.dimensions.lever_root_thickness!;
  const root = async (kneeThickness: number) => {
    const file = canFile(buildCan(k, { ...LEVER, kneeThickness }));
    return (await mockProviders.assembled.geometry.measure({ mesh: file, format: "3mf" })).extra!.lever_root_thickness!;
  };
  assert.ok(wanted.kind === "locked");
  assert.ok(Math.abs((await root(LEVER.kneeThickness)) - wanted.value) < 0.05);
  assert.ok(Math.abs((await root(1.4)) - wanted.value) > 0.05);
});

test("the can is one solid piece with a sealed lid and nothing sticking out", async () => {
  const k = await geometryKernel();
  const can = buildCan(k);
  assert.equal(can.decompose().length, 1);
  assert.equal(can.genus(), 1); // the hanging loop is the only hole right through
  const { min, max } = can.boundingBox();
  for (const v of [min[0], min[1], max[0], max[1]]) assert.ok(Math.abs(v) <= 14.001);
  // Solid metal right across the lid just under the score line, so the opening is still shut.
  const under = can.slice(47.1);
  assert.equal(under.numContour(), 1);
});

test("the preview can is the printed can", async () => {
  const glb = readFileSync(new URL("../../../apps/web/public/keyring/can.glb", import.meta.url));
  assert.ok(glb.equals(canGlb(await geometryKernel())), "run `pnpm keyring:preview` after changing the can");
});

test("a design needs a flavour", async () => {
  const deps = makeDeps();
  const session = await createSession(deps, { templateId: "moth_keyring_001", brandId: null });
  await assert.rejects(submitOptions(deps, session.id, { text: "HI" }), /Choose a flavour/);
  await assert.rejects(submitPrompt(deps, session.id, "make it blue"), /can't be customised that way/);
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
