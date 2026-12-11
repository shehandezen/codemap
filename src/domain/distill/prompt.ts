import { z } from 'zod';
import type { SemanticSummary } from '../ir.js';
import type { DistillSymbolInput } from '../../ports/distiller.port.js';

export const SemanticOutputSchema = z.object({
  intent: z.string().min(1),
  pseudocode: z.array(z.string()).max(12),
  side_effects: z.array(z.string()).default([]),
  throws: z.array(z.string()).default([]),
  anomalies: z
    .array(
      z.object({
        kind: z.enum(['ISSUE', 'MISALIGNMENT']),
        type: z.string().min(1),
        severity: z.enum(['HIGH', 'MEDIUM', 'LOW']),
        detail: z.string().min(1),
      })
    )
    .default([]),
});

export type RawSemanticOutput = z.infer<typeof SemanticOutputSchema>;

/**
 * JSON Schema passed to Ollama `format` or OpenAI/llama.cpp `response_format`
 * for grammar-constrained decoding on small (4B-14B) models.
 */
export const DISTILL_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'pseudocode', 'side_effects', 'throws', 'anomalies'],
  properties: {
    intent: { type: 'string' },
    pseudocode: { type: 'array', items: { type: 'string' } },
    side_effects: { type: 'array', items: { type: 'string' } },
    throws: { type: 'array', items: { type: 'string' } },
    anomalies: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'type', 'severity', 'detail'],
        properties: {
          kind: { type: 'string', enum: ['ISSUE', 'MISALIGNMENT'] },
          type: { type: 'string' },
          severity: { type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW'] },
          detail: { type: 'string' },
        },
      },
    },
  },
} as const;

/**
 * Keep this system prompt byte-identical across all symbol calls
 * so llama.cpp / Ollama / vLLM reuse the KV prefix cache.
 */
export const DISTILL_SYSTEM_PROMPT = `You are a TypeScript static-to-pseudocode compiler.
Respond ONLY with valid JSON matching the required schema.

Rules:
1. "intent": 1 concise sentence stating what the code actually does.
2. "pseudocode": 1 to 10 numbered steps capturing control flow, state mutations, and I/O.
   Use keywords: CALL, RETURN, THROW, IF, LOOP, MUTATE, IO.
3. "side_effects": list state mutations or external I/O (e.g., "IO:FS", "IO:DB", "MUTATE:param"). Empty array if pure.
4. "throws": error types explicitly thrown or propagated.
5. "anomalies": ONLY report concrete, verifiable bugs or misalignments:
   - kind "MISALIGNMENT": function name contradicts behavior, JSDoc contradicts code, or hidden state mutation occurs.
   - kind "ISSUE": silent catch block swallowing errors, unreachable branch, or broken return contract.
   Leave "anomalies" as [] when the function is clean.`;

export const buildDistillUserPrompt = (input: DistillSymbolInput): string => {
  const { symbol, sourceCode, jsDoc, callees } = input;

  const calleeBlock =
    callees.length === 0
      ? 'None'
      : callees
          .map(
            (c) =>
              `- ${c.qualifiedName}: ${c.intent}${
                c.sideEffects.length > 0 ? ` [effects: ${c.sideEffects.join(', ')}]` : ''
              }`
          )
          .join('\n');

  const trimmedCode =
    sourceCode.length > 6000
      ? `${sourceCode.slice(0, 6000)}\n// ... [truncated]`
      : sourceCode;

  return [
    `Symbol: ${symbol.qualifiedName} (${symbol.filePath})`,
    `Signature: ${symbol.signature}`,
    `JSDoc: ${jsDoc || 'None'}`,
    `Callee Summaries:\n${calleeBlock}`,
    `Source Code:\n\`\`\`ts\n${trimmedCode}\n\`\`\``,
  ].join('\n\n');
};

/**
 * Strips `<think>...</think>` blocks and markdown code fences before Zod parsing.
 */
export const parseDistillResponse = (rawText: string): SemanticSummary => {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const unfenced = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonStart = unfenced.indexOf('{');
  const jsonEnd = unfenced.lastIndexOf('}');
  const candidate =
    jsonStart >= 0 && jsonEnd > jsonStart
      ? unfenced.slice(jsonStart, jsonEnd + 1)
      : unfenced;

  const parsed = SemanticOutputSchema.parse(JSON.parse(candidate));
  return {
    intent: parsed.intent,
    pseudocode: parsed.pseudocode,
    sideEffects: parsed.side_effects,
    throws: parsed.throws,
    ...(parsed.anomalies.length > 0 ? { anomalies: parsed.anomalies } : {}),
  };
};