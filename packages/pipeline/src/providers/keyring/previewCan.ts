import type { Manifold as Solid, ManifoldToplevel } from "manifold-3d";
import { CAN } from "@fishbelly/core";
import { buildCan, splitCan } from "./canBody";

// The can the browser shows, made from the very solid that gets printed.
// Meshes: `label` (gets the artwork), `inside` (the lever's mouth), `metal`.

type Pick = (radius: number, z: number, flat: boolean) => boolean;

function triangles(solid: Solid, keep: Pick = () => true): Float32Array {
  const { vertProperties: v, triVerts: t } = solid.getMesh64();
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 3) {
    const p = [0, 1, 2].flatMap((n) => Array.from(v.slice(t[i + n]! * 3, t[i + n]! * 3 + 3)));
    const radius = Math.hypot((p[0]! + p[3]! + p[6]!) / 3, (p[1]! + p[4]! + p[7]!) / 3);
    const flat = Math.max(p[2]!, p[5]!, p[8]!) - Math.min(p[2]!, p[5]!, p[8]!) < 1e-6;
    if (keep(radius, p[2]!, flat)) out.push(...p);
  }
  return Float32Array.from(out);
}

export function canGlb(k: ManifoldToplevel): Buffer {
  const { metal, band } = splitCan(buildCan(k));
  const isCut: Pick = (_, z, flat) => flat && (Math.abs(z - CAN.labelBottom) < 1e-6 || Math.abs(z - CAN.labelTop) < 1e-6);
  const isOutside: Pick = (radius, _, flat) => !flat && radius > CAN.radius - 0.2;
  const meshes = {
    label: triangles(band, (...a) => isOutside(...a)),
    inside: triangles(band, (...a) => !isOutside(...a) && !isCut(...a)),
    metal: triangles(metal, (...a) => !isCut(...a)),
  };

  const data = Object.values(meshes);
  let offset = 0;
  const bufferViews = data.map((d) => ({ buffer: 0, byteOffset: (offset += d.byteLength) - d.byteLength, byteLength: d.byteLength }));
  const accessors = data.map((d, bufferView) => {
    const axis = (n: number) => d.filter((_, i) => i % 3 === n);
    const edge = (pick: (a: number, b: number) => number) => [0, 1, 2].map((n) => axis(n).reduce(pick));
    return { bufferView, componentType: 5126, count: d.length / 3, type: "VEC3", min: edge((a, b) => Math.min(a, b)), max: edge((a, b) => Math.max(a, b)) };
  });
  const names = Object.keys(meshes);
  const json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: names.map((_, i) => i) }],
    nodes: names.map((name, mesh) => ({ name, mesh })),
    meshes: names.map((name, i) => ({ name, primitives: [{ attributes: { POSITION: i } }] })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  });
  const chunk = (type: number, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(body.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, body]);
  };
  const body = Buffer.concat([
    chunk(0x4e4f534a, Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4))),
    chunk(0x004e4942, Buffer.concat(data.map((d) => Buffer.from(d.buffer, d.byteOffset, d.byteLength)))),
  ]);
  const head = Buffer.alloc(12);
  head.write("glTF", 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}
