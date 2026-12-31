import { readFile } from "node:fs/promises";
import { claudeInterpreter } from "./claude";
import { keyringProviders } from "./keyring/index";
import { mockInterpreter } from "./mock/interpreter";
import { mockModel } from "./mock/model";
import { mockPreview } from "./mock/preview";
import { httpMeasurer, stlMeasurer } from "./stlMeasurer";
import type { Providers } from "./types";

export const mockProviders: Providers = {
  interpreter: mockInterpreter,
  preview: mockPreview,
  model: mockModel,
  geometry: stlMeasurer,
  assembled: keyringProviders(async () => {
    throw new Error("No keyring master file is configured.");
  }),
};

async function readMaster(file: string): Promise<Uint8Array> {
  return readFile(file).catch(() => {
    throw new Error(`Keyring master file not found at ${file}. Copy the approved MOTH 3MF there.`);
  });
}

/** Mocks by default; real providers switch on one at a time through environment variables. */
export function buildProviders(env: Record<string, string | undefined>): Providers {
  const providers = { ...mockProviders };
  if (env.FISHBELLY_INTERPRETER === "claude") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("FISHBELLY_INTERPRETER=claude needs ANTHROPIC_API_KEY.");
    providers.interpreter = claudeInterpreter(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || undefined);
  }
  const master = env.KEYRING_MASTER_3MF;
  if (master) providers.assembled = keyringProviders(() => readMaster(master));
  if (env.GEOMETRY_SERVICE_URL) providers.geometry = httpMeasurer(env.GEOMETRY_SERVICE_URL);
  return providers;
}
