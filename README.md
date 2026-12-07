# Malay AutoSync

Self-hosted Stremio add-on prototype for synchronizing Malay subtitles against an English subtitle timing reference. **No translation is performed.**

## How it works

1. Query the OpenSubtitles v3 Stremio subtitle add-on for a movie or episode.
2. Obtain an English reference SRT and up to three Malay candidate SRTs.
3. Compare subtitle timing-activity patterns only; dialogue text is neither translated nor compared.
4. Apply offset and small drift correction only when the match is sufficiently confident.
5. Keep original Malay timing when alignment is uncertain.
6. Serve the resulting SRT from this add-on's generated-subtitle endpoint.

The timing approach is heuristic. Different edits, missing lines and different subtitle segmentation can cause ambiguous results.

## Stremio integration

The add-on exposes a manifest, a subtitle endpoint and generated SRT URLs. Set `PUBLIC_URL` to the externally reachable HTTPS base URL when deploying.

A normal Stremio subtitle request does not provide the selected video stream URL or embedded subtitle tracks. Malay AutoSync uses external subtitle sources and does not depend on AIOStreams, Torrentio, Comet, MediaFusion or TorBox.

## Status

- Stremio manifest, subtitle endpoint and generated-SRT route are implemented.
- OpenSubtitles v3 client uses the wildcard extra-arguments route shape.
- English and Malay candidates are selected from provider results.
- Timing alignment runs on downloaded SRT files.
- Uncertain matches preserve the original Malay SRT.
- Generated files use a bounded in-memory cache (6 hours, 5,000 entries by default).

**Not production-ready:** live provider availability, actual download URL host variations, provider terms/rate limits and real subtitle pairs still need validation. The in-memory cache is lost on restart and is not shared between server instances.

## Development

Node.js 20+.

```sh
npm install
npm test
npm run dev
```

Set `PUBLIC_URL` to the public HTTPS base URL before deployment.

## Roadmap

- [x] Stremio manifest and subtitle endpoint
- [x] SRT parsing and formatting
- [x] Timing-only alignment engine
- [x] OpenSubtitles v3 client and language filtering
- [x] Generated SRT hosting and bounded cache
- [x] Conservative fallback to original Malay timing
- [ ] Validate live provider responses, download hosts and provider terms/rate limits
- [ ] Validate with real English/Malay SRT pairs
- [ ] Add an additional Malay subtitle provider if needed
- [ ] Persistent cache, queue and rate limits for larger deployments
- [ ] Docker deployment guide and load testing
