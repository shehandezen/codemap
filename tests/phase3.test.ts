// tests/phase3.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { extractTsMorph } from '../src/adapters/extractor/ts-morph.adapter.js';
import { createSqliteStore } from '../src/adapters/storage/sqlite.adapter.js';
import { checkBoundaryRules } from '../src/domain/analysis/boundaries.js';
import {
  cosineSimilarity,
  detectSemanticClones,
} from '../src/domain/analysis/clones.js';
import { defaultConfig } from '../src/domain/config.js';
import { parseSpecAuditResponse } from '../src/domain/distill/spec-audit.js';
import type { CodeEdge, CodeSymbol } from '../src/domain/ir.js';
import { createIndexPipeline } from '../src/pipeline/index-codebase.js';

describe('Phase 3 Global Alignment, Boundaries & Semantic Clones', () => {
  const tempDirs: string[] = [];

  after(() => {
    for (const d of tempDirs) fs.rmSync(d, { recursive: true, force: true });
  });

  it('enforces architecture boundary rules while permitting type-only port imports', () => {
    const edges: CodeEdge[] = [
      // Permitted: domain imports types from ports
      {
        sourceId: 'file:src/domain/logic.ts',
        targetId: 'file:src/ports/store.port.ts',
        edgeType: 'IMPORTS_TYPE',
      },
      // Violation: domain runtime-imports an adapter
      {
        sourceId: 'file:src/domain/logic.ts',
        targetId: 'file:src/adapters/sqlite.ts',
        edgeType: 'IMPORTS_RUNTIME',
      },
    ];

    const findings = checkBoundaryRules(edges, [
      {
        name: 'Domain purity',
        from: 'src/domain/**',
        disallow: ['src/adapters/**', 'src/ports/**'],
        edgeTypes: ['IMPORTS_RUNTIME', 'CALLS'],
        severity: 'HIGH',
      },
    ]);

    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.category, 'ARCH_VIOLATION');
    assert.match(findings[0]?.title ?? '', /src\/domain\/logic\.ts -> src\/adapters\/sqlite\.ts/);
  });

  it('detects semantic clones via cosine similarity while skipping trivial functions', () => {
    assert.ok(Math.abs(cosineSimilarity([1, 0], [1, 0]) - 1) < 1e-6);

    const symA: CodeSymbol = {
      id: 'src/a.ts#calcTaxA',
      filePath: 'src/a.ts',
      kind: 'function',
      name: 'calcTaxA',
      qualifiedName: 'calcTaxA',
      signature: 'calcTaxA(amount: number): number',
      astHash: 'hashA',
      isExported: true,
      isDeprecated: false,
      locStart: 1,
      locEnd: 6,
      isReachableProd: true,
      isReachableTest: false,
      semantic: {
        intent: 'Calculates sales tax.',
        pseudocode: [
          '1. IF amount <= 0 THROW Err',
          '2. MUTATE rate = 0.15',
          '3. RETURN amount * rate',
        ],
        sideEffects: [],
        throws: ['Err'],
      },
    };

    const symB: CodeSymbol = {
      ...symA,
      id: 'src/b.ts#computeVat',
      filePath: 'src/b.ts',
      name: 'computeVat',
      qualifiedName: 'computeVat',
      astHash: 'hashB',
    };

    const symUnrelated: CodeSymbol = {
      ...symA,
      id: 'src/c.ts#logMsg',
      filePath: 'src/c.ts',
      name: 'logMsg',
      qualifiedName: 'logMsg',
      astHash: 'hashC',
    };

    const vectors = new Map<string, readonly number[]>([
      ['hashA', [0.9, 0.1, 0.0]],
      ['hashB', [0.89, 0.11, 0.0]],
      ['hashC', [0.0, 0.1, 0.99]],
    ]);

    const findings = detectSemanticClones({
      symbols: [symA, symB, symUnrelated],
      vectorsByAstHash: vectors,
      threshold: 0.95,
    });

    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.category, 'SEMANTIC_CLONE');
    assert.match(findings[0]?.title ?? '', /calcTaxA <-> computeVat/);
  });

  it('parses spec-audit JSON responses cleanly', () => {
    const raw = `\`\`\`json
    {
      "misalignments": [
        {
          "kind": "MISSING_IMPLEMENTATION",
          "severity": "HIGH",
          "target_id": "spec:README.md",
          "title": "Export CSV command documented but not implemented",
          "detail": "README lists 'codemap export --csv', which has no handler in src/cli/main.ts."
        }
      ]
    }
    \`\`\``;
    const items = parseSpecAuditResponse(raw);
    assert.equal(items.length, 1);
    assert.equal(items[0]?.kind, 'MISSING_IMPLEMENTATION');
  });

  it('runs Phase 3 boundary, clone embedding cache, and spec audit inside index pipeline', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-phase3-'));
    tempDirs.push(root);

    const write = (rel: string, content: string) => {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf8');
    };

    write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true },
        include: ['src/**/*'],
      })
    );
    write('README.md', '# App\nSupports login and billing.');
    write(
      'codemap.rules.json',
      JSON.stringify({
        rules: [
          {
            name: 'Domain cannot import Infra',
            from: 'src/domain/**',
            disallow: ['src/infra/**'],
          },
        ],
      })
    );
    write('src/infra/db.ts', `export function queryUser(id: string) { return id; }`);
    write(
      'src/domain/user.ts',
      [
        `import { queryUser } from '../infra/db.js';`,
        `export function loadUser(id: string) {`,
        `  const normalized = id.trim();`,
        `  if (!normalized) throw new Error('missing');`,
        `  return queryUser(normalized);`,
        `}`,
        `export function fetchAccount(id: string) {`,
        `  const normalized = id.trim();`,
        `  if (!normalized) throw new Error('missing');`,
        `  return queryUser(normalized);`,
        `}`,
      ].join('\n')
    );
    write(
      'src/index.ts',
      `import { loadUser, fetchAccount } from './domain/user.js';\nexport function main() { return loadUser('1') + fetchAccount('2'); }`
    );

    let embedCallCount = 0;
    const runIndex = createIndexPipeline({
      extractor: extractTsMorph,
      collectGit: async () => new Map(),
      createStore: createSqliteStore,
      embedModelName: 'mock-embed',
      embedder: async (items) => {
        embedCallCount += items.length;
        const map = new Map<string, readonly number[]>();
        for (const item of items) {
          // Make loadUser and fetchAccount share identical vectors
          const isUserPair =
            item.text.includes('loadUser') || item.text.includes('fetchAccount');
          map.set(item.key, isUserPair ? [1, 0, 0] : [0, 1, 0]);
        }
        return map;
      },
      specPaths: ['README.md'],
      specAuditor: async () => [
        {
          kind: 'MISSING_IMPLEMENTATION',
          severity: 'MEDIUM',
          targetId: 'spec:README.md',
          title: 'Billing documented but missing',
          detail: 'README mentions billing, no billing module exists.',
        },
      ],
    });

    const state1 = await runIndex(defaultConfig(root));
    assert.ok(state1.findings.some((f) => f.category === 'ARCH_VIOLATION'));
    assert.ok(state1.findings.some((f) => f.category === 'SEMANTIC_CLONE'));
    assert.ok(state1.findings.some((f) => f.category === 'MISALIGNMENT'));
    assert.ok(embedCallCount > 0);

    // Second run must hit SQLite embedding cache (0 fresh embed calls!)
    embedCallCount = 0;
    await runIndex(defaultConfig(root));
    assert.equal(embedCallCount, 0);
  });
});