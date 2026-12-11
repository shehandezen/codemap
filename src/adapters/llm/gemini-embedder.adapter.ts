import type { EmbedBatch } from '../../ports/embedder.port.js';
import {
  estimateInputTokens,
  GeminiRateLimiter,
  RateLimitHttpError,
} from './rate-limiter.js';

export interface GeminiEmbedConfig {
  readonly apiKey: string;
  readonly model?: string | undefined; // default: "gemini-embedding-001"
  readonly outputDimensionality?: number | undefined; // default: 768
  readonly baseUrl?: string | undefined;
  readonly limiter: GeminiRateLimiter;
  readonly fetchFn?: typeof fetch | undefined;
}

export const createGeminiEmbedder = (config: GeminiEmbedConfig): EmbedBatch => {
  const fetchImpl = config.fetchFn ?? fetch;
  const model = config.model ?? 'gemini-embedding-001';
  const dim = config.outputDimensionality ?? 768;
  const baseUrl = (config.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(
    /\/+$/,
    ''
  );
  const supportsTaskType = !model.includes('embedding-2');

  return async (items) => {
    const result = new Map<string, readonly number[]>();
    if (items.length === 0) return result;

    // Gemini batchEmbedContents allows up to 100 requests per call
    for (let i = 0; i < items.length; i += 100) {
      const chunk = items.slice(i, i + 100);
      const totalChars = chunk.reduce((acc, item) => acc + item.text.length, 0);
      const estTokens = estimateInputTokens('x'.repeat(totalChars), 50);

      const vectors = await config.limiter.execute(
        estTokens,
        async (reconcile) => {
          const requests = chunk.map((item) => ({
            model: `models/${model}`,
            content: { parts: [{ text: item.text }] },
            outputDimensionality: dim,
            ...(supportsTaskType ? { taskType: 'SEMANTIC_SIMILARITY' } : {}),
          }));

          const res = await fetchImpl(`${baseUrl}/models/${model}:batchEmbedContents`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': config.apiKey,
            },
            body: JSON.stringify({ requests }),
          });

          if (!res.ok) {
            const text = await res.text();
            if (res.status === 429 || res.status === 503) {
              throw new RateLimitHttpError(res.status, `Gemini Embed ${res.status}: ${text}`);
            }
            throw new Error(`Gemini Embed error ${res.status}: ${text}`);
          }

          const data = (await res.json()) as {
            embeddings?: { values?: number[] }[];
            usageMetadata?: { promptTokenCount?: number };
          };
          reconcile({
            inputTokens: data.usageMetadata?.promptTokenCount ?? estTokens,
            cachedInputTokens: 0,
            outputTokens: 0,
          });
          return data.embeddings ?? [];
        },
        0
      );

      chunk.forEach((item, idx) => {
        const vec = vectors[idx]?.values;
        if (vec && vec.length > 0) {
          result.set(item.key, vec);
        }
      });
    }

    return result;
  };
};