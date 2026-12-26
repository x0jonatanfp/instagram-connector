export interface InstagramMcpConfig {
  connectorUrl: string;
  token: string | undefined;
  defaultProject: string | undefined;
}

const DEFAULT_GATEWAY_URL = "http://127.0.0.1:4005";

export function loadInstagramMcpConfig(
  env: Record<string, string | undefined> = process.env,
): InstagramMcpConfig {
  const rawUrl = env.INSTAGRAM_CONNECTOR_URL?.trim() || DEFAULT_GATEWAY_URL;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`instagram-mcp: INSTAGRAM_CONNECTOR_URL no es una URL válida (${rawUrl}).`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("instagram-mcp: INSTAGRAM_CONNECTOR_URL debe ser http o https.");
  }
  return {
    connectorUrl: rawUrl.replace(/\/+$/, ""),
    token: env.INSTAGRAM_CONNECTOR_TOKEN?.trim() || undefined,
    defaultProject: env.INSTAGRAM_DEFAULT_PROJECT?.trim() || undefined,
  };
}
