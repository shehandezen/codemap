import { z } from 'zod';
import {
  buildDistillUserPrompt,
  DISTILL_JSON_SCHEMA,
  DISTILL_SYSTEM_PROMPT,
  parseDistillResponse,
  SemanticOutputSchema,
} from '../../domain/distill/prompt.js';
import type { SemanticSummary } from '../../domain/ir.js';
import type {
  DistillSymbol,
  DistillSymbolBatch,
  DistillSymbolInput,
} from '../../ports/distiller.port.js';
import {
  estimateInputTokens,
  GeminiRateLimiter,
  RateLimitHttpError,
} from './rate-limiter.js';

export interface GeminiConfig {
  readonly apiKey: string;
  readonly model?: string | undefined; // e.g. "gemini-3.5-flash-lite" | "gemini-3.1-flash-lite"
  readonly baseUrl?: string | undefined;
  readonly limiter: GeminiRateLimiter;
  readonly maxOutputTokensPerSymbol?: number | undefined;
  readonly thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high' | undefined;
  readonly timeoutMs?: number | undefined;
  readonly fetchFn?: typeof fetch | undefined;
}

interface GeminiGenerateResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    cachedContentTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
}

const BatchResponseSchema = z.object({
  results: z.array(
    SemanticOutputSchema.extend({
      id: z.string().min(1),
    })
  ),
});

const BATCH_JSON_SCHEMA = {
  type: 'object',
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'intent', 'pseudocode', 'side_effects', 'throws', 'anomalies'],
        properties: {
          id: { type: 'string' },
          intent: { type: 'string' },
          pseudocode: { type: 'array', items: { type: 'string' } },
          side_effects: { type: 'array', items: { type: 'string' } },
          throws: { type: 'array', items: { type: 'string' } },
          anomalies: DISTILL_JSON_SCHEMA.properties.anomalies,
        },
      },
    },
  },
} as const;

const parseRetryAfterMs = (headerVal: string | null): number | null => {
  if (!headerVal) return null;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds * 1000);
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
};

const callGeminiGenerate = async (
  config: GeminiConfig,
  userPrompt: string,
  responseJsonSchema: unknown,
  maxOutputTokens: number
): Promise<string> => {
  const fetchImpl = config.fetchFn ?? fetch;
  const model = config.model ?? 'gemini-3.5-flash-lite';
  const baseUrl = (config.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(
    /\/+$/,
    ''
  );
  const timeoutMs = config.timeoutMs ?? 60_000;

  const estimatedIn = estimateInputTokens(DISTILL_SYSTEM_PROMPT + userPrompt, 400);

  return config.limiter.execute(
    estimatedIn,
    async (reconcile) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const generationConfig: Record<string, unknown> = {
          temperature: 0,
          maxOutputTokens,
          responseMimeType: 'application/json',
          responseJsonSchema,
        };
        if (config.thinkingLevel) {
          generationConfig['thinkingConfig'] = { thinkingLevel: config.thinkingLevel };
        }

        const res = await fetchImpl(`${baseUrl}/models/${model}:generateContent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.apiKey,
          },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: DISTILL_SYSTEM_PROMPT }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: userPrompt }],
              },
            ],
            generationConfig,
          }),
        });

        if (!res.ok) {
          const text = await res.text();
          if (res.status === 429 || res.status === 503) {
            const isDaily = /PerDay|RPD|GenerateRequestsPerDay/i.test(text);
            throw new RateLimitHttpError(
              res.status,
              `Gemini API ${res.status}: ${text}`,
              parseRetryAfterMs(res.headers.get('retry-after')),
              isDaily
            );
          }
          throw new Error(`Gemini API error ${res.status}: ${text}`);
        }

        const data = (await res.json()) as GeminiGenerateResponse;

        if (data.usageMetadata) {
          const inputTokens = data.usageMetadata.promptTokenCount ?? estimatedIn;
          const cachedInputTokens = data.usageMetadata.cachedContentTokenCount ?? 0;
          const outputTokens =
            (data.usageMetadata.candidatesTokenCount ?? 0) +
            (data.usageMetadata.thoughtsTokenCount ?? 0);
          reconcile({ inputTokens, cachedInputTokens, outputTokens });
        }

        const text = data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim();

        if (!text) {
          throw new Error('Gemini returned empty candidate text');
        }
        return text;
      } finally {
        clearTimeout(timer);
      }
    },
    maxOutputTokens
  );
};

export const createGeminiDistiller = (config: GeminiConfig): DistillSymbol => {
  const maxOut = config.maxOutputTokensPerSymbol ?? 1024;
  return async (input) => {
    const raw = await callGeminiGenerate(
      config,
      buildDistillUserPrompt(input),
      DISTILL_JSON_SCHEMA,
      maxOut
    );
    return { semantic: parseDistillResponse(raw) };
  };
};

const buildBatchUserPrompt = (inputs: readonly DistillSymbolInput[]): string => {
  const blocks = inputs.map(
    (inp, idx) =>
      `### ITEM ${idx + 1} | id="${inp.symbol.id}"\n${buildDistillUserPrompt(inp)}`
  );
  return [
    `Distill ALL ${inputs.length} TypeScript symbols below. Return one entry in "results" per symbol with the exact matching "id".`,
    ...blocks,
  ].join('\n\n');
};

export const createGeminiBatchDistiller = (config: GeminiConfig): DistillSymbolBatch => {
  const singleDistill = createGeminiDistiller(config);
  const maxOutPerSymbol = config.maxOutputTokensPerSymbol ?? 768;

  return async (inputs) => {
    const outMap = new Map<string, SemanticSummary>();
    if (inputs.length === 0) return outMap;
    if (inputs.length === 1) {
      const only = inputs[0]!;
      const res = await singleDistill(only);
      outMap.set(only.symbol.id, res.semantic);
      return outMap;
    }

    const maxOut = Math.min(32_768, inputs.length * maxOutPerSymbol);
    const raw = await callGeminiGenerate(
      config,
      buildBatchUserPrompt(inputs),
      BATCH_JSON_SCHEMA,
      maxOut
    );

    const unfenced = raw
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = BatchResponseSchema.parse(JSON.parse(unfenced));
    for (const item of parsed.results) {
      outMap.set(item.id, {
        intent: item.intent,
        pseudocode: item.pseudocode,
        sideEffects: item.side_effects,
        throws: item.throws,
        ...(item.anomalies.length > 0 ? { anomalies: item.anomalies } : {}),
      });
    }

    // Fallback: if the model skipped any ID in the batch, fetch that single symbol cleanly
    for (const inp of inputs) {
      if (!outMap.has(inp.symbol.id)) {
        const res = await singleDistill(inp);
        outMap.set(inp.symbol.id, res.semantic);
      }
    }

    return outMap;
  };
};