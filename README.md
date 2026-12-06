# Malay AutoSync

Self-hosted Stremio add-on prototype for synchronizing Malay subtitles against an English subtitle timing reference. **No translation is performed.**

## Current approach

Malay and English dialogue text are different, so the engine does not compare or translate dialogue. It compares the subtitle activity patterns over time: when cues start, how long they remain on screen, and how dense the subtitle activity is across the episode or movie.

1. Obtain an English reference SRT and a Malay candidate SRT.
2. Build timing-activity profiles from both files.
3. Search for the offset and small timeline drift that best align those profiles.
4. Apply the correction only when the timing correlation is strong and sufficiently distinct from other possible alignments.
5. Otherwise keep the original Malay subtitle unchanged.

This is a cross-language timing heuristic, not semantic dialogue matching. Repeated scene patterns, different edits, missing dialogue, or substantially different subtitle segmentation can make the result ambiguous. It must be validated on real subtitle pairs before production use.

## Important Stremio limitation

A normal Stremio subtitle add-on request does not contain the actual selected video stream URL or the video's embedded subtitle track. The add-on cannot directly read an embedded English subtitle from Torrentio, Comet, MediaFusion, or AIOStreams. It must obtain external subtitle files from supported providers.

## Development status

**Early prototype — not production-ready.** The repository has:
- Stremio manifest and subtitle endpoint skeleton
- SRT parsing and formatting utilities
- Text-based matching/alignment prototype (not used by the cross-language timing path)
- Cross-language timing-profile alignment engine and tests

Provider discovery, OpenSubtitles v3 reference adapter, Malay subtitle provider adapter, generated SRT hosting, caching, and deployment are not implemented yet. The subtitle endpoint still returns an empty list.

## Development

Requirements: Node.js 20+.

```sh
npm install
npm test
npm run dev
```

Open `http://localhost:7000/manifest.json`.

## Roadmap

- [x] Initial Stremio add-on skeleton
- [x] SRT parsing and timestamp utilities
- [x] Initial cue matching and offset/drift estimation
- [x] Cross-language timing-pattern alignment prototype
- [x] GitHub Actions test workflow
- [ ] Validate alignment against real English/Malay SRT pairs
- [ ] OpenSubtitles v3 reference adapter (subject to endpoint terms and rate limits)
- [ ] Malay subtitle provider adapter
- [ ] Generated subtitle hosting and cache
- [ ] Conservative fallback to original subtitle
- [ ] Docker deployment and AIOStreams integration guide
- [ ] Multi-client load and abuse testing
