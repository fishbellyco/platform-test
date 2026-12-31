// Product templates: the source of truth for what may and may not change.
// This package has no dependencies and no Node imports, so the browser can use it.

import { CHARMS, FLAVOURS } from "./keyring/catalogue";
import { hasGlyph } from "./keyring/label";

export type ManufacturingMethod = "3d_printing" | "metal_casting" | "embroidery";

export type DimensionRule =
  /** Fixed by the manufacturer. Customers can never change it. */
  | { kind: "locked"; value: number }
  /** Customer may choose a value inside the range. */
  | { kind: "range"; min: number; max: number; default: number }
  /** Engineering limits. Checked on the finished mesh, never set by the customer. */
  | { kind: "maximum"; value: number }
  | { kind: "minimum"; value: number };

export type OptionRule =
  | { kind: "choice"; required: boolean; choices: { id: string; name: string }[] }
  | { kind: "text"; maxLength: number; uppercase: boolean; allows: (char: string) => boolean };

export interface ProductTemplate {
  id: string;
  version: number;
  name: string;
  category: string;
  /**
   * "generated": the customer describes it and AI proposes it.
   * "assembled": the customer picks from `options` and code builds it from approved parts.
   */
  making: "generated" | "assembled";
  manufacturingMethod: ManufacturingMethod;
  units: "mm";
  dimensions: Record<string, DimensionRule>;
  /** Attribute name -> may the customer customise it? Anything absent is not allowed. */
  customisation: Record<string, boolean>;
  /** Choices offered on assembled products. */
  options?: Record<string, OptionRule>;
  validation: {
    toleranceMm: number;
    requireWatertight: boolean;
    /** Physical checks no mesh can answer. `false` = nobody has signed it off, so orders wait for review. */
    signOffs?: Record<string, boolean>;
  };
}

// PLACEHOLDER VALUES. Replace with the real product's specification.
const vase001: ProductTemplate = {
  id: "vase_001",
  version: 1,
  name: "Organic Vase",
  category: "homeware",
  making: "generated",
  manufacturingMethod: "3d_printing",
  units: "mm",
  dimensions: {
    base_diameter: { kind: "locked", value: 90 },
    height: { kind: "range", min: 150, max: 250, default: 200 },
    max_diameter: { kind: "maximum", value: 160 },
    wall_thickness: { kind: "minimum", value: 3 },
  },
  customisation: {
    surface_texture: true,
    decorative_pattern: true,
    silhouette: true,
    base_geometry: false,
    internal_structure: false,
  },
  validation: { toleranceMm: 0.5, requireWatertight: true },
};

// The can's size follows the MOTH Margarita prototype. The lever is Fishbelly's own: its sizes are
// where the measurer probes it, and must match LEVER in packages/pipeline/src/providers/keyring/canBody.ts.
const mothKeyring001: ProductTemplate = {
  id: "moth_keyring_001",
  version: 2,
  name: "MOTH Can Keyring",
  category: "accessory",
  making: "assembled",
  manufacturingMethod: "3d_printing",
  units: "mm",
  dimensions: {
    can_diameter: { kind: "locked", value: 28 },
    height: { kind: "locked", value: 56.57 },
    front_to_back: { kind: "locked", value: 28 },
    lever_root_thickness: { kind: "locked", value: 1.733 },
    lever_tip_thickness: { kind: "locked", value: 1.041 },
    lever_mouth_height: { kind: "locked", value: 10.411 },
  },
  customisation: {},
  options: {
    flavour: { kind: "choice", required: true, choices: FLAVOURS.map(({ id, name }) => ({ id, name })) },
    text: { kind: "text", maxLength: 10, uppercase: true, allows: hasGlyph },
    charm: { kind: "choice", required: false, choices: CHARMS },
  },
  validation: {
    toleranceMm: 0.05,
    requireWatertight: true,
    // Set to true once a printed keyring has opened real cans without the lever or loop failing.
    signOffs: { lever_print_trial: false },
  },
};

const TEMPLATES: Record<string, ProductTemplate> = {
  [vase001.id]: vase001,
  [mothKeyring001.id]: mothKeyring001,
};

export function getTemplate(id: string): ProductTemplate | null {
  return TEMPLATES[id] ?? null;
}

export function listTemplates(): ProductTemplate[] {
  return Object.values(TEMPLATES);
}

export function lockedValue(template: ProductTemplate, key: string): number | null {
  const rule = template.dimensions[key];
  return rule && rule.kind === "locked" ? rule.value : null;
}

export function label(key: string): string {
  return key.replace(/_/g, " ");
}
