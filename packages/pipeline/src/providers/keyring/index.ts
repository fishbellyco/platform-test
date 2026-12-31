import {
  CAN,
  CHARM_BY_ID,
  CIRCUMFERENCE,
  FLAVOUR_BY_ID,
  KEYRING_COLOURS,
  labelLayout,
  type DesignSpec,
} from "@fishbelly/core";
import type { Providers } from "../types";
import { assembleCan } from "./assemble";
import { measureCan } from "./measure";

/** The label unrolled flat: a proof for the order record. The customer's own preview is live 3D. */
export function labelProofSvg(spec: DesignSpec): string {
  const flavour = FLAVOUR_BY_ID.get(spec.options?.flavour ?? "");
  if (!flavour) throw new Error("The design has no flavour.");
  const { black, white, silver } = KEYRING_COLOURS;
  const fill = { white, silver, accent: flavour.accent };
  const left = -CIRCUMFERENCE / 2;
  const height = CAN.labelTop - CAN.labelBottom;
  const paths = labelLayout(flavour, spec.options?.text ?? "").map((shape) => {
    const d = shape.rings
      .map((ring) => {
        let out = "";
        for (let i = 0; i < ring.length; i += 2) {
          out += `${i ? "L" : "M"}${(ring[i]! - left).toFixed(2)} ${(CAN.labelTop - ring[i + 1]!).toFixed(2)}`;
        }
        return `${out}Z`;
      })
      .join("");
    return `<path fill="${fill[shape.colour]}" d="${d}"/>`;
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CIRCUMFERENCE.toFixed(2)} ${height.toFixed(2)}" width="1056" height="493">` +
    `<rect width="100%" height="100%" fill="${black}"/>${paths.join("")}</svg>`
  );
}

/** Preview, print file and measurements for the can keyring. `master` loads the approved prototype 3MF. */
export function keyringProviders(master: () => Promise<Uint8Array>): Providers["assembled"] {
  return {
    preview: {
      name: "label-proof",
      generate: async ({ spec }) => ({ content: labelProofSvg(spec), extension: "svg", costUsd: 0 }),
    },
    model: {
      name: "can-assembler",
      generate: async ({ spec }) => {
        const charm = CHARM_BY_ID.get(spec.options?.charm ?? "");
        return {
          content: await assembleCan(await master(), spec),
          format: "3mf",
          costUsd: 0,
          packList: [
            "Printed can (this file)",
            ...(charm ? [`${charm.name} charm (packages/pipeline/assets/charms/${charm.id}.3mf)`] : []),
            "Ball chain, 2.4 mm balls, about 150 mm, with connector",
          ],
        };
      },
    },
    geometry: {
      name: "can-measurer",
      measure: async ({ mesh }) => {
        if (typeof mesh === "string") throw new Error("The can measurer reads 3MF files.");
        return measureCan(mesh);
      },
    },
  };
}
