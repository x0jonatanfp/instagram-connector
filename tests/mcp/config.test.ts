import { describe, expect, it } from "vitest";
import { loadInstagramMcpConfig } from "../../src/mcp/infrastructure/config.js";

describe("configuration", () => {
  it("applies the loopback defaults", () => {
    expect(loadInstagramMcpConfig({})).toEqual({
      connectorUrl: "http://127.0.0.1:4005",
      token: undefined,
      defaultProject: undefined,
    });
  });

  it("reads URL, token and project from the environment", () => {
    const config = loadInstagramMcpConfig({
      INSTAGRAM_CONNECTOR_URL: "http://127.0.0.1:4999/",
      INSTAGRAM_CONNECTOR_TOKEN: "  abc  ",
      INSTAGRAM_DEFAULT_PROJECT: "/p",
    });
    expect(config.connectorUrl).toBe("http://127.0.0.1:4999");
    expect(config.token).toBe("abc");
    expect(config.defaultProject).toBe("/p");
  });

  it("rejects an invalid URL at startup", () => {
    expect(() => loadInstagramMcpConfig({ INSTAGRAM_CONNECTOR_URL: "no-es-url" })).toThrow(
      "INSTAGRAM_CONNECTOR_URL no es una URL válida",
    );
  });

  it("rejects non-http/https protocols", () => {
    expect(() =>
      loadInstagramMcpConfig({ INSTAGRAM_CONNECTOR_URL: "ftp://127.0.0.1:4005" }),
    ).toThrow("debe ser http o https");
  });

  it("does not mistake an empty token for a defined one", () => {
    expect(loadInstagramMcpConfig({ INSTAGRAM_CONNECTOR_TOKEN: "   " }).token).toBeUndefined();
  });
});
