# Malay AutoSync

A self-hosted Stremio subtitle add-on prototype that aims to synchronize Malay subtitle files against a trusted English subtitle timeline.

## Status

**Early prototype — not production-ready.** The repository contains an initial Stremio add-on endpoint, SRT utilities, cue matching, and robust offset/drift estimation. Provider discovery, OpenSubtitles v3 integration, generated subtitle hosting, cache, and deployment are not implemented yet.

## Design goals

- No TorBox API key requirement.
- No per-user OpenSubtitles API key requirement in the intended public-reference workflow (subject to endpoint terms and rate limits).
- Work with Stremio-compatible subtitle add-on requests.
- Never force a timing correction when matching confidence is low.
- Cache work by video and subtitle fingerprints to avoid repeating alignment for many clients.

## Planned flow

1. Stremio requests subtitles for a movie or episode.
2. The add-on obtains a Malay subtitle candidate and an English timing reference.
3. The English reference is translated to Malay while preserving its timestamps.
4. The alignment engine matches the two Malay cue sequences and estimates offset and drift.
5. The service validates the correction and returns a generated Malay SRT URL.
6. If a reliable reference or match is unavailable, the original Malay subtitle is returned unchanged.

## Important limitation

A normal Stremio subtitle add-on request does not contain the actual selected video stream URL or the video's embedded subtitle track. This project starts with external subtitle files and metadata available to the add-on; it cannot directly read an embedded English subtitle from Torrentio, Comet, MediaFusion, or AIOStreams.

Cue matching expects both inputs to be in the same language. The intended workflow translates the English reference into Malay without changing its timestamps before comparing it with the Malay provider subtitle. Translation quality and different subtitle edits can still reduce matching confidence.

## Development

Requirements: Node.js 20+.

```sh
npm install
npm test
npm run dev
```

Open `http://localhost:7000/manifest.json` and `http://localhost:7000/subtitles/movie/tt0133093.json`.

The subtitle endpoint currently returns an empty list until providers and the delivery pipeline are implemented.

## Roadmap

- [x] Initial repository and Stremio add-on skeleton
- [x] SRT parsing and timestamp utilities
- [x] Sequence-based cue matching
- [x] Conservative offset/drift estimation with confidence checks
- [ ] Validate tests in a Node.js runtime
- [ ] OpenSubtitles v3 reference adapter (subject to endpoint terms and rate limits)
- [ ] Malay subtitle provider adapter
- [ ] Translator adapter that preserves reference timestamps
- [ ] Generated subtitle hosting and cache
- [ ] Docker deployment
- [ ] AIOStreams integration guide
- [ ] Multi-client load and abuse testing
