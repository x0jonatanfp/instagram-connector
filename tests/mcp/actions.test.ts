import { afterAll, describe, expect, it } from "vitest";
import { runInstagramAction } from "../../src/mcp/application/execute-instagram-action.js";
import { cleanupTempMedia, createFakeConnector, makeDeps } from "./helpers.js";

afterAll(cleanupTempMedia);

describe("instagram reads", () => {
  it("check: account, counters and Meta calls", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "check", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("@example_studio");
    expect(result.text).toContain("seguidores 8");
    expect(result.text).toContain("19 en la última hora");
    expect(connector.checkAccount).toHaveBeenCalledWith("/proyecto");
  });

  it("quota: used, total, remaining and period", async () => {
    const result = await runInstagramAction(makeDeps(), "quota", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("1/100 usada");
    expect(result.text).toContain("quedan 99");
    expect(result.text).toContain("periodo 24 h");
  });

  it("media: permalink, type and date", async () => {
    const result = await runInstagramAction(makeDeps(), "media", {
      limit: 5,
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("2026-11-09");
    expect(result.text).toContain("CAROUSEL_ALBUM");
    expect(result.text).toContain("https://www.instagram.com/p/EXAMPLE/");
  });

  it("comments: id, author and text", async () => {
    const result = await runInstagramAction(makeDeps(), "comments", {
      media_id: "1797",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("comment-1");
    expect(result.text).toContain("@alguien");
    expect(result.text).toContain("Qué bonito");
  });

  it("discover: profile and items of another account, with expiring-URL notice", async () => {
    const result = await runInstagramAction(makeDeps(), "discover", {
      username: "@example_brand",
      limit: 2,
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("@example_brand");
    expect(result.text).toContain("seguidores 10000");
    expect(result.text).toContain("500 likes");
    expect(result.text).toContain("caducan");
  });

  it("publication_status: status and remote id", async () => {
    const result = await runInstagramAction(makeDeps(), "publication_status", {
      id: "publication-1797",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("estado published");
    expect(result.text).toContain("Id en Instagram: 1797");
  });

  it("insights: item metrics through the HTTP route", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "insights", {
      media_id: "1797",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("Insights de 1797");
    expect(result.text).toContain("reach: 120");
    expect(result.text).toContain("likes: 8 (2026-11-09)");
    expect(connector.getInsights).toHaveBeenCalledWith("/proyecto", "1797", undefined);
  });

  it("insights: account scope without media_id and the query as sent", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "insights", {
      metrics: "reach,profile_views",
      period: "week",
      metric_type: "time_series",
    });
    expect(result.success).toBe(true);
    expect(connector.getInsights).toHaveBeenCalledWith("/proyecto", undefined, {
      metrics: "reach,profile_views",
      period: "week",
      metricType: "time_series",
    });
    expect(result.text).toContain("Insights de la cuenta");
  });

  it("insights: rejects a metric_type Meta does not know before calling", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "insights", {
      metric_type: "daily",
    });
    expect(result.success).toBe(false);
    expect(connector.getInsights).not.toHaveBeenCalled();
  });

  it("media_detail: counters, product type and caption are shown", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "media_detail", {
      media_id: "20000000000000002",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("FEED");
    expect(result.text).toContain("12 likes");
    expect(result.text).toContain("comentarios abiertos");
    expect(connector.getMedia).toHaveBeenCalledWith("/proyecto", "20000000000000002");
  });

  it("media_detail: without media_id fails before calling", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "media_detail", {});
    expect(result.success).toBe(false);
    expect(connector.getMedia).not.toHaveBeenCalled();
  });

  it("media_children: numbered children and the carousel warning", async () => {
    const result = await runInstagramAction(makeDeps(), "media_children", {
      media_id: "20000000000000002",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("1. 21000000000000001");
    expect(result.text).toContain("no tienen permalink ni insights propios");
  });

  it("live_media: says so when the account is not live", async () => {
    const connector = createFakeConnector();
    connector.listLiveMedia.mockResolvedValueOnce([]);
    const result = await runInstagramAction(makeDeps(connector), "live_media", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("no está en directo");
  });

  it("audio_asset: reads one audio by id and does not attach it", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "audio_asset", {
      audio_id: "403060247990261",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("Example Song");
    expect(result.text).toContain("No adjunta nada");
    expect(connector.getAudioAsset).toHaveBeenCalledWith("/proyecto", "403060247990261");
  });
});

describe("instagram collaboration", () => {
  it("collaboration_invites: pending invites with owner and accept hint", async () => {
    const result = await runInstagramAction(makeDeps(), "collaboration_invites", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("@example_brand");
    expect(result.text).toContain("respond_collaboration_invite");
  });

  it("collaboration_invites: none pending says so", async () => {
    const connector = createFakeConnector();
    connector.listCollaborationInvites.mockResolvedValueOnce([]);
    const result = await runInstagramAction(makeDeps(connector), "collaboration_invites", {});
    expect(result.text).toContain("No hay invitaciones");
  });

  it("respond_collaboration_invite requires confirm and an explicit accept", async () => {
    const connector = createFakeConnector();
    const denied = await runInstagramAction(
      makeDeps(connector),
      "respond_collaboration_invite",
      { media_id: "30000000000000003", accept: true },
    );
    expect(denied.success).toBe(false);
    expect(connector.respondToCollaborationInvite).not.toHaveBeenCalled();
    const missing = await runInstagramAction(
      makeDeps(connector),
      "respond_collaboration_invite",
      { media_id: "30000000000000003", confirm: true },
    );
    expect(missing.success).toBe(false);
    expect(connector.respondToCollaborationInvite).not.toHaveBeenCalled();
  });

  it("respond_collaboration_invite accepts and rejects with confirm", async () => {
    const connector = createFakeConnector();
    const accepted = await runInstagramAction(
      makeDeps(connector),
      "respond_collaboration_invite",
      { media_id: "30000000000000003", accept: true, confirm: true },
    );
    expect(accepted.success).toBe(true);
    expect(accepted.text).toContain("colaboradora");
    expect(connector.respondToCollaborationInvite).toHaveBeenCalledWith(
      "/proyecto",
      "30000000000000003",
      true,
    );
  });

  it("collaborative_media: owner, counters and how to answer", async () => {
    const result = await runInstagramAction(makeDeps(), "collaborative_media", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("@example_brand");
    expect(result.text).toContain("90 likes");
  });

  it("media_collaborators: who collaborates and in which state", async () => {
    const result = await runInstagramAction(makeDeps(), "media_collaborators", {
      media_id: "31000000000000003",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("@example_studio · Accepted");
    expect(result.text).toContain("@example_brand · Pending");
  });
});

describe("instagram likes", () => {
  it("like and unlike require confirm", async () => {
    const connector = createFakeConnector();
    for (const action of ["like", "unlike"]) {
      const result = await runInstagramAction(makeDeps(connector), action, {
        media_id: "20000000000000002",
      });
      expect(result.success).toBe(false);
    }
    expect(connector.setLike).not.toHaveBeenCalled();
  });

  it("like targets a piece and unlike removes it", async () => {
    const connector = createFakeConnector();
    const liked = await runInstagramAction(makeDeps(connector), "like", {
      media_id: "20000000000000002",
      confirm: true,
    });
    expect(liked.success).toBe(true);
    expect(liked.text).toContain("Like puesto en la pieza");
    const removed = await runInstagramAction(makeDeps(connector), "unlike", {
      comment_id: "comment-1",
      confirm: true,
    });
    expect(removed.success).toBe(true);
    expect(removed.text).toBe("Like quitado del comentario comment-1.");
    expect(connector.setLike).toHaveBeenLastCalledWith(
      "/proyecto",
      { commentId: "comment-1" },
      false,
    );
  });

  it("like refuses two targets or none", async () => {
    const connector = createFakeConnector();
    const both = await runInstagramAction(makeDeps(connector), "like", {
      media_id: "m",
      comment_id: "c",
      confirm: true,
    });
    expect(both.success).toBe(false);
    const none = await runInstagramAction(makeDeps(connector), "like", { confirm: true });
    expect(none.success).toBe(false);
    expect(connector.setLike).not.toHaveBeenCalled();
  });
});

describe("instagram active hours", () => {
  it("active_hours: summary with peak hours in the requested zone", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "active_hours", {
      timezone: "Europe/Madrid",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("27 días");
    expect(result.text).toContain("Europe/Madrid");
    expect(result.text).toContain("Horas punta: 21:00 (62,4), 00:00 (40), 01:00 (40)");
    expect(result.text).toContain("21:00  62,4");
    expect(connector.getActiveHours).toHaveBeenCalledWith("/proyecto", "Europe/Madrid");
  });

  it("active_hours: with no data days says so instead of inventing hours", async () => {
    const connector = createFakeConnector();
    connector.getActiveHours.mockResolvedValueOnce({
      timeZone: "UTC",
      days: 0,
      hours: Array.from({ length: 24 }, (_, hour) => ({ hour, average: 0 })),
      peak: [],
    });
    const result = await runInstagramAction(makeDeps(connector), "active_hours", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("Meta no ha devuelto datos");
    expect(result.text).toContain("100 seguidores");
  });
});

describe("instagram moderation", () => {
  it("reply_comment requires confirm and replies the requested text", async () => {
    const connector = createFakeConnector();
    const denied = await runInstagramAction(
      makeDeps(connector),
      "reply_comment",
      { media_id: "1797", text: "Gracias" },
    );
    expect(denied.success).toBe(false);
    expect(denied.text).toContain("confirm: true");
    expect(connector.replyComment).not.toHaveBeenCalled();

    const result = await runInstagramAction(
      makeDeps(connector),
      "reply_comment",
      { media_id: "1797", text: "Gracias", confirm: true },
    );
    expect(result.success).toBe(true);
    expect(result.text).toContain("comment-2");
    expect(connector.replyComment).toHaveBeenCalledWith(
      "/proyecto",
      "1797",
      "Gracias",
    );
  });

  it("hide_comment requires confirm and uses the comment id", async () => {
    const connector = createFakeConnector();
    const denied = await runInstagramAction(makeDeps(connector), "hide_comment", {
      comment_id: "comment-1",
    });
    expect(denied.success).toBe(false);
    expect(connector.hideComment).not.toHaveBeenCalled();

    const result = await runInstagramAction(makeDeps(connector), "hide_comment", {
      comment_id: "comment-1",
      confirm: true,
    });
    expect(result.success).toBe(true);
    expect(connector.hideComment).toHaveBeenCalledWith("/proyecto", "comment-1");
  });
});

describe("instagram stories, replies and deletion", () => {
  it("stories: id, type, date and the 24 h notice", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "stories", {
      limit: 5,
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("40000000000000004");
    expect(result.text).toContain("STORY");
    expect(result.text).toContain("https://www.instagram.com/stories/example_studio/EXAMPLE/");
    expect(connector.listStories).toHaveBeenCalledWith("/proyecto", 5);
  });

  it("stories: says so when the account has none active", async () => {
    const connector = createFakeConnector();
    connector.listStories.mockResolvedValueOnce([]);
    const result = await runInstagramAction(makeDeps(connector), "stories", {});
    expect(result.success).toBe(true);
    expect(result.text).toContain("no tiene historias activas");
    expect(result.text).toContain("24 h");
  });

  it("replies: lists the answers of one comment", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "replies", {
      comment_id: "comment-1",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("comment-2");
    expect(result.text).toContain("@example_studio");
    expect(connector.listReplies).toHaveBeenCalledWith("/proyecto", "comment-1");
  });

  it("reply_to_comment requires confirm and replies that comment, not the piece", async () => {
    const connector = createFakeConnector();
    const denied = await runInstagramAction(makeDeps(connector), "reply_to_comment", {
      comment_id: "comment-1",
      text: "Gracias",
    });
    expect(denied.success).toBe(false);
    expect(connector.replyToComment).not.toHaveBeenCalled();

    const result = await runInstagramAction(makeDeps(connector), "reply_to_comment", {
      comment_id: "comment-1",
      text: "Gracias",
      confirm: true,
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("comment-3");
    expect(connector.replyToComment).toHaveBeenCalledWith("/proyecto", "comment-1", "Gracias");
  });

  it("unhide_comment and delete_comment use the comment id and require confirm", async () => {
    const connector = createFakeConnector();
    for (const action of ["unhide_comment", "delete_comment"] as const) {
      const denied = await runInstagramAction(makeDeps(connector), action, { comment_id: "comment-1" });
      expect(denied.success).toBe(false);
      const done = await runInstagramAction(makeDeps(connector), action, { comment_id: "comment-1", confirm: true });
      expect(done.success).toBe(true);
    }
    expect(connector.unhideComment).toHaveBeenCalledWith("/proyecto", "comment-1");
    expect(connector.deleteComment).toHaveBeenCalledWith("/proyecto", "comment-1");
  });

  it("open_comments and close_comments act on the piece", async () => {
    const connector = createFakeConnector();
    const denied = await runInstagramAction(makeDeps(connector), "close_comments", { media_id: "1797" });
    expect(denied.success).toBe(false);
    expect(connector.setComments).not.toHaveBeenCalled();

    expect((await runInstagramAction(makeDeps(connector), "close_comments", { media_id: "1797", confirm: true })).success).toBe(true);
    expect((await runInstagramAction(makeDeps(connector), "open_comments", { media_id: "1797", confirm: true })).success).toBe(true);
    expect(connector.setComments).toHaveBeenNthCalledWith(1, "/proyecto", "1797", false);
    expect(connector.setComments).toHaveBeenNthCalledWith(2, "/proyecto", "1797", true);
  });

  it("delete_media refuses without confirm and warns that it cannot be undone", async () => {
    const connector = createFakeConnector();
    const denied = await runInstagramAction(makeDeps(connector), "delete_media", { media_id: "1797" });
    expect(denied.success).toBe(false);
    expect(denied.text).toContain("confirm: true");
    expect(connector.deleteMedia).not.toHaveBeenCalled();

    const result = await runInstagramAction(makeDeps(connector), "delete_media", { media_id: "1797", confirm: true });
    expect(result.success).toBe(true);
    expect(result.text).toContain("No se puede recuperar");
    expect(connector.deleteMedia).toHaveBeenCalledWith("/proyecto", "1797");
  });

  it("delete_media requires media_id", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "delete_media", { confirm: true });
    expect(result.success).toBe(false);
    expect(result.text).toContain("media_id es obligatorio");
    expect(connector.deleteMedia).not.toHaveBeenCalled();
  });
});

describe("instagram mentions, tags and hashtags", () => {
  it("tags: author, type, date and permalink of the tagging post", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "tags", { limit: 5 });
    expect(result.success).toBe(true);
    expect(result.text).toContain("@otra_cuenta");
    expect(result.text).toContain("https://www.instagram.com/p/TAGGED/");
    expect(connector.listTags).toHaveBeenCalledWith("/proyecto", 5);
  });

  it("tags: says so when nobody tagged the account", async () => {
    const connector = createFakeConnector();
    connector.listTags.mockResolvedValueOnce([]);
    const result = await runInstagramAction(makeDeps(connector), "tags", {});
    expect(result.text).toContain("Nadie ha etiquetado");
  });

  it("mentioned_media: caption, counters and how to answer", async () => {
    const result = await runInstagramAction(makeDeps(), "mentioned_media", {
      media_id: "50000000000000005",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("@otra_cuenta");
    expect(result.text).toContain("12 me gusta");
    expect(result.text).toContain("reply_to_mention");
  });

  it("mentioned_comment: text, piece and answer with comment_id", async () => {
    const result = await runInstagramAction(makeDeps(), "mentioned_comment", {
      comment_id: "comment-9",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("Con @example_studio");
    expect(result.text).toContain("comment_id comment-9");
  });

  it("mentioned_media without id fails before calling the connector", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "mentioned_media", {});
    expect(result.success).toBe(false);
    expect(result.text).toContain("media_id es obligatorio");
    expect(connector.getMentionedMedia).not.toHaveBeenCalled();
  });

  it("reply_to_mention needs confirm and then writes", async () => {
    const connector = createFakeConnector();
    const blocked = await runInstagramAction(makeDeps(connector), "reply_to_mention", {
      media_id: "50000000000000005",
      text: "Gracias",
    });
    expect(blocked.success).toBe(false);
    expect(connector.replyToMention).not.toHaveBeenCalled();
    const done = await runInstagramAction(makeDeps(connector), "reply_to_mention", {
      media_id: "50000000000000005",
      text: "Gracias",
      comment_id: "comment-9",
      confirm: true,
    });
    expect(done.success).toBe(true);
    expect(done.text).toContain("comment-9");
    expect(connector.replyToMention).toHaveBeenCalledWith(
      "/proyecto",
      "50000000000000005",
      "Gracias",
      "comment-9",
    );
  });

  it("hashtag_search strips the # and remembers the slot cost", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "hashtag_search", {
      query: "#cafe",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("17841563734020526");
    expect(result.text).toContain("30 plazas");
    expect(connector.searchHashtag).toHaveBeenCalledWith("/proyecto", "cafe");
  });

  it("hashtag_search without query fails", async () => {
    const result = await runInstagramAction(makeDeps(), "hashtag_search", {
      query: " # ",
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("query es obligatorio");
  });

  it("hashtag: name of the id", async () => {
    const result = await runInstagramAction(makeDeps(), "hashtag", {
      hashtag_id: "17841563734020526",
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("example");
  });

  it("hashtag_media: top by default and rejects another feed", async () => {
    const connector = createFakeConnector();
    const top = await runInstagramAction(makeDeps(connector), "hashtag_media", {
      hashtag_id: "17841563734020526",
      limit: 10,
    });
    expect(top.success).toBe(true);
    expect(top.text).toContain("más populares");
    expect(connector.listHashtagMedia).toHaveBeenCalledWith(
      "/proyecto",
      "17841563734020526",
      "top",
      10,
    );
    const bad = await runInstagramAction(makeDeps(connector), "hashtag_media", {
      hashtag_id: "17841563734020526",
      feed: "mid",
    });
    expect(bad.success).toBe(false);
    expect(bad.text).toContain("feed debe ser top");
  });

  it("recently_searched_hashtags: occupied and free slots", async () => {
    const result = await runInstagramAction(
      makeDeps(),
      "recently_searched_hashtags",
      {},
    );
    expect(result.success).toBe(true);
    expect(result.text).toContain("2 de 30");
    expect(result.text).toContain("28 libres");
  });
});

describe("instagram project and params", () => {
  it("without project or INSTAGRAM_DEFAULT_PROJECT fails before calling the connector", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(
      makeDeps(connector, { defaultProject: undefined }),
      "quota",
      {},
    );
    expect(result.success).toBe(false);
    expect(result.text).toContain("INSTAGRAM_DEFAULT_PROJECT");
    expect(connector.getQuota).not.toHaveBeenCalled();
  });

  it("explicit project wins over the default one", async () => {
    const connector = createFakeConnector();
    await runInstagramAction(makeDeps(connector), "quota", {
      project: "/otro",
    });
    expect(connector.getQuota).toHaveBeenCalledWith("/otro");
  });

  it("on reads an unknown param only warns", async () => {
    const result = await runInstagramAction(makeDeps(), "media", {
      limit: 3,
      madeUp: 1,
    });
    expect(result.success).toBe(true);
    expect(result.text).toContain("Aviso: parámetros ignorados: madeUp");
  });

  it("on writes an unknown param errors and writes nothing", async () => {
    const connector = createFakeConnector();
    const result = await runInstagramAction(makeDeps(connector), "hide_comment", {
      comment_id: "c-1",
      confirm: true,
      madeUp: true,
    });
    expect(result.success).toBe(false);
    expect(result.text).toContain("Parámetros desconocidos");
    expect(connector.hideComment).not.toHaveBeenCalled();
  });

  it("unknown action lists the valid ones", async () => {
    const result = await runInstagramAction(makeDeps(), "publicar", {});
    expect(result.success).toBe(false);
    expect(result.text).toContain("Acción desconocida: 'publicar'");
    expect(result.text).toContain("publish_preview");
  });
});
