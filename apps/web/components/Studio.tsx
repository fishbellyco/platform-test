import { getTemplate } from "@fishbelly/core";
import { KeyringStudio } from "./keyring/KeyringStudio";
import { PromptStudio } from "./PromptStudio";
import type { StudioProps } from "./studioProps";

/** The customer experience, the same in /studio and /embed. The template decides which kind. */
export function Studio(props: StudioProps) {
  return getTemplate(props.templateId)?.making === "assembled" ? <KeyringStudio {...props} /> : <PromptStudio {...props} />;
}
