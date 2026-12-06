import express from "express";

const app = express();
const port = Number(process.env.PORT || 7000);
const manifest = {
  id: "org.kuroko256.malay-autosync",
  version: "0.1.0",
  name: "Malay AutoSync",
  description: "Malay subtitle synchronization prototype",
  resources: ["subtitles"],
  types: ["movie", "series"],
  idPrefixes: ["tt"],
  catalogs: []
};

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "malay-autosync", version: manifest.version });
});

app.get("/manifest.json", (_req, res) => res.json(manifest));

app.get("/subtitles/:type/:id.json", (req, res) => {
  const { type, id } = req.params;
  if (!manifest.types.includes(type) || !/^tt\\d+/.test(id)) {
    return res.status(400).json({ subtitles: [] });
  }

  // Provider lookup and autosync pipeline will be added in later milestones.
  // An empty result is safer than offering an unverified subtitle.
  return res.json({ subtitles: [] });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Malay AutoSync listening on port ${port}`);
});
