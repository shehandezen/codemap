import { type CodeEdge, type CodeFile, type CodeSymbol, type Finding, makeFileNodeId } from '../ir.js';
import type { CodebaseSnapshot } from '../../ports/store.port.js';

const TYPE_LEVEL_KINDS: ReadonlySet<CodeSymbol['kind']> = new Set([
  'interface',
  'type',
  'enum',
]);

const formatAge = (lastCommitAt: number | null, nowSec: number): string => {
  if (lastCommitAt === null) return 'unknown';
  const days = Math.max(0, Math.floor((nowSec - lastCommitAt) / 86_400));
  return `${days}d_ago`;
};

const groupBy = <T, K>(items: readonly T[], keyFn: (item: T) => K): Map<K, T[]> => {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = keyFn(item);
    let list = map.get(k);
    if (!list) {
      list = [];
      map.set(k, list);
    }
    list.push(item);
  }
  return map;
};

export const renderCodemapMarkdown = (
  snapshot: CodebaseSnapshot,
  nowEpochSec: number = Math.floor(Date.now() / 1000)
): string => {
  const symbolsByFile = groupBy(snapshot.symbols, (s) => s.filePath);
  const findingsByTarget = groupBy(snapshot.findings, (f) => f.targetId);
  const outEdges = groupBy(snapshot.edges, (e) => e.sourceId);
  const inEdges = groupBy(snapshot.edges, (e) => e.targetId);

  const lines: string[] = [
    '# CODEBASE REPRESENTATION MAP',
    `> Files: ${snapshot.files.length} | Symbols: ${snapshot.symbols.length} | Edges: ${snapshot.edges.length} | Findings: ${snapshot.findings.length}`,
    '',
  ];

  const sortedFiles = [...snapshot.files].sort((a, b) => a.path.localeCompare(b.path));

  for (const file of sortedFiles) {
    lines.push(renderModuleBlock(file, symbolsByFile, findingsByTarget, outEdges, inEdges, nowEpochSec));
  }

  return lines.join('\n');
};

export const renderModuleBlock = (
  file: CodeFile,
  symbolsByFile: Map<string, CodeSymbol[]>,
  findingsByTarget: Map<string, Finding[]>,
  outEdges: Map<string, CodeEdge[]>,
  inEdges: Map<string, CodeEdge[]>,
  nowEpochSec: number
): string => {
  const fileNodeId = makeFileNodeId(file.path);
  const role = file.isTestFile ? 'test' : file.isEntryPoint ? 'entry' : 'module';
  const status = file.abandonmentScore >= 65 ? 'ABANDONED' : 'active';
  const out: string[] = [
    `## MODULE: ${file.path} [role:${role}, status:${status}, abandon:${file.abandonmentScore}, edit:${formatAge(file.lastCommitAt, nowEpochSec)}, todos:${file.todoCount}]`,
  ];

  const fileOut = outEdges.get(fileNodeId) ?? [];
  const runtimeImports = fileOut
    .filter((e) => e.edgeType === 'IMPORTS_RUNTIME')
    .map((e) => e.targetId.replace(/^file:/, ''));
  const typeImports = fileOut
    .filter((e) => e.edgeType === 'IMPORTS_TYPE')
    .map((e) => e.targetId.replace(/^file:/, ''));

  if (runtimeImports.length > 0) {
    out.push(`  IMPORTS_RUNTIME: [${runtimeImports.join(', ')}]`);
  }
  if (typeImports.length > 0) {
    out.push(`  IMPORTS_TYPE: [${typeImports.join(', ')}]`);
  }

  for (const fd of findingsByTarget.get(fileNodeId) ?? []) {
    out.push(`  !FLAG [${fd.category}:${fd.severity}] ${fd.title}`);
  }

  const syms = [...(symbolsByFile.get(file.path) ?? [])].sort(
    (a, b) => a.locStart - b.locStart
  );

  for (const sym of syms) {
    const reachTag = TYPE_LEVEL_KINDS.has(sym.kind)
      ? 'type-level'
      : sym.isReachableProd
        ? 'prod'
        : sym.isReachableTest
          ? 'test-only'
          : 'unreached';
    const depTag = sym.isDeprecated ? ', DEPRECATED' : '';
    out.push(`  SYMBOL ${sym.qualifiedName} (${sym.kind}, L${sym.locStart}-${sym.locEnd}, ${reachTag}${depTag})`);
    out.push(`    #Sig: ${sym.signature}`);

    const calls = (outEdges.get(sym.id) ?? [])
      .filter(
        (e) =>
          e.edgeType === 'CALLS' ||
          e.edgeType === 'REFERENCES' ||
          e.edgeType === 'EXTENDS' ||
          e.edgeType === 'IMPLEMENTS'
      )
      .map((e) => `${e.edgeType}->${e.targetId}`);
    if (calls.length > 0) {
      out.push(`    #Edges: [${calls.join(', ')}]`);
    }

    const callers = (inEdges.get(sym.id) ?? [])
      .filter(
        (e) =>
          e.edgeType === 'CALLS' ||
          e.edgeType === 'REFERENCES' ||
          e.edgeType === 'HANDLES_ROUTE' ||
          e.edgeType === 'TESTS'
      )
      .map((e) => e.sourceId);
    if (callers.length > 0) {
      out.push(`    #CalledBy: [${callers.join(', ')}]`);
    }

    if (sym.semantic) {
      out.push(`    #Intent: ${sym.semantic.intent}`);
      if (sym.semantic.sideEffects.length > 0) {
        out.push(`    #SideEffects: [${sym.semantic.sideEffects.join(', ')}]`);
      }
      if (sym.semantic.pseudocode.length > 0) {
        out.push(`    #Pseudo:`);
        for (const step of sym.semantic.pseudocode) {
          out.push(`      ${step}`);
        }
      }
    }

    for (const fd of findingsByTarget.get(sym.id) ?? []) {
      out.push(`    #Flag [${fd.category}:${fd.severity}] ${fd.detail}`);
    }
  }

  out.push('');
  return out.join('\n');
};