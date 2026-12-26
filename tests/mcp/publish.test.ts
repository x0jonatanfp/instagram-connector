import { afterAll, describe, expect, it } from "vitest";
import { runInstagramAction } from "../../src/mcp/application/execute-instagram-action.js";
import { previewHash } from "../../src/mcp/domain/preview.js";
import {
  cleanupTempMedia,
  createFakeConnector,
  makeDeps,
  tempMedia,
} from "./helpers.js";

afterAll(cleanupTempMedia);

const caption = "Hola desde instagram-mcp\n\n#example_studio";

async function preview(connector = createFakeConnector()) {
  const deps = makeDeps(connector);
  const path = tempMedia();
  const result = await runInstagramAction(deps, "publish_preview", {
    media: [path],
    caption,
    type: "photo",
  });
  const match = /preview_id=(pv-[0-9a-f]+)/.exec(result.text);
  expect(match).not.toBeNull();
  return {
    deps,
    connector,
    path,
    previewId: match?.[1] as string,
    result,
  };
}

describe("instagram publish_preview", () => {
  it("calls the connector with dryRun and publishes nothing", async () => {
    const { connector, path, result } = await preview();
    expect(result.success).toBe(true);
    expect(result.text).toContain("No se ha publicado nada");
    expect(result.text).toContain("caption 41 caracteres");
    const [input] = connector.publish.mock.calls[0] as [
      { dryRun: boolean; media: string[]; type: string; caption: string },
    ];
    expect(input.dryRun).toBe(true);
    expect(input.media).toEqual([path]);
    expect(input.caption).toBe(caption);
    expect(input.type).toBe("photo");
  });

  it("hash changes with every option that defines the post", () => {
    const base = {
      project: "/p",
      media: ["/a.png"],
      type: "photo" as const,
      caption: "hola",
    };
    const baseHash = previewHash(base);
    expect(previewHash({ ...base })).toBe(baseHash);
    expect(previewHash({ ...base, caption: "otra" })).not.toBe(baseHash);
    expect(previewHash({ ...base, type: "reel" })).not.toBe(baseHash);
    expect(previewHash({ ...base, media: ["/b.png"] })).not.toBe(baseHash);
    expect(previewHash({ ...base, altText: "alt" })).not.toBe(baseHash);
    expect(previewHash({ ...base, collaborators: ["uno"] })).not.toBe(baseHash);
  });
});

describe("instagram publish (guards)", () => {
  it("without preview_id it does not publish", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "publish", {
      media: [tempMedia()],
      caption,
      confirm: true,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("exige preview_id");
    expect(connector.publish).not.toHaveBeenCalled();
  });

  it("with unknown preview_id it does not publish", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "publish", {
      media: [tempMedia()],
      caption,
      preview_id: "pv-0000000000000000",
      confirm: true,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("preview_id desconocido");
    expect(connector.publish).not.toHaveBeenCalled();
  });

  it("with content differing from the preview it does not publish", async () => {
    const { deps, connector, path, previewId } = await preview();
    const result = await runInstagramAction(deps, "publish", {
      media: [path],
      caption: `${caption} (cambiado)`,
      preview_id: previewId,
      confirm: true,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("no coincide con la vista previa");
    expect(connector.publish).toHaveBeenCalledTimes(1);
  });

  it("with same content but changed type it does not publish", async () => {
    const { deps, connector, path, previewId } = await preview();
    const result = await runInstagramAction(deps, "publish", {
      media: [path],
      caption,
      type: "reel",
      preview_id: previewId,
      confirm: true,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("no coincide");
    expect(connector.publish).toHaveBeenCalledTimes(1);
  });

  it("without confirm it does not publish even with a preview", async () => {
    const { deps, connector, path, previewId } = await preview();
    const result = await runInstagramAction(deps, "publish", {
      media: [path],
      caption,
      preview_id: previewId,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("confirm: true");
    expect(connector.publish).toHaveBeenCalledTimes(1);
  });
});

describe("instagram publish (happy path)", () => {
  it("publishes with dryRun false and the hash-derived idempotencyKey", async () => {
    const { deps, connector, path, previewId } = await preview();
    const result = await runInstagramAction(deps, "publish", {
      media: [path],
      caption,
      preview_id: previewId,
      confirm: true,
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("Publicado: publication-1797");
    expect(result.text).toContain("Id en Instagram: 1797");
    expect(connector.publish).toHaveBeenCalledTimes(2);
    const [input] = connector.publish.mock.calls[1] as unknown as [
      { dryRun: boolean; idempotencyKey: string; media: string[] },
    ];
    expect(input.dryRun).toBe(false);
    expect(input.idempotencyKey).toMatch(/^instagram-mcp-[0-9a-f]{32}$/);
    expect(input.media).toEqual([path]);
  });

  it("a preview from one instance is invalid in another (per-process registry)", async () => {
    const { path, previewId } = await preview();
    const other = createFakeConnector();
    const result = await runInstagramAction(makeDeps(other), "publish", {
      media: [path],
      caption,
      preview_id: previewId,
      confirm: true,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("preview_id desconocido");
    expect(other.publish).not.toHaveBeenCalled();
  });
});
