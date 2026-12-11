#!/usr/bin/env node
import path from 'node:path';
import { extractTsMorph } from '../adapters/extractor/ts-morph.adapter.js';
import { collectGitCli } from '../adapters/git/git-cli.adapter.js';
import { createGeminiEmbedder } from '../adapters/llm/gemini-embedder.adapter.js';
import {
  createGeminiBatchDistiller,
  createGeminiDistiller,
} from '../adapters/llm/gemini.adapter.js';
import { createOllamaEmbedder } from '../adapters/llm/ollama-embedder.adapter.js';
import { createOllamaDistiller } from '../adapters/llm/ollama.adapter.js';
import { createOpenAiCompatDistiller } from '../adapters/llm/openai-compat.adapter.js';
import {
  GEMINI_TIER_PRESETS,
  GeminiRateLimiter,
  type GeminiUsageTier,
} from '../adapters/llm/rate-limiter.js';
import {
  createGeminiSpecAuditor,
  createOllamaSpecAuditor,
} from '../adapters/llm/spec-auditor.adapter.js';
import { createSqliteStore } from '../adapters/storage/sqlite.adapter.js';
import { defaultConfig } from '../domain/config.js';
import { buildAuditSummary, formatAuditText } from '../domain/renderers/audit-report.js';
import { createIndexPipeline } from '../pipeline/index-codebase.js';
import type { DistillSymbol, DistillSymbolBatch } from '../ports/distiller.port.js';
import type { EmbedBatch } from '../ports/embedder.port.js';
import type { AuditSpecAlignment } from '../ports/spec-auditor.port.js';
import fs from 'node:fs';
import { serveMcpStdio } from '../adapters/mcp/codemap-mcp.adapter.js';
import {
  renderArchitectureDoc,
  renderModulesDoc,
} from '../domain/renderers/docs-generator.js';

const parseArgs = (argv: readonly string[]) => {
  const [command = 'help', maybeTarget, ...tail] = argv;
  const targetArg = maybeTarget && !maybeTarget.startsWith('--') ? maybeTarget : undefined;
  const rest =
    maybeTarget && maybeTarget.startsWith('--') ? [maybeTarget, ...tail] : tail;

  const flags = new Map<string, string[]>();

  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (!token?.startsWith('--')) continue;
    const key = token.slice(2);
    const next = rest[i + 1];
    const value = next && !next.startsWith('--') ? next : 'true';
    if (value !== 'true') i++;
    const arr = flags.get(key) ?? [];
    arr.push(value);
    flags.set(key, arr);
  }

  return { command, targetArg, flags };
};

const createGeminiLimiterFromFlags = (
  flags: Map<string, string[]>,
  outAbs: string
): GeminiRateLimiter => {
  const tierArg = flags.get('tier')?.[0] ?? 'free';
  const tier: GeminiUsageTier =
    tierArg in GEMINI_TIER_PRESETS ? (tierArg as GeminiUsageTier) : 'free';
  const preset = GEMINI_TIER_PRESETS[tier];

  const rpm = Number(flags.get('rpm')?.[0] ?? preset.rpm);
  const tpm = Number(flags.get('tpm')?.[0] ?? preset.tpm);
  const rpdArg = flags.get('rpd')?.[0];
  const rpd = rpdArg === 'unlimited' ? null : rpdArg ? Number(rpdArg) : preset.rpd;

  return new GeminiRateLimiter({
    rpm,
    tpm,
    rpd,
    maxSpendPer10MinUsd: preset.maxSpendPer10MinUsd,
    maxConcurrent: preset.maxConcurrent,
    maxRetries: 4,
    baseBackoffMs: 2_000,
    rpdStatePath: path.join(outAbs, 'gemini-quota.json'),
  });
};

