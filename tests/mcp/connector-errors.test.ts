import { describe, expect, it } from "vitest";
import { runInstagramAction } from "../../src/mcp/application/execute-instagram-action.js";
import {
  ConfigurationError,
  ConnectorError,
  type ConnectorErrorCode,
  describeConnectorError,
} from "../../src/mcp/domain/connector-error.js";
import { createFakeConnector, makeDeps } from "./helpers.js";

function depsFailing(error: unknown) {
  const connector = createFakeConnector();
  connector.getQuota.mockRejectedValueOnce(error);
  return makeDeps(connector);
}

describe("connector errors by code", () => {
  const cases: Array<{
    code: ConnectorErrorCode;
    expectRetry: boolean;
    fragment: string;
  }> = [
    { code: "AUTHENTICATION", expectRetry: false, fragment: "INSTAGRAM_ACCOUNT" },
    { code: "PERMISSION", expectRetry: false, fragment: "permiso" },
    { code: "RATE_LIMIT", expectRetry: true, fragment: "Límite de peticiones" },
    { code: "INVALID_REQUEST", expectRetry: false, fragment: "rechazó" },
    { code: "REMOTE_FAILURE", expectRetry: true, fragment: "transitorio" },
    { code: "NOT_FOUND", expectRetry: false, fragment: "No existe" },
    { code: "QUOTA_EXHAUSTED", expectRetry: false, fragment: "Cuota" },
    {
      code: "STAGING_FAILURE",
      expectRetry: false,
      fragment: "preparar el media",
    },
    { code: "UNKNOWN", expectRetry: false, fragment: "no clasificado" },
    { code: "UNREACHABLE", expectRetry: true, fragment: "conectar" },
  ];

  for (const { code, expectRetry, fragment } of cases) {
    it(`${code}: Spanish text and retryability`, async () => {
      const result = await runInstagramAction(
        depsFailing(
          new ConnectorError("detail", { code, retryable: expectRetry }),
        ),
        "quota",
        {},
      );
      expect(result.success).toBe(false);
      expect(result.text).toContain(`[${code}]`);
      expect(result.text).toContain(fragment);
      expect(result.text).toContain(
        expectRetry ? "Se puede reintentar" : "No reintentar",
      );
      expect(result.text).toContain("Detalle del conector: detail");
    });
  }

  it("includes the subcode when present", () => {
    const text = describeConnectorError(
      new ConnectorError("session invalidated", {
        code: "AUTHENTICATION",
        retryable: false,
        subcode: 460,
      }),
    );
    expect(text).toContain("subcódigo 460");
  });

  it("a configuration failure is not reported as a connector error", async () => {
    const result = await runInstagramAction(
      depsFailing(
        new ConfigurationError("Falta INSTAGRAM_CONNECTOR_TOKEN: define la variable."),
      ),
      "quota",
      {},
    );
    expect(result.success).toBe(false);
    expect(result.text).toContain("Falta INSTAGRAM_CONNECTOR_TOKEN");
    expect(result.text).not.toContain("Error [");
  });

  it("an unexpected error does not leak internals", async () => {
    const result = await runInstagramAction(
      depsFailing(new Error("boom")),
      "quota",
      {},
    );
    expect(result.text).toContain("Error inesperado: boom");
  });

  it("responses never name the token header", async () => {
    const result = await runInstagramAction(
      depsFailing(
        new ConnectorError("fallo del conector", {
          code: "REMOTE_FAILURE",
          retryable: true,
        }),
      ),
      "quota",
      {},
    );
    expect(result.text).not.toContain("x-instagram-connector-token");
    const check = await runInstagramAction(makeDeps(), "check", {});
    expect(check.text.toLowerCase()).not.toContain("token");
  });
});
