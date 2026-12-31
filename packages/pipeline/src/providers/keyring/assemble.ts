import Module, { type Manifold as Solid, type ManifoldToplevel } from "manifold-3d";
import { CAN, CIRCUMFERENCE, FLAVOUR_BY_ID, KEYRING_COLOURS, labelLayout, type DesignSpec, type LabelShape } from "@fishbelly/core";
import { read3mf, write3mf, type ColouredPart, type Part } from "./threeMf";

// Builds the printable can: the approved prototype's own body, lid, loop and lever, with this
// customer's label set into it. The lever and lid solids are carried over untouched.

let kernel: Promise<ManifoldToplevel> | null = null;
export function geometryKernel(): Promise<ManifoldToplevel> {
  kernel ??= Module().then((m) => {
    m.setup();
    return m;
  });
  return kernel;
}

interface Master {
  /** Lever, base, lid and loop. */
  metal: Solid;
  /** The label band as one plain solid, artwork removed. */
  band: Solid;
}

const toSolid = (k: ManifoldToplevel, part: Part): Solid => {
  const mesh = new k.Mesh64({
    numProp: 3,
    vertProperties: Float64Array.from(part.vertices),
    triVerts: Uint32Array.from(part.triangles),
  });
  mesh.merge();
  return new k.Manifold(mesh);
};

function splitMaster(k: ManifoldToplevel, parts: Part[]): Master {
  if (!parts.length) throw new Error("The keyring master file has no parts in it.");
  const whole = k.Manifold.union(parts.map((p) => toSolid(k, p)));
  const [aboveBottom, bottom] = whole.splitByPlane([0, 0, 1], CAN.labelBottom);
  const [top, band] = aboveBottom.splitByPlane([0, 0, 1], CAN.labelTop);
  if (bottom.isEmpty() || top.isEmpty() || band.isEmpty()) {
    throw new Error("The keyring master file isn't a full can. Use the complete model, not the fit test.");
  }
  return { metal: k.Manifold.union([bottom, top]), band };
}

/** Wraps flat label artwork round the can as solid inlays that poke just through the surface. */
function wrap(k: ManifoldToplevel, shapes: LabelShape[], band: Solid): Solid {
  const inlays: Solid[] = [];
  for (const shape of shapes) {
    const pieces: Solid[] = [];
    const rings = shape.rings.map((ring) => {
      const points: [number, number][] = [];
      for (let i = 0; i < ring.length; i += 2) points.push([ring[i]!, ring[i + 1]!]);
      return points;
    });
    // Font outlines run clockwise, which the plain constructor would treat as empty.
    const flat = k.CrossSection.nonZero(rings);
    // Two overlapping halves, so a band that goes all the way round never meets itself mid-warp.
    const half = CIRCUMFERENCE / 2;
    for (const [from, to] of [[-half - 0.01, 0.01], [-0.01, half + 0.01]] as const) {
      const side = flat.intersect(k.CrossSection.square([to - from, 100]).translate([from, 0]));
      if (side.isEmpty()) continue;
      pieces.push(
        side
          .extrude(CAN.inlayDepth + 0.5)
          .refineToLength(1)
          .warp((v) => {
            const angle = v[0] / CAN.radius - Math.PI / 2;
            const r = CAN.radius - CAN.inlayDepth + v[2];
            const z = v[1];
            v[0] = r * Math.cos(angle);
            v[1] = r * Math.sin(angle);
            v[2] = z;
          }),
      );
    }
    const inlay = k.Manifold.union(pieces).intersect(band);
    // The lever pocket cuts into the trim, but artwork and lettering must arrive whole.
    if (shape.part !== "trim") {
      const { radius: r, inlayDepth: d } = CAN;
      const expected = flat.area() * d * (1 - d / (2 * r));
      if (Math.abs(inlay.volume() / expected - 1) > 0.03) {
        throw new Error(`The ${shape.part.replace("_", " ")} did not come out complete on the can.`);
      }
    }
    inlays.push(inlay);
  }
  return k.Manifold.union(inlays);
}

export async function assembleCan(masterFile: Uint8Array, spec: DesignSpec): Promise<Uint8Array> {
  const flavour = FLAVOUR_BY_ID.get(spec.options?.flavour ?? "");
  if (!flavour) throw new Error("The design has no flavour.");
  const text = spec.options?.text ?? "";
  const k = await geometryKernel();
  const master = splitMaster(k, read3mf(masterFile));
  const shapes = labelLayout(flavour, text);
  const inlay = (colour: LabelShape["colour"]) =>
    wrap(k, shapes.filter((s) => s.colour === colour), master.band);

  const accent = inlay("accent");
  const white = inlay("white").subtract(accent);
  const silver = inlay("silver");
  const black = master.band.subtract(k.Manifold.union([accent, white, silver]));

  const part = (solid: Solid, name: string, colourName: string, colour: string): ColouredPart => {
    if (solid.isEmpty()) throw new Error(`${name} came out empty.`);
    const mesh = solid.getMesh64();
    return { name, colourName, colour, vertices: mesh.vertProperties, triangles: mesh.triVerts };
  };
  const { black: k0, white: w0, silver: s0 } = KEYRING_COLOURS;
  return write3mf(
    `MOTH ${flavour.name} keyring${text ? ` - ${text}` : ""}`,
    "Can keyring with rear tab lever. Print upright.",
    [
      part(black, "Black body", "Black", k0),
      part(white, "White lettering, starburst, trim and personal text", "White", w0),
      part(accent, "Flavour stripe", flavour.name, flavour.accent),
      part(k.Manifold.union([master.metal, silver]), "Silver text, lid, loop and tab lever", "Silver", s0),
    ],
  );
}
