import { z } from 'zod';
import type { CodeEdge, EdgeType, Finding } from '../ir.js';
import { matchSimpleGlob } from '../glob.js';

export const BoundaryRuleSchema = z.object({
  name: z.string().min(1),
  from: z.string().min(1),
  disallow: z.array(z.string().min(1)).min(1),
  edgeTypes: z
    .array(
      z.enum([
        'IMPORTS_RUNTIME',
        'IMPORTS_TYPE',
        'CALLS',
        'REFERENCES',
        'EXTENDS',
        'IMPLEMENTS',
      ])
    )
    .default(['IMPORTS_RUNTIME', 'CALLS', 'REFERENCES']),
  severity: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('HIGH'),
});

export const BoundaryRulesFileSchema = z.object({
  rules: z.array(BoundaryRuleSchema),
});

export type BoundaryRule = z.infer<typeof BoundaryRuleSchema>;

const extractFilePath = (nodeId: string): string | null => {
  if (nodeId.startsWith('file:')) return nodeId.slice(5);
  const hashIdx = nodeId.indexOf('#');
  if (hashIdx > 0) return nodeId.slice(0, hashIdx);
  return null;
};

export const checkBoundaryRules = (
  edges: readonly CodeEdge[],
  rules: readonly BoundaryRule[]
): readonly Finding[] => {
  if (rules.length === 0) return [];

  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const edge of edges) {
    const srcFile = extractFilePath(edge.sourceId);
    const tgtFile = extractFilePath(edge.targetId);
    if (!srcFile || !tgtFile || srcFile === tgtFile) continue;

    for (const rule of rules) {
      if (!rule.edgeTypes.includes(edge.edgeType as BoundaryRule['edgeTypes'][number])) {
        continue;
      }
      if (!matchSimpleGlob(srcFile, rule.from)) continue;
      const violatedPattern = rule.disallow.find((pat) => matchSimpleGlob(tgtFile, pat));
      if (!violatedPattern) continue;

      const dedupeKey = `${rule.name}|${srcFile}|${tgtFile}|${edge.edgeType}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      findings.push({
        id: `arch:${rule.name}:${srcFile}->${tgtFile}:${edge.edgeType}`,
        targetId: edge.sourceId,
        category: 'ARCH_VIOLATION',
        severity: rule.severity,
        title: `Boundary violation [${rule.name}]: ${srcFile} -> ${tgtFile}`,
        detail: `${edge.sourceId} has ${edge.edgeType} edge to ${edge.targetId}, violating rule "${rule.name}" (disallowed pattern: ${violatedPattern}).`,
        source: 'STATIC',
      });
    }
  }

  return findings;
};