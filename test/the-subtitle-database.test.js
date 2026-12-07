import test from "node:test";
import assert from "node:assert/strict";
import { createTheSubtitleDatabaseClient } from "../providers/the-subtitle-database.js";

test("searches TSDB by IMDb ID and normalizes Malay and English languages", async () => {
  let requestedUrl;
  const client = createTheSubtitleDatabaseClient({
    fetchImpl: async (url) => {
      requestedUrl = new URL(url);
      return new Response(JSON.stringify({
        subtitles: { items: [
          { id: 10, language: "ms", format: "srt", release_name: "The.Swordsman.BluRay", download_url: "https://api.thesubtitledb.org/get/10" },
          { id: 11, language: "en", format: "vtt", release_name: "The.Swordsman.WEB", download_url: "https://api.thesubtitledb.org/get/11" },
          { id: 12, language: "ms", format: "smi", download_url: "https://api.thesubtitledb.org/get/12" },
          { id: 13, language: "ms", format: "srt", download_url: "http://api.thesubtitledb.org/get/13" },
          { id: 14, language: "ms", format: "srt", download_url: "https://evil.example/get/14" }
        ] }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  const results = await client.findSubtitles({ type: "movie", id: "tt7035004" });
  assert.equal(requestedUrl.pathname, "/v1/by-imdb/tt7035004");
  assert.equal(requestedUrl.searchParams.get("lang"), "ms,en");
  assert.deepEqual(results.map((item) => [item.lang, item.subtitleFileName]), [
    ["may", "The.Swordsman.BluRay"],
    ["eng", "The.Swordsman.WEB"]
  ]);
});

test("preserves series lookup validation and rejects invalid IMDb IDs", async () => {
  const client = createTheSubtitleDatabaseClient({ fetchImpl: async () => new Response('{"subtitles":{"items":[]}}') });
  await assert.rejects(() => client.findSubtitles({ type: "movie", id: "invalid" }), /Invalid IMDb media ID/);
  await assert.rejects(() => client.findSubtitles({ type: "episode", id: "tt7035004" }), /Unsupported media type/);
});
