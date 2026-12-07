import express from "express";
import { pathToFileURL } from "node:url";
import { createOpenSubtitlesV3Client } from "../providers/stremio-addon.js";
import { createStremioCommunitySubtitlesClient } from "../providers/stremio-community.js";
import { createTheSubtitleDatabaseClient } from "../providers/the-subtitle-database.js";
import { createAutosyncService } from "./autosync.js";

const manifest = {
  id: "org.kuroko256.malay-autosync",
  version: "0.1.0",
  name: "Malay AutoSync",
  description: "Automatically synchronize Malay subtitles using English timing references",
  resources: ["subtitles"],
  types: ["movie", "series"],
  idPrefixes: ["tt"],
  catalogs: []
};

export function createRateLimitMiddleware({ windowMs = 60_000, maxRequests = 120, maxKeys = 10_000 } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= maxKeys) {
        for (const [candidate, value] of buckets) if (value.resetAt <= now) buckets.delete(candidate);
        if (buckets.size >= maxKeys) return res.status(429).json({ error: "Too many requests" });
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, maxRequests - bucket.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > maxRequests) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

function createDefaultProvider() {
  const openSubtitles = createOpenSubtitlesV3Client({
    allowedDownloadHosts: ["opensubtitles.com", "opensubtitles.org", "subs5.strem.io", "stremio-community-subtitles.top", "api.thesubtitledb.org", "files.thesubtitledb.org"]
  });
  const community = createStremioCommunitySubtitlesClient();
  const tsdb = createTheSubtitleDatabaseClient();

  return {
    async findSubtitles(request) {
      const results = await Promise.allSettled([
        openSubtitles.findSubtitles(request),
        community.findSubtitles(request),
        tsdb.findSubtitles(request)
      ]);
      const combined = [];
      for (const result of results) {
        if (result.status === "fulfilled") combined.push(...result.value);
        else console.warn("[PROVIDER] Subtitle source failed:", result.reason?.message || result.reason);
      }
      return combined;
    },
    downloadSubtitle(url) {
      return openSubtitles.downloadSubtitle(url);
    }
  };
}

export function createApp({ provider = createDefaultProvider(), publicUrl = process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 7000}`, autosyncOptions = {}, rateLimitOptions = {} } = {}) {
  const app = express();
  const autosync = createAutosyncService({ provider, publicUrl, ...autosyncOptions });
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on("finish", () => console.log(`[HTTP] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`));
    next();
  });
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.use(createRateLimitMiddleware({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
    maxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 120),
    ...rateLimitOptions
  }));
  app.get("/health", (_req, res) => res.json({ ok: true, service: "malay-autosync", version: manifest.version }));
  app.get("/manifest.json", (_req, res) => res.json(manifest));
  // Stremio appends stream metadata to the subtitle request path.
  app.get(/^\/subtitles\/([^/]+)\/([^/]+)(?:\/.*)?\.json$/, async (req, res) => {
    const type = req.params[0];
    const id = req.params[1];
    const readPathValue = (name) => {
      const match = req.originalUrl.match(new RegExp("(?:^|[/?&])" + name + "=([^&]+)"));
      if (!match) return null;
      const value = (() => { try { return decodeURIComponent(match[1]); } catch { return match[1]; } })();
      return name === "videoHash" ? value.replace(/\.json$/i, "") : value;
    };
    const streamFilename = readPathValue("filename");
    const videoHash = readPathValue("videoHash");
    const videoSize = readPathValue("videoSize");
    if (!manifest.types.includes(type) || !/^tt\d+(?::\d+:\d+)?$/.test(id)) return res.status(400).json({ subtitles: [] });
    try {
      return res.json({ subtitles: await autosync.findSubtitles({ type, id, streamFilename, videoHash, videoSize }) });
    } catch (error) {
      console.error("Subtitle lookup failed:", error.message);
      return res.json({ subtitles: [] });
    }
  });
  app.get("/generated/:token.srt", (req, res) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.token)) return res.sendStatus(404);
    const entry = autosync.getGenerated(req.params.token);
    if (!entry) return res.sendStatus(404);
    res.type("application/x-subrip; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(entry.srt);
  });
  return app;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PORT || 7000);
  createApp().listen(port, "0.0.0.0", () => console.log(`Malay AutoSync listening on port ${port}`));
}
