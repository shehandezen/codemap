import {
  buildSpecAuditUserPrompt,
  parseSpecAuditResponse,
  SPEC_AUDIT_JSON_SCHEMA,
  SPEC_AUDIT_SYSTEM_PROMPT,
} from '../../domain/distill/spec-audit.js';
import type { AuditSpecAlignment } from '../../ports/spec-auditor.port.js';
import {
  estimateInputTokens,
  GeminiRateLimiter,
  RateLimitHttpError,
} from './rate-limiter.js';

export const createGeminiSpecAuditor = (config: {
  readonly apiKey: string;
  readonly model?: string | undefined;
  readonly limiter: GeminiRateLimiter;
  readonly fetchFn?: typeof fetch | undefined;
}): AuditSpecAlignment => {
  const fetchImpl = config.fetchFn ?? fetch;
  const model = config.model ?? 'gemini-3.5-flash-lite';

  return async (input) => {
    const userPrompt = buildSpecAuditUserPrompt(input);
    const estIn = estimateInputTokens(SPEC_AUDIT_SYSTEM_PROMPT + userPrompt, 400);

    const raw = await config.limiter.execute(
      estIn,
      async (reconcile) => {
        const res = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': config.apiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SPEC_AUDIT_SYSTEM_PROMPT }] },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: 0,
                maxOutputTokens: 4096,
                responseMimeType: 'application/json',
                responseJsonSchema: SPEC_AUDIT_JSON_SCHEMA,
              },
            }),
          }
        );

        if (!res.ok) {
          const text = await res.text();
          if (res.status === 429 || res.status === 503) {
            throw new RateLimitHttpError(res.status, `Gemini Spec Audit ${res.status}: ${text}`);
          }
          throw new Error(`Gemini Spec Audit error ${res.status}: ${text}`);
        }

        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
          usageMetadata?: {
            promptTokenCount?: number;
            cachedContentTokenCount?: number;
            candidatesTokenCount?: number;
            thoughtsTokenCount?: number;
          };
        };

        if (data.usageMetadata) {
          reconcile({
            inputTokens: data.usageMetadata.promptTokenCount ?? estIn,
            cachedInputTokens: data.usageMetadata.cachedContentTokenCount ?? 0,
            outputTokens:
              (data.usageMetadata.candidatesTokenCount ?? 0) +
              (data.usageMetadata.thoughtsTokenCount ?? 0),
          });
        }

        return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      },
      4096
    );

    return parseSpecAuditResponse(raw);
  };
};

export const createOllamaSpecAuditor = (config: {
  readonly baseUrl: string;
  readonly model: string;
  readonly fetchFn?: typeof fetch | undefined;
}): AuditSpecAlignment => {
  const fetchImpl = config.fetchFn ?? fetch;
  const baseUrl = config.baseUrl.replace(/\/+$/, '');

  return async (input) => {
    const res = await fetchImpl(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        stream: false,
        format: SPEC_AUDIT_JSON_SCHEMA,
        options: { temperature: 0, num_ctx: 32768 },
        messages: [
          { role: 'system', content: SPEC_AUDIT_SYSTEM_PROMPT },
          { role: 'user', content: buildSpecAuditUserPrompt(input) },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Ollama spec audit error ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return parseSpecAuditResponse(data.message?.content ?? '');
  };
};