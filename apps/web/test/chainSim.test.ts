import assert from "node:assert/strict";
import { test } from "node:test";
import { BALLS, ChainSim, PITCH, type Hanger } from "../lib/keyring/chainSim";

const can: Hanger = { id: "can", toCentre: [0, -8.04, -26.5], radius: 14, mass: 12, lid: { radius: 13, axisY: -7.82, top: -2.5 } };
const charm: Hanger = { id: "charm", toCentre: [0, 0, -14], radius: 12, mass: 4 };
const run = (sim: ChainSim, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) sim.step(1 / 60);
};
const stretch = (sim: ChainSim) =>
  Math.max(
    ...sim.balls.map((p, i) => {
      const q = sim.balls[(i + 1) % BALLS]!;
      return Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / PITCH - 1);
    }),
  );

test("a can hangs straight below the hook and comes to rest", () => {
  const sim = new ChainSim();
  sim.add(can);
  run(sim, 10);
  const body = sim.bodies[0]!;
  assert.ok(Math.hypot(body.centre[0], body.centre[1]) < 3.5, `centre ${body.centre}`);
  assert.ok(body.ring[2] < -60, `ring ${body.ring}`);
  assert.ok(stretch(sim) < 0.05, `stretch ${stretch(sim)}`);
  assert.ok(sim.liveliness() < 25, `speed ${sim.liveliness()}`);
  // The loop is behind the can's centre, so a real can hangs tilted by atan(8.04 / 26.5).
  const tilt = (Math.acos(body.rotation[8]!) * 180) / Math.PI;
  assert.ok(Math.abs(tilt - 16.9) < 3, `tilt ${tilt}`);
});

test("a can and a charm hang side by side without overlapping", () => {
  const sim = new ChainSim();
  run(sim, 4); // a settled chain first: the can then slides down right past the hook
  sim.add(can);
  run(sim, 2);
  sim.add(charm);
  run(sim, 10);
  const [a, b] = [sim.bodies[0]!, sim.bodies[1]!];
  assert.ok(Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]) > 25);
  assert.ok(Math.hypot(...sim.balls[0]!) < 1e-9, "the chain stays on its hook");
  assert.ok(b.centre[0] < a.centre[0], "charm hangs on the viewer's left");
  assert.ok(stretch(sim) < 0.05, `stretch ${stretch(sim)}`);
});

test("it swings when pushed and settles again", () => {
  const sim = new ChainSim();
  sim.add(can);
  run(sim, 8);
  const rest = sim.bodies[0]!.centre[0];
  sim.push(400, 0);
  run(sim, 0.12);
  assert.ok(sim.bodies[0]!.centre[0] - rest > 8);
  run(sim, 12);
  assert.ok(Math.abs(sim.bodies[0]!.centre[0] - rest) < 2);
});
