// tests/gemini-rate-limiter.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  createGeminiBatchDistiller,
  createGeminiDistiller,
} from '../src/adapters/llm/gemini.adapter.js';
import {
  DailyQuotaExhaustedError,
  GeminiRateLimiter,
  getPacificDateKey,
} from '../src/adapters/llm/rate-limiter.js';
import { computeTopologicalWaves } from '../src/domain/analysis/cycles.js';
import type { CodeEdge, CodeSymbol } from '../src/domain/ir.js';

const makeDummySymbol = (id: string, name: string): CodeSymbol => ({
  id,
  filePath: 'src/a.ts',
  kind: 'function',
  name,
  qualifiedName: name,
  signature: `${name}(): void`,
  astHash: `hash-${name}`,
  isExported: true,
  isDeprecated: false,
  locStart: 1,
  locEnd: 3,
  isReachableProd: true,
  isReachableTest: false,
  semantic: null,
});

describe('Gemini Rate Limiter & Batch Distiller', () => {
  const tempDirs: string[] = [];

  after(() => {
    for (const d of tempDirs) fs.rmSync(d, { recursive: true, force: true });
  });

  it('enforces RPM sliding 60s window deterministically', async () => {
    let fakeNow = 1_750_000_000_000;
    const sleeps: number[] = [];

    const limiter = new GeminiRateLimiter({
      rpm: 2,
      tpm: 100_000,
      rpd: null,
      maxSpendPer10MinUsd: null,
      maxConcurrent: 5,
      maxRetries: 1,
      baseBackoffMs: 100,
      nowMs: () => fakeNow,
      sleepMs: async (ms) => {
        sleeps.push(ms);
        fakeNow += ms;
      },
    });

    await limiter.execute(500, async () => 'ok1');
    fakeNow += 1000;
    await limiter.execute(500, async () => 'ok2');
    fakeNow += 1000;
    // 3rd request within 60s must wait until first request expires at +60,000ms
    await limiter.execute(500, async () => 'ok3');

    assert.equal(sleeps.length, 1);
    assert.ok((sleeps[0] ?? 0) >= 58_000);
  });

  it('enforces TPM limit and reconciles actual usageMetadata tokens', async () => {
    let fakeNow = 1_750_000_000_000;
    const sleeps: number[] = [];

    const limiter = new GeminiRateLimiter({
      rpm: 100,
      tpm: 1_000,
      rpd: null,
      maxSpendPer10MinUsd: null,
      maxConcurrent: 5,
      maxRetries: 1,
      baseBackoffMs: 100,
      nowMs: () => fakeNow,
      sleepMs: async (ms) => {
        sleeps.push(ms);
        fakeNow += ms;
      },
    });

    // Reserve 500, reconcile up to 900 actual tokens
    await limiter.execute(500, async (reconcile) => {
      reconcile({ inputTokens: 900, cachedInputTokens: 400, outputTokens: 50 });
      return 'ok';
    });

    // Next request of 300 tokens exceeds 1,000 TPM (900 + 300 = 1200) -> must sleep ~60s
    await limiter.execute(300, async () => 'ok2');
    assert.equal(sleeps.length, 1);
    assert.ok((sleeps[0] ?? 0) >= 59_000);
  });

  it('persists RPD across runs and resets at midnight Pacific Time', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-rpd-'));
    tempDirs.push(dir);
    const rpdFile = path.join(dir, 'gemini-quota.json');

    // 2026-06-15 23:59:50 PDT (UTC-7 -> 2026-06-16T06:59:50Z)
    let fakeNow = Date.parse('2026-06-16T06:59:50Z');
    assert.equal(getPacificDateKey(fakeNow), '2026-06-15');

    const limiter1 = new GeminiRateLimiter({
      rpm: 50,
      tpm: 100_000,
      rpd: 2,
      maxSpendPer10MinUsd: null,
      maxConcurrent: 2,
      maxRetries: 0,
      baseBackoffMs: 100,
      rpdStatePath: rpdFile,
      nowMs: () => fakeNow,
    });

    await limiter1.execute(100, async () => '1');

    // New process instance reads persisted count=1, spends 2nd, then blocks 3rd
    const limiter2 = new GeminiRateLimiter({
      rpm: 50,
      tpm: 100_000,
      rpd: 2,
      maxSpendPer10MinUsd: null,
      maxConcurrent: 2,
      maxRetries: 0,
      baseBackoffMs: 100,
      rpdStatePath: rpdFile,
      nowMs: () => fakeNow,
    });

    await limiter2.execute(100, async () => '2');
    await assert.rejects(
      () => limiter2.execute(100, async () => '3'),
      DailyQuotaExhaustedError
    );

    // Advance 20 seconds -> crosses midnight Pacific Time -> quota resets automatically!
    fakeNow += 20_000;
    assert.equal(getPacificDateKey(fakeNow), '2026-06-16');
    const res = await limiter2.execute(100, async () => 'reset-ok');
    assert.equal(res, 'reset-ok');
  });

  it('retries 429 RESOURCE_EXHAUSTED respecting Retry-After and reconciles Gemini usageMetadata', async () => {
    let fakeNow = 1_750_000_000_000;
    const sleeps: number[] = [];
    let attempts = 0;

    const limiter = new GeminiRateLimiter({
      rpm: 100,
      tpm: 250_000,
      rpd: 500,
      maxSpendPer10MinUsd: 10,
      maxConcurrent: 2,
      maxRetries: 2,
      baseBackoffMs: 500,
      nowMs: () => fakeNow,
      sleepMs: async (ms) => {
        sleeps.push(ms);
        fakeNow += ms;
      },
    });

    const distill = createGeminiDistiller({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash-lite',
      limiter,
      thinkingLevel: 'minimal',
      fetchFn: async () => {
        attempts++;
        if (attempts === 1) {
          return new Response('RESOURCE_EXHAUSTED', {
            status: 429,
            headers: { 'retry-after': '3' },
          });
        }
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        intent: 'Adds numbers.',
                        pseudocode: ['1. RETURN a + b'],
                        side_effects: [],
                        throws: [],
                        anomalies: [],
                      }),
                    },
                  ],
                },
              },
            ],
            usageMetadata: {
              promptTokenCount: 420,
              cachedContentTokenCount: 200,
              candidatesTokenCount: 45,
              thoughtsTokenCount: 10,
            },
          }),
          { status: 200 }
        );
      },
    });

    const out = await distill({
      symbol: makeDummySymbol('src/a.ts#add', 'add'),
      sourceCode: 'export const add = (a: number, b: number) => a + b;',
      jsDoc: '',
      callees: [],
    });

    assert.equal(attempts, 2);
    assert.deepEqual(sleeps, [3000]);
    assert.equal(out.semantic.intent, 'Adds numbers.');
    assert.equal(limiter.getStats().minuteInputTokens, 420);
  });

  it('computes topological waves and batches wave symbols in a single Gemini request', async () => {
    const edges: CodeEdge[] = [
      { sourceId: 'top', targetId: 'mid', edgeType: 'CALLS' },
      { sourceId: 'mid', targetId: 'leafA', edgeType: 'CALLS' },
      { sourceId: 'mid', targetId: 'leafB', edgeType: 'CALLS' },
    ];
    const waves = computeTopologicalWaves(['top', 'mid', 'leafA', 'leafB'], edges);
    assert.deepEqual(waves, [['leafA', 'leafB'], ['mid'], ['top']]);

    let calls = 0;
    const limiter = new GeminiRateLimiter({
      rpm: 15,
      tpm: 250_000,
      rpd: 500,
      maxSpendPer10MinUsd: null,
      maxConcurrent: 2,
      maxRetries: 0,
      baseBackoffMs: 100,
    });

    const batchDistill = createGeminiBatchDistiller({
      apiKey: 'test-key',
      limiter,
      fetchFn: async () => {
        calls++;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        results: [
                          {
                            id: 'src/a.ts#leafA',
                            intent: 'Leaf A.',
                            pseudocode: ['1. RETURN 1'],
                            side_effects: [],
                            throws: [],
                            anomalies: [],
                          },
                          {
                            id: 'src/a.ts#leafB',
                            intent: 'Leaf B.',
                            pseudocode: ['1. RETURN 2'],
                            side_effects: [],
                            throws: [],
                            anomalies: [],
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      },
    });

    const map = await batchDistill([
      {
        symbol: makeDummySymbol('src/a.ts#leafA', 'leafA'),
        sourceCode: 'export const leafA = () => 1;',
        jsDoc: '',
        callees: [],
      },
      {
        symbol: makeDummySymbol('src/a.ts#leafB', 'leafB'),
        sourceCode: 'export const leafB = () => 2;',
        jsDoc: '',
        callees: [],
      },
    ]);

    assert.equal(calls, 1); // Both leaves distilled in 1 HTTP call
    assert.equal(map.get('src/a.ts#leafA')?.intent, 'Leaf A.');
    assert.equal(map.get('src/a.ts#leafB')?.intent, 'Leaf B.');
  });
});