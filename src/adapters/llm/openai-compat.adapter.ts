import {
  buildDistillUserPrompt,
  DISTILL_JSON_SCHEMA,
  DISTILL_SYSTEM_PROMPT,
  parseDistillResponse,
} from '../../domain/distill/prompt.js';
import type { DistillSymbol } from '../../ports/distiller.port.js';

export interface OpenAiCompatConfig {
  readonly baseUrl: string; // e.g. "http://127.0.0.1:8080/v1" (llama.cpp server)
  readonly model: string;
  readonly apiKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly fetchFn?: typeof fetch | undefined;
}

export const createOpenAiCompatDistiller = (
  config: OpenAiCompatConfig
): DistillSymbol => {
  const fetchImpl = config.fetchFn ?? fetch;
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const timeoutMs = config.timeoutMs ?? 60_000;

  return async (input) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (config.apiKey) {
        headers['Authorization'] = `Bearer ${config.apiKey}`;
      }

      const res = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model,
          temperature: 0,
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'codemap_semantic',
              strict: true,
              schema: DISTILL_JSON_SCHEMA,
            },
          },
          messages: [
            { role: 'system', content: DISTILL_SYSTEM_PROMPT },
            { role: 'user', content: buildDistillUserPrompt(input) },
          ],
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`LLM API error ${res.status}: ${text}`);
      }

      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('OpenAI-compatible server returned empty content');
      }

      return { semantic: parseDistillResponse(content) };
    } finally {
      clearTimeout(timer);
    }
  };
};