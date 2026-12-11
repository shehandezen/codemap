// tests/analysis.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeAbandonment } from '../src/domain/analysis/abandonment.js';
import {
  detectCircularDependencies,
  topologicalOrderLeavesFirst,
} from '../src/domain/analysis/cycles.js';
import { analyzeReachability } from '../src/domain/analysis/reachability.js';
import {
  type CodeEdge,
  type CodeFile,
  type CodeSymbol,
  makeFileNodeId,
} from '../src/domain/ir.js';

const makeFile = (overrides: Partial<CodeFile> & { path: string }): CodeFile => ({
  hash: 'h',
  isEntryPoint: false,
  isTestFile: false,
  todoCount: 0,
  lastCommitAt: null,
  commitCount90d: 0,
  abandonmentScore: 0,
  ...overrides,
});

const makeSymbol = (
  overrides: Partial<CodeSymbol> & { id: string; filePath: string; name: string }
): CodeSymbol => ({
  kind: 'function',
  qualifiedName: overrides.name,
  signature: `${overrides.name}(): void`,
  astHash: 'ast',
  isExported: true,
  isDeprecated: false,
  locStart: 1,
  locEnd: 5,
  isReachableProd: false,
  isReachableTest: false,
  semantic: null,
  ...overrides,
});

describe('Domain Analysis Engine', () => {
  it('detects prod-reachable, test-only orphaned, and dead runtime symbols', () => {
    const files: CodeFile[] = [
      makeFile({ path: 'src/main.ts', isEntryPoint: true }),
      makeFile({ path: 'src/lib.ts' }),
      makeFile({ path: 'src/lib.test.ts', isTestFile: true }),
    ];

    const symbols: CodeSymbol[] = [
      makeSymbol({ id: 'src/main.ts#start', filePath: 'src/main.ts', name: 'start' }),
      makeSymbol({ id: 'src/lib.ts#usedInProd', filePath: 'src/lib.ts', name: 'usedInProd' }),
      makeSymbol({ id: 'src/lib.ts#onlyInTest', filePath: 'src/lib.ts', name: 'onlyInTest' }),
      makeSymbol({ id: 'src/lib.ts#neverCalled', filePath: 'src/lib.ts', name: 'neverCalled' }),
      makeSymbol({
        id: 'src/lib.ts#UnusedType',
        filePath: 'src/lib.ts',
        name: 'UnusedType',
        kind: 'type',
      }),
      makeSymbol({ id: 'src/lib.test.ts#spec', filePath: 'src/lib.test.ts', name: 'spec' }),
    ];

    const edges: CodeEdge[] = [
      { sourceId: 'src/main.ts#start', targetId: 'src/lib.ts#usedInProd', edgeType: 'CALLS' },
      { sourceId: 'src/lib.test.ts#spec', targetId: 'src/lib.ts#onlyInTest', edgeType: 'TESTS' },
    ];

    const res = analyzeReachability({ files, symbols, edges });
    const byId = new Map(res.symbols.map((s) => [s.id, s]));

    assert.equal(byId.get('src/lib.ts#usedInProd')?.isReachableProd, true);
    assert.equal(byId.get('src/lib.ts#onlyInTest')?.isReachableProd, false);
    assert.equal(byId.get('src/lib.ts#onlyInTest')?.isReachableTest, true);
    assert.equal(byId.get('src/lib.ts#neverCalled')?.isReachableProd, false);
    assert.equal(byId.get('src/lib.ts#neverCalled')?.isReachableTest, false);

    assert.ok(
      res.findings.some(
        (f) => f.category === 'DEAD_CODE' && f.targetId === 'src/lib.ts#neverCalled'
      )
    );
    assert.ok(
      res.findings.some(
        (f) => f.category === 'TEST_ONLY_CODE' && f.targetId === 'src/lib.ts#onlyInTest'
      )
    );
    // Pure type symbols should not raise false DEAD_CODE findings
    assert.equal(
      res.findings.some((f) => f.targetId === 'src/lib.ts#UnusedType'),
      false
    );
  });

  it('detects runtime circular imports while ignoring type-only import cycles', () => {
    const fileNodes = [
      makeFileNodeId('src/a.ts'),
      makeFileNodeId('src/b.ts'),
      makeFileNodeId('src/x.ts'),
      makeFileNodeId('src/y.ts'),
    ];

    const edges: CodeEdge[] = [
      // Runtime cycle: a <-> b
      { sourceId: 'file:src/a.ts', targetId: 'file:src/b.ts', edgeType: 'IMPORTS_RUNTIME' },
      { sourceId: 'file:src/b.ts', targetId: 'file:src/a.ts', edgeType: 'IMPORTS_RUNTIME' },
      // Type-only cycle: x <-> y (must NOT trigger CIRCULAR_DEP)
      { sourceId: 'file:src/x.ts', targetId: 'file:src/y.ts', edgeType: 'IMPORTS_RUNTIME' },
      { sourceId: 'file:src/y.ts', targetId: 'file:src/x.ts', edgeType: 'IMPORTS_TYPE' },
    ];

    const findings = detectCircularDependencies(fileNodes, edges);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.category, 'CIRCULAR_DEP');
    assert.match(findings[0]?.detail ?? '', /src\/a\.ts <-> src\/b\.ts/);
  });

  it('orders call graph leaves-first for Phase 2 topological LLM distillation', () => {
    const symbolIds = ['entry', 'mid', 'leaf'];
    const edges: CodeEdge[] = [
      { sourceId: 'entry', targetId: 'mid', edgeType: 'CALLS' },
      { sourceId: 'mid', targetId: 'leaf', edgeType: 'CALLS' },
    ];

    const order = topologicalOrderLeavesFirst(symbolIds, edges);
    assert.deepEqual(order, ['leaf', 'mid', 'entry']);
  });

  it('scores old, unreachable, high-TODO modules as abandoned', () => {
    const now = 1_750_000_000;
    const oneYearAgo = now - 365 * 86400;

    const files: CodeFile[] = [
      makeFile({
        path: 'src/legacy/old.ts',
        lastCommitAt: oneYearAgo,
        todoCount: 3,
      }),
      makeFile({
        path: 'src/active/now.ts',
        lastCommitAt: now - 2 * 86400,
        todoCount: 0,
      }),
    ];

    const symbols: CodeSymbol[] = [
      makeSymbol({
        id: 'src/legacy/old.ts#deadFn',
        filePath: 'src/legacy/old.ts',
        name: 'deadFn',
        isDeprecated: true,
        isReachableProd: false,
        isReachableTest: false,
      }),
      makeSymbol({
        id: 'src/active/now.ts#liveFn',
        filePath: 'src/active/now.ts',
        name: 'liveFn',
        isReachableProd: true,
      }),
    ];

    const res = analyzeAbandonment({ files, symbols, nowEpochSec: now });
    const oldFile = res.files.find((f) => f.path === 'src/legacy/old.ts');
    const activeFile = res.files.find((f) => f.path === 'src/active/now.ts');

    assert.equal(oldFile?.abandonmentScore, 100); // 40 age + 40 dead + 20 rot
    assert.equal(activeFile?.abandonmentScore, 0);
    assert.equal(res.findings.length, 1);
    assert.equal(res.findings[0]?.category, 'ABANDONED');
  });
});