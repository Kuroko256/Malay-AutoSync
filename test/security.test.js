import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimitMiddleware } from "../src/server.js";
import { StremioSubtitleAddonClient } from "../providers/stremio-addon.js";

test("rate limiter blocks requests after the configured allowance", () => {
  const middleware = createRateLimitMiddleware({ windowMs: 60_000, maxRequests: 2 });
  const makeResponse = () => ({
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  });
  let nextCalls = 0;
  const req = { ip: "192.0.2.1", socket: { remoteAddress: "192.0.2.1" } };
  const a = makeResponse(), b = makeResponse(), c = makeResponse();
  middleware(req, a, () => nextCalls++);
  middleware(req, b, () => nextCalls++);
  middleware(req, c, () => nextCalls++);
  assert.equal(nextCalls, 2);
  assert.equal(c.statusCode, 429);
  assert.equal(c.body.error, "Too many requests");
});

test("provider rejects a response from an oversized declared content length", async () => {
  const client = new StremioSubtitleAddonClient({
    baseUrl: "https://provider.example/",
    maxResponseBytes: 8,
    fetchImpl: async () => ({
      ok: true,
      headers: { get: () => "100" },
      text: async () => "not-read"
    })
  });
  await assert.rejects(client.downloadSubtitle("https://opensubtitles.com/file.srt"), /size limit/);
});

test("provider stops reading a streaming response when it exceeds the limit", async () => {
  let cancelled = false;
  const bytes = new TextEncoder().encode("123456789");
  const client = new StremioSubtitleAddonClient({
    baseUrl: "https://provider.example/",
    maxResponseBytes: 8,
    fetchImpl: async () => ({
      ok: true,
      headers: { get: () => null },
      body: {
        getReader: () => ({
          async read() { return { done: false, value: bytes }; },
          async cancel() { cancelled = true; },
          releaseLock() {}
        })
      }
    })
  });
  await assert.rejects(client.downloadSubtitle("https://opensubtitles.com/file.srt"), /size limit/);
  assert.equal(cancelled, true);
});
