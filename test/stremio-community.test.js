import test from "node:test";
import assert from "node:assert/strict";
import { StremioCommunitySubtitlesClient } from "../providers/stremio-community.js";

test("searches SCS with shared token and passes stream metadata", async () => {
  let requestedUrl;
  const client = new StremioCommunitySubtitlesClient({
    token: "shared-token",
    fetchImpl: async (url) => {
      requestedUrl = String(url);
      return new Response(JSON.stringify({
        subtitles: [{
          id: "community-1",
          lang: "msa",
          release: "Malay community subtitle",
          url: "https://stremio-community-subtitles.top/shared-token/download/file-1.vtt"
        }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });

  const results = await client.findSubtitles({
    type: "movie",
    id: "tt7035004",
    streamFilename: "The Swordsman 2020 BluRay.mkv",
    videoHash: "27a5fcb3063ec65f",
    videoSize: "22377219534"
  });

  assert.match(requestedUrl, /shared-token\/subtitles\/movie\/tt7035004\//);
  assert.match(requestedUrl, /videoHash=27a5fcb3063ec65f/);
  assert.match(requestedUrl, /videoSize=22377219534/);
  assert.match(requestedUrl, /filename=The%20Swordsman%202020%20BluRay\.mkv/);
  assert.equal(results.length, 1);
  assert.equal(results[0].lang, "may");
  assert.equal(results[0].source, "stremio-community-subtitles");
});

test("rejects unsafe SCS subtitle download URLs", async () => {
  const client = new StremioCommunitySubtitlesClient({
    token: "shared-token",
    fetchImpl: async () => new Response(JSON.stringify({
      subtitles: [{ id: "bad", lang: "msa", url: "https://evil.example/subtitle.vtt" }]
    }), { status: 200 })
  });
  const results = await client.findSubtitles({ type: "movie", id: "tt7035004" });
  assert.deepEqual(results, []);
});
