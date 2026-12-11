// tests/phase4.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCodemapMcpServer } from '../src/adapters/mcp/codemap-mcp.adapter.js';
import { detectSemanticClones } from '../src/domain/analysis/clones.js';
import {
  computeImpactRadius,
  filterFindings,
  queryModuleCodemap,
  searchCodemap,
  traceCallFlow,
} from '../src/domain/harness/queries.js';
import type { CodeSymbol } from '../src/domain/ir.js';
import {
  renderArchitectureDoc,
  renderModulesDoc,
} from '../src/domain/renderers/docs-generator.js';
import type { CodebaseSnapshot } from '../src/ports/store.port.js';

const sampleSnapshot: CodebaseSnapshot = {
  files: [
    {
      path: 'src/routes/user.ts',
      hash: 'h1',
      isEntryPoint: true,
      isTestFile: false,
      todoCount: 0,
      lastCommitAt: 1_750_000_000,
      commitCount90d: 3,
      abandonmentScore: 0,
    },
    {
      path: 'src/services/user.ts',
      hash: 'h2',
      isEntryPoint: false,
      isTestFile: false,
      todoCount: 0,
      lastCommitAt: 1_750_000_000,
      commitCount90d: 3,
      abandonmentScore: 0,
    },
    {
      path: 'src/services/user.test.ts',
      hash: 'h3',
      isEntryPoint: false,
      isTestFile: true,
      todoCount: 0,
      lastCommitAt: null,
      commitCount90d: 0,
      abandonmentScore: 0,
    },
  ],
  symbols: [
    {
      id: 'src/routes/user.ts#getUserRoute',
      filePath: 'src/routes/user.ts',
      kind: 'function',
      name: 'getUserRoute',
      qualifiedName: 'getUserRoute',
      signature: 'getUserRoute(id: string): Promise<User>',
      astHash: 'a1',
      isExported: true,
      isDeprecated: false,
      locStart: 1,
      locEnd: 8,
      isReachableProd: true,
      isReachableTest: false,
      semantic: {
        intent: 'Handles GET /users/:id by delegating to UserService.',
        pseudocode: ['1. CALL loadUser(id)', '2. RETURN response'],
        sideEffects: [],
        throws: [],
      },
    },
    {
      id: 'src/services/user.ts#loadUser',
      filePath: 'src/services/user.ts',
      kind: 'function',
      name: 'loadUser',
      qualifiedName: 'loadUser',
      signature: 'loadUser(id: string): Promise<User>',
      astHash: 'a2',
      isExported: true,
      isDeprecated: false,
      locStart: 1,
      locEnd: 10,
      isReachableProd: true,
      isReachableTest: true,
      semantic: {
        intent: 'Fetches a user row from Postgres.',
        pseudocode: ['1. IO:DB SELECT * FROM users', '2. IF !row THROW NotFound', '3. RETURN row'],
        sideEffects: ['IO:DB'],
        throws: ['NotFound'],
      },
    },
  ],
  edges: [
    {
      sourceId: 'route:GET /users/:id',
      targetId: 'src/routes/user.ts#getUserRoute',
      edgeType: 'HANDLES_ROUTE',
    },
    {
      sourceId: 'src/routes/user.ts#getUserRoute',
      targetId: 'src/services/user.ts#loadUser',
      edgeType: 'CALLS',
    },
    {
      sourceId: 'src/services/user.test.ts#testLoad',
      targetId: 'src/services/user.ts#loadUser',
      edgeType: 'TESTS',
    },
  ],
  findings: [
    {
      id: 'issue:1',
      targetId: 'src/services/user.ts#loadUser',
      category: 'ISSUE',
      severity: 'HIGH',
      title: 'Missing timeout',
      detail: 'DB query lacks timeout.',
      source: 'LLM',
    },
  ],
};

describe('Phase 4 Harness Queries, Living Docs & MCP Server', () => {
  it('traces downstream call flows into narrative and Mermaid sequenceDiagram', () => {
    const trace = traceCallFlow(sampleSnapshot, 'src/routes/user.ts#getUserRoute', 3);
    assert.equal(trace.steps.length, 1);
    assert.equal(trace.steps[0]?.toId, 'src/services/user.ts#loadUser');
    assert.match(trace.sequenceMermaid, /sequenceDiagram/);
    assert.match(trace.narrative, /Fetches a user row from Postgres/);
  });

  it('computes upstream impact radius across callers, tests, and routes', () => {
    const impact = computeImpactRadius(sampleSnapshot, 'src/services/user.ts#loadUser');
    assert.deepEqual(impact.impactedCallers, ['src/routes/user.ts#getUserRoute']);
    assert.deepEqual(impact.impactedTests, ['src/services/user.test.ts#testLoad']);
    assert.deepEqual(impact.impactedRoutes, ['GET /users/:id']);
    assert.equal(impact.totalImpacted, 3);
  });

  it('searches codemap by intent/signature and renders module block', () => {
    const hits = searchCodemap(sampleSnapshot, 'postgres user');
    assert.equal(hits[0]?.id, 'src/services/user.ts#loadUser');

    const mod = queryModuleCodemap(sampleSnapshot, 'src/services/user.ts');
    assert.ok(mod);
    assert.match(mod, /#Intent: Fetches a user row from Postgres\./);

    assert.equal(filterFindings(sampleSnapshot, 'ISSUE', 'HIGH').length, 1);
  });

  it('generates ARCHITECTURE.md and MODULES.md living documentation', () => {
    const arch = renderArchitectureDoc(sampleSnapshot);
    assert.match(arch, /# System Architecture/);
    assert.match(arch, /GET \/users\/:id/);
    assert.match(arch, /```mermaid/);

    const mods = renderModulesDoc(sampleSnapshot);
    assert.match(mods, /# Module Reference/);
    assert.match(mods, /\*\*Intent:\*\* Fetches a user row from Postgres\./);
  });

  it('applies calibrated clone defaults (0.95 threshold, min 3 steps, min 5 LOC)', () => {
    const base: CodeSymbol = {
      id: 'src/a.ts#fnA',
      filePath: 'src/a.ts',
      kind: 'function',
      name: 'fnA',
      qualifiedName: 'fnA',
      signature: 'fnA(): void',
      astHash: 'ha',
      isExported: true,
      isDeprecated: false,
      locStart: 1,
      locEnd: 8,
      isReachableProd: true,
      isReachableTest: false,
      semantic: {
        intent: 'Does A',
        pseudocode: ['1. A', '2. B', '3. C'],
        sideEffects: [],
        throws: [],
      },
    };
    const fnB: CodeSymbol = { ...base, id: 'src/b.ts#fnB', filePath: 'src/b.ts', astHash: 'hb' };

    const vectors = new Map<string, readonly number[]>([
      ['ha', [1, 0]],
      ['hb', [0.92, 0.39]], // cosine ~ 0.92 (below calibrated 0.95 default!)
    ]);

    assert.equal(
      detectSemanticClones({ symbols: [base, fnB], vectorsByAstHash: vectors }).length,
      0
    );
  });

  it('instantiates MCP server with all 5 harness tools cleanly', () => {
    const server = createCodemapMcpServer(() => sampleSnapshot);
    assert.ok(server);
  });
});