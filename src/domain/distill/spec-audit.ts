import { z } from 'zod';
import type { SpecAuditInput, SpecMisalignment } from '../../ports/spec-auditor.port.js';

export const SpecAuditOutputSchema = z.object({
  misalignments: z.array(
    z.object({
      kind: z.enum([
        'DOC_DRIFT',
        'MISSING_IMPLEMENTATION',
        'UNDOCUMENTED_FEATURE',
        'ARCH_MISMATCH',
      ]),
      severity: z.enum(['HIGH', 'MEDIUM', 'LOW']),
      target_id: z.string().min(1),
      title: z.string().min(1),
      detail: z.string().min(1),
    })
  ),
});

export const SPEC_AUDIT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['misalignments'],
  properties: {
    misalignments: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'severity', 'target_id', 'title', 'detail'],
        properties: {
          kind: {
            type: 'string',
            enum: [
              'DOC_DRIFT',
              'MISSING_IMPLEMENTATION',
              'UNDOCUMENTED_FEATURE',
              'ARCH_MISMATCH',
            ],
          },
          severity: { type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW'] },
          target_id: { type: 'string' },
          title: { type: 'string' },
          detail: { type: 'string' },
        },
      },
    },
  },
} as const;

export const SPEC_AUDIT_SYSTEM_PROMPT = `You are a Principal Software Architect auditing alignment between a specification/README and an implemented codebase map.
Respond ONLY with valid JSON matching the schema.

Check for:
1. DOC_DRIFT: Spec/README claims behavior, CLI flags, APIs, or rules that contradict the implemented signatures/pseudocode.
2. MISSING_IMPLEMENTATION: Spec/README describes a feature that is absent or stubbed in the codebase map.
3. UNDOCUMENTED_FEATURE: Major public commands, endpoints, or modules exist in the map with zero mention in the spec/README.
4. ARCH_MISMATCH: Described architecture/layering contradicts actual IMPORTS/CALLS edges.

In "target_id", use the exact module path or symbol ID from the CodeMap (e.g. "src/cli/main.ts#run" or "file:src/cli/main.ts"), or "spec:<specName>".
Only report concrete, verifiable discrepancies. Return {"misalignments": []} if aligned.`;

export const buildSpecAuditUserPrompt = (input: SpecAuditInput): string => {
  const maxCodemap = 120_000;
  const codemapText =
    input.codemapMarkdown.length > maxCodemap
      ? `${input.codemapMarkdown.slice(0, maxCodemap)}\n// ... [truncated]`
      : input.codemapMarkdown;

  return [
    `Specification Document (${input.specName}):\n\`\`\`markdown\n${input.specContent}\n\`\`\``,
    `Compressed Codebase Map:\n\`\`\`markdown\n${codemapText}\n\`\`\``,
  ].join('\n\n');
};

export const parseSpecAuditResponse = (
  rawText: string
): readonly SpecMisalignment[] => {
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const jsonText = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;

  const parsed = SpecAuditOutputSchema.parse(JSON.parse(jsonText));
  return parsed.misalignments.map((m) => ({
    kind: m.kind,
    severity: m.severity,
    targetId: m.target_id,
    title: m.title,
    detail: m.detail,
  }));
};