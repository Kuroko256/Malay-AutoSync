const TSDB_BASE_URL = "https://api.thesubtitledb.org/";
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

function normalizeLanguage(value) {
  const code = String(value || "").toLowerCase();
  if (["ms", "may", "msa", "malay"].includes(code)) return "may";
  if (["en", "eng", "english"].includes(code)) return "eng";
  return code;
}

async function readLimitedBody(response) {
  const declaredLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("TSDB response exceeded the size limit");
  }
  const body = await response.text();
  if (Buffer.byteLength(body, "utf8") > MAX_RESPONSE_BYTES) {
    throw new Error("TSDB response exceeded the size limit");
  }
  return body;
}

export class TheSubtitleDatabaseClient {
  constructor({ fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required");
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async findSubtitles({ type, id }) {
    if (!["movie", "series"].includes(type)) throw new Error("Unsupported media type");
    if (!/^tt\d+(?::\d+:\d+)?$/.test(id)) throw new Error("Invalid IMDb media ID");
    const imdbId = id.split(":")[0];
    const url = new URL(`v1/by-imdb/${encodeURIComponent(imdbId)}`, TSDB_BASE_URL);
    url.searchParams.set("lang", "ms,en");
    url.searchParams.set("limit", "100");
    const response = await this.fetchImpl(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
      redirect: "error"
    });
    if (!response.ok) throw new Error(`TSDB returned HTTP ${response.status}`);
    let payload;
    try { payload = JSON.parse(await readLimitedBody(response)); }
    catch (error) {
      if (error.message.includes("size limit")) throw error;
      throw new Error("TSDB returned invalid JSON");
    }
    if (!Array.isArray(payload?.subtitles?.items)) return [];
    return payload.subtitles.items.flatMap((item) => {
      if (!item || typeof item.download_url !== "string" || typeof item.language !== "string") return [];
      if (!["srt", "vtt"].includes(String(item.format || "").toLowerCase())) return [];
      let subtitleUrl;
      try { subtitleUrl = new URL(item.download_url); } catch { return []; }
      if (subtitleUrl.protocol !== "https:" || subtitleUrl.hostname !== "api.thesubtitledb.org" ||
          subtitleUrl.username || subtitleUrl.password) return [];
      return [{
        id: String(item.id),
        lang: normalizeLanguage(item.language),
        url: subtitleUrl.href,
        subtitleFileName: item.release_name || `TSDB subtitle ${item.id}`,
        source: "the-subtitle-database"
      }];
    });
  }
}

export function createTheSubtitleDatabaseClient(options = {}) {
  return new TheSubtitleDatabaseClient(options);
}
