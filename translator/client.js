function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunk(items, size) {
  const result = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

export class TranslatorError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "TranslatorError";
    this.retryable = options.retryable ?? false;
  }
}

/**
 * HTTP bridge contract:
 * POST {baseUrl}/translate
 * JSON request: { source: "en", target: "ms", texts: ["..."] }
 * JSON response: { translations: ["...", ...] }
 *
 * A small bridge is used because self-hosted translator forks expose
 * different routes and payload formats. Adapt the bridge, not the SRT engine.
 */
export class TranslationClient {
  constructor(options = {}) {
    this.baseUrl = (options.baseUrl || "").replace(/\/+$/, "");
    this.apiKey = options.apiKey || "";
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 20000;
    this.batchSize = options.batchSize ?? 20;
    this.retries = options.retries ?? 1;
    this.pauseMs = options.pauseMs ?? 250;
    if (!this.fetchImpl) throw new Error("Fetch implementation is required");
  }

  async translateTexts(texts, options = {}) {
    if (!this.baseUrl) throw new TranslatorError("TRANSLATOR_URL is not configured");
    if (!Array.isArray(texts) || texts.some((text) => typeof text !== "string")) {
      throw new TypeError("texts must be an array of strings");
    }
    if (!texts.length) return [];

    const translated = [];
    for (const batch of chunk(texts, options.batchSize ?? this.batchSize)) {
      translated.push(...await this.#translateBatch(batch, options));
      if (this.pauseMs) await sleep(this.pauseMs);
    }
    return translated;
  }

  async #translateBatch(texts, options) {
    let lastError;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const headers = { "content-type": "application/json", accept: "application/json" };
        if (this.apiKey) headers.authorization = \`Bearer \${this.apiKey}\`;
        const response = await this.fetchImpl(\`\${this.baseUrl}/translate\`, {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            source: options.source || "en",
            target: options.target || "ms",
            texts
          })
        });
        if (!response.ok) {
          const retryable = response.status === 429 || response.status >= 500;
          throw new TranslatorError(\`Translator returned HTTP \${response.status}\`, { retryable });
        }
        const payload = await response.json();
        if (!Array.isArray(payload.translations) || payload.translations.length !== texts.length) {
          throw new TranslatorError("Translator response must contain one translation per input text");
        }
        if (payload.translations.some((value) => typeof value !== "string" || !value.trim())) {
          throw new TranslatorError("Translator returned an empty or invalid translation");
        }
        return payload.translations;
      } catch (error) {
        lastError = error.name === "AbortError"
          ? new TranslatorError("Translator request timed out", { retryable: true })
          : error;
        if (!(lastError instanceof TranslatorError) || !lastError.retryable || attempt === this.retries) {
          throw lastError;
        }
        await sleep(300 * (attempt + 1));
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError;
  }
}
