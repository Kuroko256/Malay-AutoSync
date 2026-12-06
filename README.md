# Malay AutoSync

A self-hosted Stremio subtitle add-on prototype that aims to synchronize Malay subtitle files against a trusted English subtitle timeline.

## Status

**Early prototype — not production-ready.** The repository contains a Stremio add-on endpoint, SRT utilities, sequence matching, offset/drift estimation, and a timestamp-safe translation bridge client. Provider discovery, the real translator-fork adapter, OpenSubtitles v3 integration, generated subtitle hosting, cache, and deployment remain future work.

## Planned flow

1. Stremio requests subtitles for a movie or episode.
2. The add-on obtains a Malay subtitle candidate and an English timing reference.
3. The English reference is translated to Malay while preserving its timestamps.
4. The alignment engine matches the two Malay cue sequences and estimates offset and drift.
5. The service validates the correction and returns a generated Malay SRT URL.
6. If a reliable reference or match is unavailable, the original Malay subtitle is returned unchanged.

## Translation bridge contract

Different self-hosted translator forks expose different routes and payloads. The current client therefore expects a small HTTP bridge with this contract:

`POST {TRANSLATOR_URL}/translate`

Request:
```json
{"source":"en","target":"ms","texts":["Good morning","Where are you?"]}
```

Response:
```json
{"translations":["Selamat pagi","Awak di mana?"]}
```

The bridge must return one translation for every input text, in the same order. The reference translator copies cue timestamps unchanged. Do not expose a translator API key in a public client or Stremio manifest.

## Important limitation

A normal Stremio subtitle add-on request does not contain the actual selected video stream URL or the video's embedded subtitle track. This project works with external subtitle files and metadata available to the add-on; it cannot directly read an embedded English subtitle from Torrentio, Comet, MediaFusion, or AIOStreams.

Cue matching expects both inputs to be in the same language. The English reference must first be translated to Malay without changing its timestamps. Translation quality and different subtitle edits can still reduce matching confidence.

## Development

Requirements: Node.js 20+.

```sh
npm install
npm test
npm run dev
```

Open `http://localhost:7000/manifest.json`. The subtitle endpoint still returns an empty list until provider lookup and subtitle delivery are implemented.

## Roadmap

- [x] Initial Stremio add-on skeleton
- [x] SRT parsing and timestamp utilities
- [x] Sequence-based cue matching
- [x] Conservative offset/drift estimation with confidence checks
- [x] Timestamp-preserving translation client contract and tests
- [x] GitHub Actions test workflow
- [ ] Run and inspect CI results
- [ ] Adapter for the user's actual self-hosted translator fork
- [ ] OpenSubtitles v3 reference adapter (subject to endpoint terms and rate limits)
- [ ] Malay subtitle provider adapter
- [ ] Generated subtitle hosting and cache
- [ ] Docker deployment
- [ ] AIOStreams integration guide
- [ ] Multi-client load and abuse testing
