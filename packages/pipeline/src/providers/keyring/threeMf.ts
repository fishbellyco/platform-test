import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export interface Part {
  name: string;
  /** Flat x,y,z in millimetres. */
  vertices: ArrayLike<number>;
  /** Flat vertex indices, three per triangle, counter-clockwise from outside. */
  triangles: ArrayLike<number>;
}
export interface ColouredPart extends Part {
  colourName: string;
  colour: string;
}

const xml = (s: string) =>
  s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
const unxml = (s: string) =>
  s.replace(/&(lt|gt|quot|amp);/g, (_, n: string) => ({ lt: "<", gt: ">", quot: '"', amp: "&" })[n]!);

/** One object made of coloured parts, one filament each. Same Bambu Studio layout and settings as the prototype. */
export function write3mf(title: string, description: string, parts: ColouredPart[]): Uint8Array {
  const assembly = parts.length + 1;
  const objects = parts.map((part, i) => {
    const out = [`<object id="${i + 1}" name="${xml(part.name)}" type="model" pid="100" pindex="${i}"><mesh><vertices>`];
    for (let k = 0; k < part.vertices.length; k += 3) {
      const at = (o: number) => +part.vertices[k + o]!.toFixed(6);
      out.push(`<vertex x="${at(0)}" y="${at(1)}" z="${at(2)}"/>`);
    }
    out.push("</vertices><triangles>");
    for (let k = 0; k < part.triangles.length; k += 3) {
      out.push(`<triangle v1="${part.triangles[k]}" v2="${part.triangles[k + 1]}" v3="${part.triangles[k + 2]}"/>`);
    }
    out.push("</triangles></mesh></object>");
    return out.join("\n");
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
<metadata name="Title">${xml(title)}</metadata>
<metadata name="Description">${xml(description)}</metadata>
<metadata name="BambuStudio:3mfVersion">1</metadata>
<resources><basematerials id="100">
${parts.map((p) => `<base name="${xml(p.colourName)}" displaycolor="${p.colour.toUpperCase()}FF"/>`).join("\n")}
</basematerials>
${objects.join("\n")}
<object id="${assembly}" name="${xml(title)}" type="model"><components>
${parts.map((_, i) => `<component objectid="${i + 1}"/>`).join("\n")}
</components></object>
</resources><build><item objectid="${assembly}" transform="1 0 0 0 1 0 0 0 1 90 90 0"/></build></model>`;
  const meta = (key: string, value: string | number) => `<metadata key="${key}" value="${xml(String(value))}"/>`;
  const settings = `<?xml version="1.0" encoding="UTF-8"?><config>
<object id="${assembly}">${meta("name", title)}${meta("extruder", 1)}${meta("wall_loops", 4)}
${parts
  .map((p, i) => `<part id="${i + 1}" subtype="normal_part">${meta("name", p.name)}${meta("extruder", i + 1)}</part>`)
  .join("\n")}
</object>
<plate>${meta("plater_id", 1)}${meta("plater_name", "")}${meta("locked", "false")}
<model_instance>${meta("object_id", assembly)}${meta("instance_id", 0)}${meta("identify_id", 106)}</model_instance>
</plate></config>`;
  const project = {
    filament_colour: parts.map((p) => p.colour.toUpperCase()),
    filament_type: parts.map(() => "PLA"),
    filament_settings_id: parts.map(() => "Generic PLA"),
    layer_height: "0.10",
    initial_layer_print_height: "0.12",
    wall_loops: "4",
    sparse_infill_density: "35%",
    sparse_infill_pattern: "gyroid",
    enable_support: "0",
    wall_generator: "arachne",
  };
  return zipSync(
    {
      "[Content_Types].xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/xml"/></Types>`,
      ),
      "_rels/.rels": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`,
      ),
      "3D/3dmodel.model": strToU8(model),
      "Metadata/model_settings.config": strToU8(settings),
      "Metadata/project_settings.config": strToU8(JSON.stringify(project)),
    },
    { mtime: new Date("2026-01-01T00:00:00Z") },
  );
}

/** Reads the mesh parts back. Handles the files this app writes and the MOTH prototype, not every 3MF. */
export function read3mf(file: Uint8Array): Part[] {
  const entry = unzipSync(file, { filter: (f) => f.name === "3D/3dmodel.model" })["3D/3dmodel.model"];
  if (!entry) throw new Error("This 3MF has no model in it.");
  const parts: Part[] = [];
  for (const [, attrs, body] of strFromU8(entry).matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
    const vertices: number[] = [];
    const triangles: number[] = [];
    for (const m of body!.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)) {
      vertices.push(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    for (const m of body!.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) {
      triangles.push(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    if (triangles.length) parts.push({ name: unxml(/\bname="([^"]*)"/.exec(attrs!)?.[1] ?? ""), vertices, triangles });
  }
  return parts;
}
