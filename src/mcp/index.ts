import { createPreviewRegistry } from "./application/preview-registry.js";
import { loadInstagramMcpConfig } from "./infrastructure/config.js";
import { createHttpInstagramConnector } from "./infrastructure/http-instagram-connector.js";
import { startInstagramMcpServer } from "./infrastructure/mcp-server.js";
import { createMediaFileChecker } from "./infrastructure/media-files.js";

async function main(): Promise<void> {
  const config = loadInstagramMcpConfig();
  await startInstagramMcpServer({
    connector: createHttpInstagramConnector(config),
    previews: createPreviewRegistry(),
    mediaFiles: createMediaFileChecker(),
    defaultProject: config.defaultProject,
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
