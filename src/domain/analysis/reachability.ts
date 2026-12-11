import {
  type CodeEdge,
  type CodeFile,
  type CodeSymbol,
  type EdgeType,
  type Finding,
  makeFileNodeId,
} from '../ir.js';
import { buildGraph, getOutNeighbors } from './graph-builder.js';

export interface ReachabilityInput {
  readonly files: readonly CodeFile[];
  readonly symbols: readonly CodeSymbol[];
  readonly edges: readonly CodeEdge[];
  /** When true, exported symbols in entry-point files or barrel entry files act as roots */
  readonly includeExportedInEntryFiles?: boolean;
}

export interface ReachabilityResult {
  readonly symbols: readonly CodeSymbol[];
  readonly findings: readonly Finding[];
}

const PROD_TRAVERSAL_EDGES: ReadonlySet<EdgeType> = new Set([
  'CALLS',
  'REFERENCES',
  'EXTENDS',
  'IMPLEMENTS',
  'HANDLES_ROUTE',
]);

const TEST_TRAVERSAL_EDGES: ReadonlySet<EdgeType> = new Set([
  'CALLS',
  'REFERENCES',
  'EXTENDS',
  'IMPLEMENTS',
  'TESTS',
]);

const RUNTIME_SYMBOL_KINDS: ReadonlySet<CodeSymbol['kind']> = new Set([
  'function',
  'method',
  'class',
  'variable',
  'route',
]);

const runBfs = (
  roots: readonly string[],
  graph: ReturnType<typeof buildGraph>
): ReadonlySet<string> => {
  const visited = new Set<string>();
  const queue: string[] = [];

  for (const root of roots) {
    if (!visited.has(root)) {
      visited.add(root);
      queue.push(root);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    if (current === undefined) break;

    for (const next of getOutNeighbors(graph, current)) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return visited;
};

export const analyzeReachability = (
  input: ReachabilityInput
): ReachabilityResult => {
  const { files, symbols, edges, includeExportedInEntryFiles = true } = input;

  const fileMap = new Map(files.map((f) => [f.path, f]));
  const allNodeIds = [
    ...files.map((f) => makeFileNodeId(f.path)),
    ...symbols.map((s) => s.id),
  ];

  // 1. Collect Production Roots
  const prodRoots: string[] = [];
  for (const f of files) {
    if (f.isEntryPoint && !f.isTestFile) {
      // Top-level calls in entry files have sourceId = `file:<path>`
      prodRoots.push(makeFileNodeId(f.path));
    }
  }
  for (const sym of symbols) {
    const file = fileMap.get(sym.filePath);
    if (
      includeExportedInEntryFiles &&
      file?.isEntryPoint &&
      !file.isTestFile &&
      sym.isExported
    ) {
      prodRoots.push(sym.id);
    }
  }
  for (const edge of edges) {
    if (edge.edgeType === 'HANDLES_ROUTE') {
      prodRoots.push(edge.targetId);
    }
  }

  // 2. Collect Test Roots
  const testRoots: string[] = [];
  for (const f of files) {
    if (f.isTestFile) {
      testRoots.push(makeFileNodeId(f.path));
    }
  }
  for (const sym of symbols) {
    if (fileMap.get(sym.filePath)?.isTestFile) {
      testRoots.push(sym.id);
    }
  }

  // 3. Run Two-Pass BFS
  const prodGraph = buildGraph(allNodeIds, edges, PROD_TRAVERSAL_EDGES);
  const testGraph = buildGraph(allNodeIds, edges, TEST_TRAVERSAL_EDGES);

  const reachableProd = runBfs(prodRoots, prodGraph);
  const reachableTest = runBfs(testRoots, testGraph);

  // 4. Update Symbols & Emit Dead / Test-Only Findings
  const findings: Finding[] = [];
  const updatedSymbols: CodeSymbol[] = symbols.map((sym) => {
    const inTestFile = fileMap.get(sym.filePath)?.isTestFile ?? false;
    const isProd = reachableProd.has(sym.id);
    const isTest = reachableTest.has(sym.id);

    if (!inTestFile && RUNTIME_SYMBOL_KINDS.has(sym.kind)) {
      if (!isProd && !isTest) {
        findings.push({
          id: `dead:${sym.id}`,
          targetId: sym.id,
          category: 'DEAD_CODE',
          severity: sym.isExported ? 'MEDIUM' : 'LOW',
          title: `Unreachable ${sym.kind}: ${sym.qualifiedName}`,
          detail: `${sym.id} is not reachable from any production entry point, route handler, or test.`,
          source: 'STATIC',
        });
      } else if (!isProd && isTest) {
        findings.push({
          id: `test-only:${sym.id}`,
          targetId: sym.id,
          category: 'TEST_ONLY_CODE',
          severity: 'MEDIUM',
          title: `Test-only orphaned ${sym.kind}: ${sym.qualifiedName}`,
          detail: `${sym.id} is referenced only by test files and unreachable from production entry points.`,
          source: 'STATIC',
        });
      }
    }

    return {
      ...sym,
      isReachableProd: isProd,
      isReachableTest: isTest,
    };
  });

  return { symbols: updatedSymbols, findings };
};