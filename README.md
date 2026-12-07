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

The add-on exposes a manifest, subtitle endpoint and generated SRT URLs. Set `PUBLIC_URL` to the externally reachable HTTPS base URL. It does not depend on AIOStreams, Torrentio, Comet, MediaFusion or TorBox. Stremio's subtitle request does not expose the selected video stream URL or embedded subtitle tracks, so the service relies on external subtitle providers.

## Included protections

- Per-client request limit (120 requests per minute by default); the app trusts one reverse proxy hop, so keep the service bound to localhost behind a trusted proxy.
- Bounded in-memory generated-SRT cache (6 hours, 5,000 entries by default).
- Concurrent duplicate lookup coalescing within one process.
- HTTPS-only provider/download URLs with a download-host allowlist.
- Provider timeout, redirect rejection and streaming response-size limit (10 MiB by default).
- Docker image runs as non-root with a read-only filesystem, dropped Linux capabilities and memory/CPU limits.

Rate limiting and cache are process-local. Multiple replicas require a shared cache and distributed rate limiter.

## Local development

Node.js 20+.

```sh
npm install
cp .env.example .env
npm test
npm run dev
```

## Docker deployment

Set the public HTTPS URL, then:

```sh
export PUBLIC_URL=https://subtitle.example.com
docker compose up -d --build
```

The container listens on 7000 and binds to localhost on the host. Put it behind an HTTPS reverse proxy (for example, Caddy) and proxy to `127.0.0.1:7000`. Configure the reverse proxy's request-size and connection limits too. Do not expose port 7000 directly to the public internet.

Stremio add-on manifest:
`https://subtitle.example.com/manifest.json`

## Status

Automated unit tests cover SRT parsing, timing alignment, provider validation and generated subtitle behavior. A green CI run does not prove live OpenSubtitles availability or accuracy on real subtitle pairs.

**Not yet production-ready for a 500-client public launch.** Before that, validate live provider responses and download hosts, obtain real-world alignment test pairs, check provider terms/rate limits, add shared persistent caching/queueing, and run load tests. The current cache and request limiter reset on restart and are not shared between replicas.
