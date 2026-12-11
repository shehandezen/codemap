// tests/distiller.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { extractTsMorph } from '../src/adapters/extractor/ts-morph.adapter.js';
import { createOllamaDistiller } from '../src/adapters/llm/ollama.adapter.js';
import { createSqliteStore } from '../src/adapters/storage/sqlite.adapter.js';
import { defaultConfig } from '../src/domain/config.js';
import { parseDistillResponse } from '../src/domain/distill/prompt.js';
import { createIndexPipeline } from '../src/pipeline/index-codebase.js';
import type { DistillSymbol } from '../src/ports/distiller.port.js';

describe('Phase 2 Topological Small-LLM Distiller', () => {
  const tempDirs: string[] = [];

  after(() => {
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parses LLM responses even with <think> blocks and markdown code fences', () => {
    const raw = `<think>Analyzing the function step by step...</think>
\`\`\`json
{
  "intent": "Validates token and returns user ID.",
  "pseudocode": ["1. IF !token -> THROW AuthError", "2. RETURN verify(token).sub"],
  "side_effects": [],
  "throws": ["AuthError"],
  "anomalies": [
    {
      "kind": "MISALIGNMENT",
      "type": "DOC_VS_CODE",
      "severity": "MEDIUM",
      "detail": "JSDoc claims null on error but throws AuthError."
    }
  ]
}
\`\`\``;

    const sem = parseDistillResponse(raw);
    assert.equal(sem.intent, 'Validates token and returns user ID.');
    assert.equal(sem.pseudocode.length, 2);
    assert.equal(sem.anomalies?.[0]?.kind, 'MISALIGNMENT');
  });

  it('distills leaves-first, propagates callee summaries, and skips unchanged astHash on re-run', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-phase2-'));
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
      'src/leaf.ts',
      `export function saveAudit(msg: string): void {\n  console.log(msg);\n}`
    );

    write(
      'src/index.ts',
      `import { saveAudit } from './leaf.js';\n/** Pure calculation without side effects. */\nexport function main(x: number): number {\n  saveAudit('calc ' + x);\n  return x * 2;\n}`
    );

    const callOrder: string[] = [];
    let capturedMainInputCallees: readonly string[] = [];
    let capturedMainJsDoc = '';

    const mockDistiller: DistillSymbol = async (input) => {
      callOrder.push(input.symbol.qualifiedName);
      if (input.symbol.qualifiedName === 'saveAudit') {
        return {
          semantic: {
            intent: 'Writes audit message to stdout.',
            pseudocode: ['1. IO:console.log(msg)'],
            sideEffects: ['IO:STDOUT'],
            throws: [],
          },
        };
      }

      capturedMainInputCallees = input.callees.map(
        (c) => `${c.qualifiedName}:${c.intent}:${c.sideEffects.join(',')}`
      );
      capturedMainJsDoc = input.jsDoc;

      return {
        semantic: {
          intent: 'Logs audit message and returns doubled input.',
          pseudocode: ['1. CALL saveAudit("calc " + x)', '2. RETURN x * 2'],
          sideEffects: ['IO:STDOUT'],
          throws: [],
          anomalies: [
            {
              kind: 'MISALIGNMENT',
              type: 'DOC_VS_CODE',
              severity: 'MEDIUM',
              detail: 'JSDoc claims pure calculation, but calls saveAudit with IO:STDOUT.',
            },
          ],
        },
      };
    };

    const runIndex = createIndexPipeline({
      extractor: extractTsMorph,
      collectGit: async () => new Map(),
      createStore: createSqliteStore,
      distiller: mockDistiller,
    });

    // Run 1: fresh distillation
    const state1 = await runIndex(defaultConfig(root));
    assert.deepEqual(callOrder, ['saveAudit', 'main']); // Leaf distilled strictly before caller
    assert.deepEqual(capturedMainInputCallees, [
      'saveAudit:Writes audit message to stdout.:IO:STDOUT',
    ]);
    assert.match(capturedMainJsDoc, /Pure calculation without side effects/);
    assert.ok(state1.findings.some((f) => f.category === 'MISALIGNMENT' && f.source === 'LLM'));

    const md = fs.readFileSync(path.join(root, '.codemap', 'codemap.md'), 'utf8');
    assert.match(md, /#Intent: Logs audit message and returns doubled input\./);
    assert.match(md, /1\. CALL saveAudit/);
    assert.match(md, /#Flag \[MISALIGNMENT:MEDIUM\]/);

    // Run 2: unchanged codebase must hit astHash cache (0 LLM calls!)
    callOrder.length = 0;
    const state2 = await runIndex(defaultConfig(root));
    assert.equal(callOrder.length, 0);
    assert.ok(state2.findings.some((f) => f.category === 'MISALIGNMENT'));
  });

  it('formats Ollama /api/chat request with JSON schema and parses response', async () => {
    let capturedBody = '';
    const fakeFetch: typeof fetch = async (_url, init) => {
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          message: {
            content: JSON.stringify({
              intent: 'Adds two numbers.',
              pseudocode: ['1. RETURN a + b'],
              side_effects: [],
              throws: [],
              anomalies: [],
            }),
          },
        }),
        { status: 200 }
      );
    };

    const distill = createOllamaDistiller({
      baseUrl: 'http://127.0.0.1:11434',
      model: 'qwen2.5-coder:7b',
      fetchFn: fakeFetch,
    });

    const out = await distill({
      symbol: {
        id: 'src/a.ts#add',
        filePath: 'src/a.ts',
        kind: 'function',
        name: 'add',
        qualifiedName: 'add',
        signature: 'add(a: number, b: number): number',
        astHash: 'h',
        isExported: true,
        isDeprecated: false,
        locStart: 1,
        locEnd: 3,
        isReachableProd: true,
        isReachableTest: false,
        semantic: null,
      },
      sourceCode: 'export function add(a: number, b: number) { return a + b; }',
      jsDoc: '',
      callees: [],
    });

    assert.equal(out.semantic.intent, 'Adds two numbers.');
    assert.match(capturedBody, /"temperature":0/);
    assert.match(capturedBody, /"pseudocode"/);
  });
});