const createAiAdaptersFromFlags = (
  flags: Map<string, string[]>,
  outAbs: string
): {
  distiller?: DistillSymbol | undefined;
  distillBatch?: DistillSymbolBatch | undefined;
  batchSize?: number | undefined;
  embedder?: EmbedBatch | undefined;
  embedModelName?: string | undefined;
  specAuditor?: AuditSpecAlignment | undefined;
  limiter?: GeminiRateLimiter | undefined;
} => {
  const useDistill = flags.has('llm');
  const useClones = flags.has('clones');
  const useSpec = (flags.get('spec')?.length ?? 0) > 0;

  if (!useDistill && !useClones && !useSpec) return {};

  const provider =
    flags.get('provider')?.[0] ?? process.env['CODEMAP_LLM_PROVIDER'] ?? 'ollama';

  if (provider === 'gemini') {
    const apiKey =
      flags.get('api-key')?.[0] ??
      process.env['GEMINI_API_KEY'] ??
      process.env['GOOGLE_API_KEY'];
    if (!apiKey) {
      throw new Error('Gemini provider requires --api-key or GEMINI_API_KEY env var.');
    }

    const model =
      flags.get('model')?.[0] ??
      process.env['CODEMAP_LLM_MODEL'] ??
      'gemini-3.5-flash-lite';
    const embedModelName = flags.get('embed-model')?.[0] ?? 'gemini-embedding-001';
    const limiter = createGeminiLimiterFromFlags(flags, outAbs);

    const geminiCfg = {
      apiKey,
      model,
      limiter,
      thinkingLevel: 'minimal' as const,
    };

    const batchSize = Number(flags.get('batch-size')?.[0] ?? 8);
    return {
      ...(useDistill
        ? {
            distiller: createGeminiDistiller(geminiCfg),
            distillBatch: createGeminiBatchDistiller(geminiCfg),
            batchSize,
          }
        : {}),
      ...(useClones
        ? {
            embedder: createGeminiEmbedder({
              apiKey,
              model: embedModelName,
              limiter,
            }),
            embedModelName,
          }
        : {}),
      ...(useSpec
        ? {
            specAuditor: createGeminiSpecAuditor({ apiKey, model, limiter }),
          }
        : {}),
      limiter,
    };
  }

  const model =
    flags.get('model')?.[0] ?? process.env['CODEMAP_LLM_MODEL'] ?? 'qwen2.5-coder:7b';

  if (provider === 'openai') {
    const baseUrl =
      flags.get('llm-url')?.[0] ??
      process.env['CODEMAP_LLM_URL'] ??
      'http://127.0.0.1:8080/v1';
    return {
      ...(useDistill
        ? {
            distiller: createOpenAiCompatDistiller({
              baseUrl,
              model,
              apiKey: process.env['CODEMAP_LLM_API_KEY'],
            }),
          }
        : {}),
    };
  }

  const baseUrl =
    flags.get('llm-url')?.[0] ??
    process.env['CODEMAP_LLM_URL'] ??
    'http://127.0.0.1:11434';
  const embedModelName = flags.get('embed-model')?.[0] ?? 'nomic-embed-text';

  return {
    ...(useDistill ? { distiller: createOllamaDistiller({ baseUrl, model }) } : {}),
    ...(useClones
      ? {
          embedder: createOllamaEmbedder({ baseUrl, model: embedModelName }),
          embedModelName,
        }
      : {}),
    ...(useSpec
      ? {
          specAuditor: createOllamaSpecAuditor({ baseUrl, model }),
        }
      : {}),
  };
};

