import test from "node:test";
import assert from "node:assert/strict";
import { StremioSubtitleAddonClient, createOpenSubtitlesV3Client } from "../providers/stremio-addon.js";
function mockFetch(response, capture = {}) {
  return async (url, options) => {
    capture.url = String(url); capture.options = options;
    return { ok: response.ok ?? true, status: response.status ?? 200, text: async () => response.body };
  };
}
test("builds OpenSubtitles v3 request for a movie", async () => {
  const capture = {};
  const client = createOpenSubtitlesV3Client({ fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: [] }) }, capture) });
  assert.deepEqual(await client.findSubtitles({ type: "movie", id: "tt0133093" }), []);
  assert.equal(capture.url, "https://opensubtitles-v3.strem.io/subtitles/movie/tt0133093.json");
});
test("preserves season and episode in the OpenSubtitles v3 request", async () => {
  const capture = {};
  const client = createOpenSubtitlesV3Client({ fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: [] }) }, capture) });
  await client.findSubtitles({ type: "series", id: "tt0903747:2:3" });
  assert.equal(capture.url, "https://opensubtitles-v3.strem.io/subtitles/series/tt0903747:2:3.json");
});
test("filters malformed entries and unsafe URLs", async () => {
  const entries = [{ id: "en-1", url: "https://dl.opensubtitles.com/en.srt", lang: "eng" }, { id: "bad", url: "javascript:alert(1)", lang: "eng" }, null];
  const client = createOpenSubtitlesV3Client({ fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: entries }) }) });
  assert.deepEqual(await client.findSubtitles({ type: "movie", id: "tt0133093" }), [entries[0]]);
});
test("downloads only from allowed HTTPS domains", async () => {
  const client = createOpenSubtitlesV3Client({ fetchImpl: mockFetch({ body: "1\\n00:00:01,000 --> 00:00:02,000\\nHello\\n" }) });
  assert.match(await client.downloadSubtitle("https://dl.opensubtitles.com/file.srt"), /Hello/);
  await assert.rejects(client.downloadSubtitle("http://dl.opensubtitles.com/file.srt"), /not allowed/);
  await assert.rejects(client.downloadSubtitle("https://127.0.0.1/private.srt"), /not allowed/);
});
test("filters English and Malay language aliases", async () => {
  const entries = [{ id: "en", url: "https://dl.opensubtitles.com/en.srt", lang: "eng" }, { id: "ms", url: "https://dl.opensubtitles.com/ms.srt", lang: "may" }, { id: "id", url: "https://dl.opensubtitles.com/id.srt", lang: "ind" }];
  const client = createOpenSubtitlesV3Client({ fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: entries }) }) });
  assert.deepEqual(await client.findSubtitles({ type: "movie", id: "tt0133093", languages: ["English"] }), [entries[0]]);
  assert.deepEqual(await client.findSubtitles({ type: "movie", id: "tt0133093", languages: ["ms"] }), [entries[1]]);
});
test("rejects invalid IDs, oversized responses and insecure base URLs", async () => {
  const client = createOpenSubtitlesV3Client({ maxResponseBytes: 10, fetchImpl: mockFetch({ body: JSON.stringify({ subtitles: [] }) }) });
  await assert.rejects(client.findSubtitles({ type: "movie", id: "invalid" }), /Invalid IMDb/);
  await assert.rejects(client.findSubtitles({ type: "movie", id: "tt0133093" }), /size limit/);
  assert.throws(() => new StremioSubtitleAddonClient({ baseUrl: "http://example.com" }), /must use HTTPS/);
});

test("follows one HTTPS redirect only to an explicitly allowed subtitle host", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), redirect: options.redirect });
    if (calls.length === 1) {
      return { ok: false, status: 302, headers: { get: (name) => name === "location" ? "https://files.thesubtitledb.org/get/token" : null } };
    }
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => "subtitle body" };
  };
  const client = createOpenSubtitlesV3Client({
    fetchImpl,
    allowedDownloadHosts: ["opensubtitles.com", "api.thesubtitledb.org", "files.thesubtitledb.org"]
  });
  assert.equal(await client.downloadSubtitle("https://api.thesubtitledb.org/get/123"), "subtitle body");
  assert.deepEqual(calls, [
    { url: "https://api.thesubtitledb.org/get/123", redirect: "manual" },
    { url: "https://files.thesubtitledb.org/get/token", redirect: "error" }
  ]);
});
test("rejects redirects to hosts outside the download allowlist", async () => {
  let calls = 0;
  const fetchImpl = async (_url, options) => {
    calls++;
    return { ok: false, status: 302, headers: { get: (name) => name === "location" ? "https://evil.example/file.srt" : null } };
  };
  const client = createOpenSubtitlesV3Client({ fetchImpl, allowedDownloadHosts: ["api.thesubtitledb.org"] });
  await assert.rejects(client.downloadSubtitle("https://api.thesubtitledb.org/get/123"), /redirect host is not allowed/);
  assert.equal(calls, 1);
});
