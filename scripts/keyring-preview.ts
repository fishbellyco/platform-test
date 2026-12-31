// Rebuilds the can the browser shows from the can that gets printed. Run after changing canBody.ts.
import { writeFileSync } from "node:fs";
import { canGlb, geometryKernel } from "../packages/pipeline/src/index";

const out = new URL("../apps/web/public/keyring/can.glb", import.meta.url);
const glb = canGlb(await geometryKernel());
writeFileSync(out, glb);
console.log(`can.glb ${Math.round(glb.length / 1024)} KB`);
