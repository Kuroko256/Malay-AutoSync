const DEFAULT_TIMEOUT_MS = 10000;
const DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const LANGUAGE_ALIASES = {
  en: ["en", "eng"], eng: ["en", "eng"], english: ["en", "eng"],
  ms: ["ms", "may", "msa"], may: ["ms", "may", "msa"], msa: ["ms", "may", "msa"], malay: ["ms", "may", "msa"]
};

function isAllowedHost(hostname, allowedHosts) {
  const host = hostname.toLowerCase();
  return allowedHosts.some((domain) => host === domain.toLowerCase() || host.endsWith(`.${domain.toLowerCase()}`));
}

async function readLimitedBody(response, maxBytes) {
  const declaredLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new Error("Response exceeded the size limit");
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error("Response exceeded the size limit");
        }
        chunks.push(Buffer.from(value));
      }
    } finally {
      reader.releaseLock?.();
    }
    return Buffer.concat(chunks, total).toString("utf8");
  }
  const body = await response.text();
  if (Buffer.byteLength(body, "utf8") > maxBytes) throw new Error("Response exceeded the size limit");
  return body;
}

export class StremioSubtitleAddonClient {
  constructor({ baseUrl, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES, allowedDownloadHosts = ["opensubtitles.com", "opensubtitles.org", "subs5.strem.io", "stremio-community-subtitles.top"] }) {
    if (typeof baseUrl !== "string" || !baseUrl.trim()) throw new Error("A Stremio subtitle add-on base URL is required");
    const parsedBase = new URL(baseUrl);
    if (parsedBase.protocol !== "https:") throw new Error("Subtitle add-on URL must use HTTPS");
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required");
    this.baseUrl = parsedBase;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.maxResponseBytes = maxResponseBytes;
    this.allowedDownloadHosts = allowedDownloadHosts;
  }

  async findSubtitles({ type, id, languages }) {
    if (!["movie", "series"].includes(type)) throw new Error("Unsupported media type");
    if (!/^tt\d+(?::\d+:\d+)?$/.test(id)) throw new Error("Invalid IMDb media ID");
    const pathId = encodeURIComponent(id).replace(/%3A/gi, ":");
    const url = new URL(`subtitles/${type}/${pathId}.json`, this.baseUrl);
    const response = await this.fetchImpl(url, { method: "GET", headers: { accept: "application/json" }, signal: AbortSignal.timeout(this.timeoutMs), redirect: "error" });
    if (!response.ok) throw new Error(`Subtitle provider returned HTTP ${response.status}`);
    const body = await readLimitedBody(response, this.maxResponseBytes);
    let payload;
    try { payload = JSON.parse(body); } catch { throw new Error("Subtitle provider returned invalid JSON"); }
    if (!Array.isArray(payload.subtitles)) return [];
    const requestedLanguages = Array.isArray(languages) && languages.length
      ? new Set(languages.flatMap((language) => LANGUAGE_ALIASES[String(language).toLowerCase()] ?? [String(language).toLowerCase()]))
      : null;
    return payload.subtitles.filter((item) => {
      if (!item || typeof item.id !== "string" || typeof item.url !== "string" || typeof item.lang !== "string") return false;
      if (requestedLanguages && !requestedLanguages.has(item.lang.toLowerCase())) return false;
      try {
        const subtitleUrl = new URL(item.url);
        return subtitleUrl.protocol === "https:" && !subtitleUrl.username && !subtitleUrl.password && isAllowedHost(subtitleUrl.hostname, this.allowedDownloadHosts);
      } catch { return false; }
    });
  }

  async downloadSubtitle(subtitleUrl) {
    let url;
    try { url = new URL(subtitleUrl); } catch { throw new Error("Invalid subtitle download URL"); }
    if (url.protocol !== "https:" || url.username || url.password || !isAllowedHost(url.hostname, this.allowedDownloadHosts)) throw new Error("Subtitle download host is not allowed");
    let response = await this.fetchImpl(url, { method: "GET", headers: { accept: "text/plain, application/x-subrip, */*" }, signal: AbortSignal.timeout(this.timeoutMs), redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers?.get?.("location");
      if (!location) throw new Error("Subtitle download redirect has no location");
      let redirectedUrl;
      try { redirectedUrl = new URL(location, url); } catch { throw new Error("Invalid subtitle download redirect"); }
      if (redirectedUrl.protocol !== "https:" || redirectedUrl.username || redirectedUrl.password || !isAllowedHost(redirectedUrl.hostname, this.allowedDownloadHosts)) {
        throw new Error("Subtitle download redirect host is not allowed");
      }
      response = await this.fetchImpl(redirectedUrl, { method: "GET", headers: { accept: "text/plain, application/x-subrip, */*" }, signal: AbortSignal.timeout(this.timeoutMs), redirect: "error" });
    }
    if (!response.ok) throw new Error(`Subtitle download returned HTTP ${response.status}`);
    return readLimitedBody(response, this.maxResponseBytes);
  }
}

export function createOpenSubtitlesV3Client(options = {}) {
  return new StremioSubtitleAddonClient({ baseUrl: "https://opensubtitles-v3.strem.io/", ...options });
}
