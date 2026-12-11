import {
  buildDistillUserPrompt,
  DISTILL_JSON_SCHEMA,
  DISTILL_SYSTEM_PROMPT,
  parseDistillResponse,
} from '../../domain/distill/prompt.js';
import type { DistillSymbol } from '../../ports/distiller.port.js';

export interface OllamaConfig {
  readonly baseUrl: string; // e.g. "http://127.0.0.1:11434"
  readonly model: string;   // e.g. "qwen2.5-coder:7b" or "qwen3.5:9b"
  readonly numCtx?: number | undefined;
  readonly timeoutMs?: number | undefined;
  readonly fetchFn?: typeof fetch | undefined;
}

export const createOllamaDistiller = (config: OllamaConfig): DistillSymbol => {
  const fetchImpl = config.fetchFn ?? fetch;
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const timeoutMs = config.timeoutMs ?? 60_000;

  return async (input) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchImpl(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model,
          stream: false,
          keep_alive: '10m',
          format: DISTILL_JSON_SCHEMA,
          options: {
            temperature: 0,
            num_ctx: config.numCtx ?? 8192,
          },
          messages: [
            { role: 'system', content: DISTILL_SYSTEM_PROMPT },
            { role: 'user', content: buildDistillUserPrompt(input) },
          ],
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Ollama API error ${res.status}: ${text}`);
      }

      const data = (await res.json()) as { message?: { content?: string } };
      const content = data.message?.content;
      if (!content) {
        throw new Error('Ollama returned an empty message content');
      }

      return { semantic: parseDistillResponse(content) };
    } finally {
      clearTimeout(timer);
    }
  };
};