import { randomUUID } from "node:crypto";
import { parseSrt, stringifySrt } from "../engine/srt.js";
import { estimateTimingAlignment, applyTimingAlignment } from "../engine/timing-alignment.js";
import { rankEnglishReleases } from "../engine/release-matching.js";
const ENGLISH_CODES = new Set(["en", "eng"]);
const MALAY_CODES = new Set(["ms", "may", "msa"]);
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MAX_CACHE_ITEMS = 5000;
const isLanguage = (item, codes) => codes.has(String(item?.lang ?? "").toLowerCase());
const releaseName = (item) => item?.subtitleFileName ?? item?.movieReleaseName ?? item?.releaseName ?? item?.filename ?? item?.name ?? item?.title ?? "unknown release";

export function createAutosyncService({ provider, publicUrl, cacheTtlMs = DEFAULT_CACHE_TTL_MS, maxCacheItems = DEFAULT_MAX_CACHE_ITEMS, alignmentOptions = {} }) {
  if (!provider || typeof provider.findSubtitles !== "function" || typeof provider.downloadSubtitle !== "function") throw new Error("A subtitle provider with findSubtitles and downloadSubtitle is required");
  if (!publicUrl) throw new Error("PUBLIC_URL is required to publish generated subtitles");
  const baseUrl = publicUrl.replace(/\/+$/, "");
  const cache = new Map();
  const inFlight = new Map();

  function getCached(token) {
    const entry = cache.get(token);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) { cache.delete(token); return null; }
    return entry;
  }

  function store(srt, label) {
    const now = Date.now();
    for (const [key, value] of cache) if (value.expiresAt <= now) cache.delete(key);
    while (cache.size >= maxCacheItems) cache.delete(cache.keys().next().value);
    const token = randomUUID();
    cache.set(token, { srt, label, expiresAt: now + cacheTtlMs });
    return { id: token, url: `${baseUrl}/generated/${token}.srt`, lang: "may", label };
  }

  async function buildSubtitles({ type, id, streamFilename, videoHash, videoSize }) {
    const entries = await provider.findSubtitles({ type, id, streamFilename, videoHash, videoSize });
    const englishEntries = entries.filter((item) => isLanguage(item, ENGLISH_CODES));
    const malay = entries.filter((item) => isLanguage(item, MALAY_CODES)).slice(0, 3);
    if (!malay.length) return [];

    const output = [];
    for (const candidate of malay) {
      try {
        const originalSubtitle = await provider.downloadSubtitle(candidate.url);
        const candidateCues = parseSrt(originalSubtitle);
        if (!candidateCues.length) continue;

        // Always normalize the output to SRT; Community Subtitles may return WebVTT.
        let outputSrt = stringifySrt(candidateCues);
        let label = "Malay AutoSync • original timing";

        if (englishEntries.length) {
          try {
            const englishMatchTarget = streamFilename ? { filename: streamFilename } : candidate;
            const rankedEnglish = rankEnglishReleases(englishMatchTarget, englishEntries).slice(0, 5);
            const alignments = [];
            for (const englishEntry of rankedEnglish) {
              try {
                const referenceCues = parseSrt(await provider.downloadSubtitle(englishEntry.url));
                if (!referenceCues.length) continue;
                const alignment = estimateTimingAlignment(referenceCues, candidateCues, alignmentOptions);
                if (alignment.ok) alignments.push({ alignment, release: englishEntry });
              } catch (error) {
                console.warn("Skipping unavailable English timing reference:", error.message);
              }
            }
            alignments.sort((a, b) => {
              const confidenceDifference = b.alignment.confidence - a.alignment.confidence;
              if (Math.abs(confidenceDifference) > 0.0001) return confidenceDifference;
              const ranked = rankEnglishReleases(candidate, [a.release, b.release]);
              return ranked[0] === b.release ? -1 : 1;
            });
            const bestResult = alignments[0];
            const best = bestResult?.alignment;
            if (best) {
              console.info("[ALIGN]", JSON.stringify({
                imdbId: id,
                malayRelease: releaseName(candidate),
                streamFilename: streamFilename || null,
                englishRelease: releaseName(bestResult.release),
                offsetMs: best.offsetMs,
                driftPercent: best.driftPercent,
                confidence: best.confidence,
                scoreMargin: best.scoreMargin
              }));
              outputSrt = stringifySrt(applyTimingAlignment(candidateCues, best));
              label = `Malay AutoSync • synced ${Math.round(best.confidence * 100)}%`;
            } else {
              console.warn("[ALIGN] No trusted timing match; keeping original Malay timing", { imdbId: id, malayRelease: releaseName(candidate) });
            }
          } catch (error) {
            console.warn("[ALIGN] Alignment failed; keeping original Malay timing:", error.message);
          }
        } else {
          console.info("[ALIGN] No English reference available; returning original Malay timing", {
            imdbId: id,
            malayRelease: releaseName(candidate),
            source: candidate.source || "subtitle provider"
          });
        }

        output.push(store(outputSrt, label));
      } catch (error) {
        console.warn("Skipping unavailable Malay subtitle candidate:", error.message);
      }
    }
    return output;
  }

  async function findSubtitles(request) {
    const key = `${request.type}:${request.id}`;
    if (inFlight.has(key)) return inFlight.get(key);
    const task = buildSubtitles(request).finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task;
  }

  return { findSubtitles, getGenerated: getCached, get cacheSize() { return cache.size; } };
}
