# Malay AutoSync

A self-hosted Stremio subtitle add-on prototype that aims to synchronize Malay subtitle files against a trusted English subtitle timeline.

## Status

**Early prototype — not production-ready.** This first milestone establishes the Stremio subtitle add-on endpoint and project structure. Provider discovery, OpenSubtitles v3 integration, timeline alignment, confidence checks, caching, and load testing are not implemented yet.

## Design goals

- No TorBox API key requirement.
- No per-user OpenSubtitles API key requirement in the intended public-reference workflow.
- Work with Stremio-compatible subtitle add-on requests.
- Never force a timing correction when matching confidence is low; return the original Malay subtitle unchanged instead.
- Cache by video and subtitle fingerprints to avoid repeating alignment for many clients.

## Planned flow

1. Stremio requests subtitles for a movie or episode.
2. The add-on obtains a Malay subtitle candidate and an English timing reference.
3. The alignment engine compares cue sequences and estimates timing corrections.
4. The service validates the correction and returns a generated Malay SRT URL.
5. If a reliable reference or match is unavailable, the original Malay subtitle is returned unchanged.

## Important limitation

A normal Stremio subtitle add-on request does not contain the actual selected video stream URL or the video's embedded subtitle track. This project therefore starts with external subtitle files and metadata available to the add-on; it cannot directly read an embedded English subtitle from Torrentio, Comet, MediaFusion, or AIOStreams.

## Development

Requirements: Node.js 20+.

```sh
npm install
npm run dev
```

Open `http://localhost:7000/manifest.json` and `http://localhost:7000/subtitles/movie/tt0133093.json`.

The subtitle endpoint currently returns an empty list until providers and the alignment pipeline are implemented.

## Roadmap

- [x] Initial repository and Stremio add-on skeleton
- [ ] SRT parsing and timestamp utilities
- [ ] Alignment test fixtures (English reference + Malay subtitle)
- [ ] Conservative offset/drift correction with confidence scoring
- [ ] OpenSubtitles v3 reference adapter (subject to endpoint terms and rate limits)
- [ ] Malay subtitle provider adapter
- [ ] Generated subtitle hosting and cache
- [ ] Docker deployment
- [ ] AIOStreams integration guide
- [ ] Multi-client load and abuse testing
