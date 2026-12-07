const SCS_BASE_URL = "https://stremio-community-subtitles.top/";
const DEFAULT_SHARED_TOKEN = "yNejf3661w9R1Agdh7ARxE8MzhSVpL2TzMn5jueHFzw";
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

function readLanguage(lang) {
  const code = String(lang || "").toLowerCase();
  if (code === "msa" || code === "ms" || code === "malay") return "may";
  if (code === "eng" || code === "en") return "eng";
  return code;
}

async function readLimitedBody(response) {
  const declaredLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("SCS response exceeded the size limit");
  }
  const body = await response.text();
  if (Buffer.byteLength(body, "utf8") > MAX_RESPONSE_BYTES) {
    throw new Error("SCS response exceeded the size limit");
  }
  return body;
}

export class StremioCommunitySubtitlesClient {
  constructor({ fetchImpl = globalThis.fetch, token = process.env.SCS_MANIFEST_TOKEN || DEFAULT_SHARED_TOKEN, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required");
    this.fetchImpl = fetchImpl;
    this.token = String(token || "").trim().replace(/^\/+|\/+$/g, "");
    if (!/^[A-Za-z0-9_-]+$/.test(this.token)) throw new Error("Invalid SCS manifest token");
    this.timeoutMs = timeoutMs;
  }

  async findSubtitles({ type, id, streamFilename, videoHash, videoSize }) {
    if (!["movie", "series"].includes(type)) throw new Error("Unsupported media type");
    if (!/^tt\d+(?::\d+:\d+)?$/.test(id)) throw new Error("Invalid IMDb media ID");

    const metadata = [];
    if (typeof videoHash === "string" && /^[a-f0-9]{16,64}$/i.test(videoHash)) {
      metadata.push(`videoHash=${videoHash}`);
    }
    if (Number.isSafeInteger(Number(videoSize)) && Number(videoSize) > 0) {
      metadata.push(`videoSize=${Number(videoSize)}`);
    }
    if (typeof streamFilename === "string" && streamFilename.trim()) {
      metadata.push(`filename=${encodeURIComponent(streamFilename)}`);
    }

    const pathId = encodeURIComponent(id).replace(/%3A/gi, ":");
    const suffix = `${metadata.join("&")}.json`;
    const url = new URL(`${this.token}/subtitles/${type}/${pathId}/${suffix}`, SCS_BASE_URL);
    const response = await this.fetchImpl(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
      redirect: "error"
    });
    if (!response.ok) throw new Error(`SCS returned HTTP ${response.status}`);

    const body = await readLimitedBody(response);
    let payload;
    try { payload = JSON.parse(body); } catch { throw new Error("SCS returned invalid JSON"); }
    if (!Array.isArray(payload.subtitles)) return [];

    return payload.subtitles.flatMap((item) => {
      if (!item || typeof item.url !== "string" || typeof item.lang !== "string") return [];
      let subtitleUrl;
      try { subtitleUrl = new URL(item.url, SCS_BASE_URL); } catch { return []; }
      if (subtitleUrl.protocol !== "https:" || subtitleUrl.hostname !== "stremio-community-subtitles.top") return [];
      const lang = readLanguage(item.lang);
      return [{
        id: String(item.id || subtitleUrl.pathname),
        lang,
        url: subtitleUrl.href,
        subtitleFileName: item.release || item.release_name || item.filename || item.fileName || item.name || "SCS community subtitle",
        source: "stremio-community-subtitles"
      }];
    });
  }
}

export function createStremioCommunitySubtitlesClient(options = {}) {
  return new StremioCommunitySubtitlesClient(options);
}
