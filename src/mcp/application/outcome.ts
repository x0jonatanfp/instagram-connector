import type { ToolOutcome } from "../domain/instagram-connector-port.js";

export type { ToolOutcome };

export function fail(error: string): ToolOutcome {
  return { success: false, text: error };
}

export function ok(text: string): ToolOutcome {
  return { success: true, text };
}
