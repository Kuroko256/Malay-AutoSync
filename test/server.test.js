import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";

async function withServer(app, run) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test("serves manifest and health endpoint", async () => {
  const provider = { async findSubtitles() { return []; }, async downloadSubtitle() { return ""; } };
  await withServer(createApp({ provider, publicUrl: "https://autosync.example", rateLimitOptions: { maxRequests: 20 } }), async (base) => {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).ok, true);
    const manifest = await fetch(`${base}/manifest.json`);
    const data = await manifest.json();
    assert.equal(data.id, "org.kuroko256.malay-autosync");
    assert.deepEqual(data.resources, ["subtitles"]);
  });
});

test("rejects invalid subtitle IDs and returns empty list for valid missing media", async () => {
  const provider = { async findSubtitles() { return []; }, async downloadSubtitle() { return ""; } };
  await withServer(createApp({ provider, publicUrl: "https://autosync.example", rateLimitOptions: { maxRequests: 20 } }), async (base) => {
    const invalid = await fetch(`${base}/subtitles/movie/not-an-imdb-id.json`);
    assert.equal(invalid.status, 400);
    const valid = await fetch(`${base}/subtitles/movie/tt0133093.json`);
    assert.equal(valid.status, 200);
    assert.deepEqual(await valid.json(), { subtitles: [] });
  });
});