const run = async (): Promise<void> => {
  const { command, targetArg, flags } = parseArgs(process.argv.slice(2));
  const repoRoot = path.resolve(targetArg ?? '.');
  const outDir = flags.get('out')?.[0] ?? '.codemap';
  const outAbs = path.resolve(repoRoot, outDir);

  if (command === 'index') {
    const base = defaultConfig(repoRoot);
    const ai = createAiAdaptersFromFlags(flags, outAbs);
    const cloneThresholdArg = flags.get('clone-threshold')?.[0];

    const runIndex = createIndexPipeline({
      extractor: extractTsMorph,
      collectGit: collectGitCli,
      createStore: createSqliteStore,
      distiller: ai.distiller,
      distillBatch: ai.distillBatch,
      batchSize: ai.batchSize,
      forceRefreshLlm: flags.has('force-llm'),
      rulesPath: flags.get('rules')?.[0],
      embedder: ai.embedder,
      embedModelName: ai.embedModelName,
      cloneThreshold: cloneThresholdArg ? Number(cloneThresholdArg) : undefined,
      specAuditor: ai.specAuditor,
      specPaths: flags.get('spec') ?? [],
      onLlmProgress: (done, total, cached) => {
        process.stdout.write(`\r[codemap:llm] ${done}/${total} symbols (cached: ${cached})`);
        if (done === total) process.stdout.write('\n');
      },
    });

    const result = await runIndex({
      ...base,
      outDir,
      tsConfigPath: flags.get('tsconfig')?.[0],
      entryGlobs: flags.get('entry') ?? [],
    });

    const summary = buildAuditSummary({
      files: result.files,
      symbols: result.symbols,
      edges: result.edges,
      findings: result.findings,
    });

    console.log(formatAuditText(summary));
    if (ai.limiter) {
      const stats = ai.limiter.getStats();
      console.log(
        `Gemini quota (${stats.pacificDate} PT): ${stats.dailyRequests} RPD used | 10m spend: $${stats.tenMinSpendUsd}`
      );
    }
    console.log(`Artifacts written to ${outAbs}`);
    return;
  }

  if (command === 'audit') {
    const dbPath = flags.get('db')?.[0] ?? path.join(outAbs, 'codemap.db');
    const store = createSqliteStore(dbPath);
    try {
      const snapshot = store.loadSnapshot();
      const summary = buildAuditSummary(snapshot);
      if (flags.has('json')) {
        console.log(JSON.stringify(summary, null, 2));
      } else {
        console.log(formatAuditText(summary));
      }
    } finally {
      store.close();
    }
    return;
  }

  if (command === 'docs') {
    const dbPath = flags.get('db')?.[0] ?? path.join(outAbs, 'codemap.db');
    const docsOut = flags.get('docs-out')?.[0] ?? path.join(outAbs, 'docs');
    const store = createSqliteStore(dbPath);
    try {
      const snapshot = store.loadSnapshot();
      fs.mkdirSync(docsOut, { recursive: true });
      fs.writeFileSync(
        path.join(docsOut, 'ARCHITECTURE.md'),
        renderArchitectureDoc(snapshot),
        'utf8'
      );
      fs.writeFileSync(
        path.join(docsOut, 'MODULES.md'),
        renderModulesDoc(snapshot),
        'utf8'
      );
      console.log(`Living documentation written to ${docsOut}`);
    } finally {
      store.close();
    }
    return;
  }

  if (command === 'serve') {
    const dbPath = flags.get('db')?.[0] ?? path.join(outAbs, 'codemap.db');
    await serveMcpStdio(() => {
      const store = createSqliteStore(dbPath);
      try {
        return store.loadSnapshot();
      } finally {
        store.close();
      }
    });
    return;
  }

  console.log(`Usage:
  codemap index [repoPath] [--out .codemap] [--tsconfig tsconfig.json] [--entry src/cli.ts]
                [--llm] [--provider ollama|openai|gemini] [--model NAME] [--llm-url URL] [--force-llm]
                [--tier free|tier1|tier2|tier3] [--rpm N] [--tpm N] [--rpd N|unlimited] [--batch-size N] [--api-key KEY]
                [--rules codemap.rules.json] [--clones] [--clone-threshold 0.90] [--embed-model NAME] [--spec README.md]
  codemap audit [repoPath] [--db .codemap/codemap.db] [--json]
  codemap docs  [repoPath] [--db .codemap/codemap.db] [--docs-out .codemap/docs]
  codemap serve [repoPath] [--db .codemap/codemap.db]`);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});