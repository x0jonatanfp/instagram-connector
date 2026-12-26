import type {
  InstagramConnectorPort,
  MediaFileChecker,
} from "../domain/instagram-connector-port.js";
import { str } from "./fields.js";
import { fail } from "./outcome.js";
import type { ToolOutcome } from "./outcome.js";
import type { PreviewRegistry } from "./preview-registry.js";

export interface UseCaseDeps {
  connector: InstagramConnectorPort;
  previews: PreviewRegistry;
  mediaFiles: MediaFileChecker;
  defaultProject: string | undefined;
}

export type ProjectResolution =
  | { ok: true; project: string }
  | { ok: false; outcome: ToolOutcome };

export function resolveProject(
  params: Record<string, unknown>,
  defaultProject: string | undefined,
): ProjectResolution {
  const project = str(params, "project") || defaultProject?.trim() || "";
  if (!project) {
    return {
      ok: false,
      outcome: fail(
        "Falta project: pasa una ruta cuyo .env tenga INSTAGRAM_ACCOUNT o define INSTAGRAM_DEFAULT_PROJECT. No se ha llamado al conector.",
      ),
    };
  }
  return { ok: true, project };
}
