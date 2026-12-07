import express from "express";
import { pathToFileURL } from "node:url";
import { createOpenSubtitlesV3Client } from "../providers/stremio-addon.js";
import { createAutosyncService } from "./autosync.js";
const manifest = {
  id: "org.kuroko256.malay-autosync", version: "0.1.0", name: "Malay AutoSync",
  description: "Automatically synchronize Malay subtitles using English timing references",
  resources: ["subtitles"], types: ["movie", "series"], idPrefixes: ["tt"], catalogs: []
};
export function createApp({ provider = createOpenSubtitlesV3Client(), publicUrl = process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 7000}`, autosyncOptions = {} } = {}) {
  const app = express();
  const autosync = createAutosyncService({ provider, publicUrl, ...autosyncOptions });
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.get("/health", (_req, res) => res.json({ ok: true, service: "malay-autosync", version: manifest.version }));
  app.get("/manifest.json", (_req, res) => res.json(manifest));
  app.get("/subtitles/:type/:id.json", async (req, res) => {
    const { type, id } = req.params;
    if (!manifest.types.includes(type) || !/^tt\d+(?::\d+:\d+)?$/.test(id)) return res.status(400).json({ subtitles: [] });
    try { return res.json({ subtitles: await autosync.findSubtitles({ type, id }) }); }
    catch (error) { console.error("Subtitle lookup failed:", error.message); return res.json({ subtitles: [] }); }
  });
  app.get("/generated/:token.srt", (req, res) => {
    const entry = autosync.getGenerated(req.params.token);
    if (!entry) return res.sendStatus(404);
    res.type("application/x-subrip; charset=utf-8");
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
