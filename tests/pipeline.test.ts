// tests/pipeline.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { extractTsMorph } from '../src/adapters/extractor/ts-morph.adapter.js';
import { parseGitLogOutput } from '../src/adapters/git/git-cli.adapter.js';
import { createSqliteStore } from '../src/adapters/storage/sqlite.adapter.js';
import { defaultConfig } from '../src/domain/config.js';
import { renderCodemapMarkdown } from '../src/domain/renderers/codemap-md.js';
import { createIndexPipeline } from '../src/pipeline/index-codebase.js';

describe('Phase 1 Adapters & Full Pipeline', () => {
  const tempDirs: string[] = [];

  after(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parses git log timestamps and 90-day commit counts accurately', () => {
    const now = 1_750_000_000;
    const recent = now - 5 * 86_400;
    const old = now - 200 * 86_400;

    const stdout = [
      `__COMMIT__${recent}`,
      'src/active.ts',
      `__COMMIT__${recent - 100}`,
      'src/active.ts',
      `__COMMIT__${old}`,
      'src/stale.ts',
    ].join('\n');

    const map = parseGitLogOutput(stdout, now);
    assert.equal(map.get('src/active.ts')?.lastCommitAt, recent);
    assert.equal(map.get('src/active.ts')?.commitCount90d, 2);
    assert.equal(map.get('src/stale.ts')?.lastCommitAt, old);
    assert.equal(map.get('src/stale.ts')?.commitCount90d, 0);
  });

  it('runs end-to-end Phase 1 pipeline and persists SQLite + Markdown + Mermaid + Audit JSON', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-e2e-'));
    tempDirs.push(root);

    const write = (rel: string, content: string) => {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf8');
    };

    write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
        },
        include: ['src/**/*'],
      })
    );
    write(
      'src/index.ts',
      `import { greet } from './greeter.js';\nexport function main() { return greet('world'); }`
    );
    write(
      'src/greeter.ts',
      `export function greet(name: string): string { return 'hi ' + name; }\nexport function deadHelper() { return 42; }`
    );
    write(
      'src/cycleA.ts',
      `import { b } from './cycleB.js';\nexport const a = () => b();`
    );
    write(
      'src/cycleB.ts',
      `import { a } from './cycleA.js';\nexport const b = () => a();`
    );

    const now = 1_750_000_000;
    const runIndex = createIndexPipeline({
      extractor: extractTsMorph,
      collectGit: async () =>
        new Map([
          ['src/greeter.ts', { lastCommitAt: now - 365 * 86_400, commitCount90d: 0 }],
        ]),
      createStore: createSqliteStore,
      nowEpochSec: now,
    });

    const state = await runIndex(defaultConfig(root));

    assert.ok(state.findings.some((f) => f.category === 'DEAD_CODE' && f.targetId === 'src/greeter.ts#deadHelper'));
    assert.ok(state.findings.some((f) => f.category === 'CIRCULAR_DEP'));

    const outDir = path.join(root, '.codemap');
    assert.equal(fs.existsSync(path.join(outDir, 'codemap.db')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'codemap.md')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'architecture.mmd')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'audit.json')), true);

    const md = fs.readFileSync(path.join(outDir, 'codemap.md'), 'utf8');
    assert.match(md, /## MODULE: src\/index\.ts/);
    assert.match(md, /#Edges: \[CALLS->src\/greeter\.ts#greet\]/);

    // Verify SQLite round-trip & Phase 2 semantic cache lookup
    const store = createSqliteStore(path.join(outDir, 'codemap.db'));
    try {
      const loaded = store.loadSnapshot();
      assert.equal(loaded.files.length, 4);
      assert.equal(loaded.symbols.length, state.symbols.length);

      // Simulate Phase 2 semantic output rendering
      const firstSym = loaded.symbols[0]!;
      const mdWithSemantic = renderCodemapMarkdown({
        ...loaded,
        symbols: [
          {
            ...firstSym,
            semantic: {
              intent: 'Application entrypoint.',
              pseudocode: ['1. CALL greet("world")'],
              sideEffects: [],
              throws: [],
            },
          },
          ...loaded.symbols.slice(1),
        ],
      });
      assert.match(mdWithSemantic, /#Intent: Application entrypoint\./);
      assert.match(mdWithSemantic, /1\. CALL greet\("world"\)/);
    } finally {
      store.close();
    }
  });
});