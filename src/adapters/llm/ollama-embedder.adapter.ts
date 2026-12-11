import type { EmbedBatch } from '../../ports/embedder.port.js';

export interface OllamaEmbedConfig {
  readonly baseUrl: string;
  readonly model?: string | undefined; // e.g. "nomic-embed-text"
  readonly fetchFn?: typeof fetch | undefined;
}

export const createOllamaEmbedder = (config: OllamaEmbedConfig): EmbedBatch => {
  const fetchImpl = config.fetchFn ?? fetch;
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const model = config.model ?? 'nomic-embed-text';

  return async (items) => {
    const out = new Map<string, readonly number[]>();
    if (items.length === 0) return out;

    const res = await fetchImpl(`${baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: items.map((i) => i.text),
      }),
    });

    if (!res.ok) {
      throw new Error(`Ollama embed error ${res.status}: ${await res.text()}`);
    }

    const data = (await res.json()) as { embeddings?: number[][] };
    items.forEach((item, idx) => {
      const vec = data.embeddings?.[idx];
      if (vec && vec.length > 0) out.set(item.key, vec);
    });

    return out;
  };
};