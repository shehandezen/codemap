import type { FindingCategory } from '../ir.js';
import type { CodebaseSnapshot } from '../../ports/store.port.js';

export interface AuditSummary {
  readonly totals: {
    readonly files: number;
    readonly symbols: number;
    readonly edges: number;
    readonly findings: number;
  };
  readonly byCategory: Readonly<Record<string, number>>;
  readonly findings: CodebaseSnapshot['findings'];
}

export const buildAuditSummary = (snapshot: CodebaseSnapshot): AuditSummary => {
  const byCategory: Record<string, number> = {};
  for (const f of snapshot.findings) {
    byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
  }

  return {
    totals: {
      files: snapshot.files.length,
      symbols: snapshot.symbols.length,
      edges: snapshot.edges.length,
      findings: snapshot.findings.length,
    },
    byCategory,
    findings: snapshot.findings,
  };
};

export const formatAuditText = (summary: AuditSummary): string => {
  const lines: string[] = [
    '=== CodeMap Static Audit ===',
    `Files: ${summary.totals.files} | Symbols: ${summary.totals.symbols} | Edges: ${summary.totals.edges} | Findings: ${summary.totals.findings}`,
    '',
  ];

  const categories: FindingCategory[] = [
    'CIRCULAR_DEP',
    'ABANDONED',
    'TEST_ONLY_CODE',
    'DEAD_CODE',
    'ISSUE',
    'MISALIGNMENT',
    'SEMANTIC_CLONE',
    'ARCH_VIOLATION'
  ];

  for (const cat of categories) {
    const count = summary.byCategory[cat] ?? 0;
    if (count === 0) continue;
    lines.push(`[${cat}] (${count})`);
    for (const f of summary.findings.filter((x) => x.category === cat).slice(0, 20)) {
      lines.push(`  - (${f.severity}) ${f.title} :: ${f.detail}`);
    }
    if (count > 20) {
      lines.push(`  ... and ${count - 20} more`);
    }
    lines.push('');
  }

  return lines.join('\n');
};