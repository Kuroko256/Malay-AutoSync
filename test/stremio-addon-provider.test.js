import test from "node:test";
import assert from "node:assert/strict";
import { StremioSubtitleAddonClient, createOpenSubtitlesV3Client } from "../providers/stremio-addon.js";

function mockFetch(response, capture = {}) {
  return async (url, options) => {
    capture.url = String(url);
    capture.options = options;
    return {
      ok: response.ok ?? true,
      status: response.status ?? 200,
      text: async () => response.body
    };
  };
}

test("builds the standard Stremio subtitle request for a movie", async () => {
  const capture = {};
  const client = createOpenSubtitlesV3Client({
    fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: [] }) }, capture)
  });
  assert.deepEqual(await client.findSubtitles({ type: "movie", id: "tt0133093" }), []);
  assert.equal(capture.url, "https://opensubtitles-v3.strem.io/subtitles/movie/tt0133093.json");
});

test("preserves season and episode in a series request", async () => {
  const capture = {};
  const client = createOpenSubtitlesV3Client({
    fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: [] }) }, capture)
  });
  await client.findSubtitles({ type: "series", id: "tt0903747:2:3" });
  assert.equal(capture.url, "https://opensubtitles-v3.strem.io/subtitles/series/tt0903747:2:3.json");
});

test("returns only well-formed subtitle entries", async () => {
  const entries = [
    { id: "en-1", url: "https://dl.opensubtitles.com/en.srt", lang: "eng" },
    { id: "bad", url: "javascript:alert(1)", lang: "eng" },
    null
  ];
  const client = createOpenSubtitlesV3Client({
    fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: entries }) })
  });
  assert.deepEqual(await client.findSubtitles({ type: "movie", id: "tt0133093" }), [entries[0]]);
});

test("downloads subtitle files only from allowed HTTPS domains", async () => {
  const client = createOpenSubtitlesV3Client({
    fetchImpl: mockFetch({ body: "1\n00:00:01,000 --> 00:00:02,000\nHello\n" })
  });
  const srt = await client.downloadSubtitle("https://dl.opensubtitles.com/file.srt");
  assert.match(srt, /Hello/);
  await assert.rejects(
    client.downloadSubtitle("http://dl.opensubtitles.com/file.srt"),
    /not allowed/
  );
  await assert.rejects(
    client.downloadSubtitle("https://127.0.0.1/private.srt"),
    /not allowed/
  );
});

test("rejects invalid IDs and oversized provider responses", async () => {
  const client = createOpenSubtitlesV3Client({
    maxResponseBytes: 10,
    fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: [] }) })
  });
  await assert.rejects(client.findSubtitles({ type: "movie", id: "not-an-imdb-id" }), /Invalid IMDb/);
  await assert.rejects(client.findSubtitles({ type: "movie", id: "tt0133093" }), /size limit/);
});

test("rejects non-HTTPS provider base URLs", () => {
  assert.throws(
    () => new StremioSubtitleAddonClient({ baseUrl: "http://example.com" }),
    /must use HTTPS/
  );
});

test("filters English and Malay subtitle language aliases", async () => {
  const entries = [
    { id: "en-1", url: "https://dl.opensubtitles.com/en.srt", lang: "eng" },
    { id: "ms-1", url: "https://dl.opensubtitles.com/ms.srt", lang: "may" },
    { id: "id-1", url: "https://dl.opensubtitles.com/id.srt", lang: "ind" }
  ];
  const client = createOpenSubtitlesV3Client({
    fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: entries }) })
  });
  assert.deepEqual(
    await client.findSubtitles({ type: "movie", id: "tt0133093", languages: ["English"] }),
    [entries[0]]
  );
  assert.deepEqual(
    await client.findSubtitles({ type: "movie", id: "tt0133093", languages: ["ms"] }),
    [entries[1]]
  );
});
