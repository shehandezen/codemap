import type { CodebaseSnapshot } from '../../ports/store.port.js';
import { traceCallFlow } from '../harness/queries.js';
import type { CodeSymbol } from '../ir.js';
import { buildAuditSummary } from './audit-report.js';
import { renderArchitectureMermaid } from './mermaid.js';

export const renderArchitectureDoc = (snapshot: CodebaseSnapshot): string => {
  const summary = buildAuditSummary(snapshot);
  const mermaidArch = renderArchitectureMermaid(snapshot).trim();

  const routes = snapshot.edges.filter((e) => e.edgeType === 'HANDLES_ROUTE');
  const entryFiles = snapshot.files.filter((f) => f.isEntryPoint && !f.isTestFile);

  // Pick up to 5 critical entry symbols for sequence diagrams
  const entryFileNodeIds = new Set(entryFiles.map((ef) => `file:${ef.path}`));
  const topLevelEntryTargets = snapshot.edges
    .filter((e) => e.edgeType === 'CALLS' && entryFileNodeIds.has(e.sourceId))
    .map((e) => e.targetId);

  const flowRoots: string[] = [
    ...new Set([
      ...routes.map((r) => r.targetId),
      ...topLevelEntryTargets,
      ...snapshot.symbols
        .filter(
          (s) =>
            s.isExported &&
            (s.kind === 'function' || s.kind === 'method') &&
            entryFiles.some((ef) => ef.path === s.filePath)
        )
        .map((s) => s.id),
    ]),
  ].slice(0, 5);

  const lines: string[] = [
    '# System Architecture',
    '',
    `Generated from CodeMap IR — **${summary.totals.files} files**, **${summary.totals.symbols} symbols**, **${summary.totals.edges} edges**, **${summary.totals.findings} findings**.`,
    '',
    '## Module Dependency Graph',
    '```mermaid',
    mermaidArch,
    '```',
    '',
    '## Entry Points & Routes',
  ];

  if (routes.length === 0 && entryFiles.length === 0) {
    lines.push('_No entry points or routes detected._', '');
  } else {
    for (const r of routes) {
      lines.push(`- \`${r.sourceId.replace(/^route:/, '')}\` -> \`${r.targetId}\``);
    }
    for (const ef of entryFiles) {
      lines.push(`- Entry file: \`${ef.path}\``);
    }
    lines.push('');
  }

  if (flowRoots.length > 0) {
    lines.push('## Key Execution Flows', '');
    for (const rootId of flowRoots) {
      const trace = traceCallFlow(snapshot, rootId, 3);
      if (trace.steps.length === 0) continue;
      lines.push(`### Flow: \`${rootId}\``);
      lines.push('```mermaid', trace.sequenceMermaid, '```', '');
    }
  }

  lines.push('## Health & Findings Overview', '');
  if (snapshot.findings.length === 0) {
    lines.push('No issues, dead code, cycles, or boundary violations detected.');
  } else {
    for (const [cat, count] of Object.entries(summary.byCategory)) {
      lines.push(`- **${cat}**: ${count}`);
    }
    lines.push('');
    for (const f of snapshot.findings.slice(0, 25)) {
      lines.push(`- **[${f.category}:${f.severity}]** ${f.title} — ${f.detail}`);
    }
  }

  return lines.join('\n') + '\n';
};

export const renderModulesDoc = (snapshot: CodebaseSnapshot): string => {
  const symByFile = new Map<string, CodeSymbol[]>();
  for (const s of snapshot.symbols) {
    const arr = symByFile.get(s.filePath) ?? [];
    arr.push(s);
    symByFile.set(s.filePath, arr);
  }

  const lines: string[] = ['# Module Reference', ''];

  const nonTestFiles = [...snapshot.files]
    .filter((f) => !f.isTestFile)
    .sort((a, b) => a.path.localeCompare(b.path));

  for (const file of nonTestFiles) {
    lines.push(`## \`${file.path}\``);
    const syms = (symByFile.get(file.path) ?? []).sort((a, b) => a.locStart - b.locStart);
    if (syms.length === 0) {
      lines.push('_No top-level symbols._', '');
      continue;
    }

    for (const sym of syms) {
      const badge = sym.isDeprecated ? ' *(deprecated)*' : '';
      lines.push(`### \`${sym.qualifiedName}\` (${sym.kind})${badge}`);
      lines.push('```ts', sym.signature, '```');
      if (sym.semantic) {
        lines.push(`**Intent:** ${sym.semantic.intent}`);
        if (sym.semantic.sideEffects.length > 0) {
          lines.push(`**Side Effects:** \`${sym.semantic.sideEffects.join(', ')}\``);
        }
        if (sym.semantic.pseudocode.length > 0) {
          lines.push('', '**Algorithm:**');
          for (const step of sym.semantic.pseudocode) {
            lines.push(`- ${step}`);
          }
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n') + '\n';
};