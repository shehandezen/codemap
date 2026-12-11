import fs from 'node:fs';
import path from 'node:path';
import { createSourceSliceReader } from '../adapters/extractor/source-reader.js';
import { analyzeAbandonment } from '../domain/analysis/abandonment.js';
import { detectCircularDependencies } from '../domain/analysis/cycles.js';
import { analyzeReachability } from '../domain/analysis/reachability.js';
import type { CodemapConfig } from '../domain/config.js';
import { makeFileNodeId } from '../domain/ir.js';
import { buildAuditSummary } from '../domain/renderers/audit-report.js';
import { renderCodemapMarkdown } from '../domain/renderers/codemap-md.js';
import { renderArchitectureMermaid } from '../domain/renderers/mermaid.js';
import type { ExtractCodebase } from '../ports/extractor.port.js';
import type { CollectGitMetrics } from '../ports/git.port.js';
import type { GraphStore } from '../ports/store.port.js';
import { createDistillSemanticsStep } from './distill-semantics.js';
import { composePipeline, type PipelineState, type PipelineStep } from './runner.js';
import type { DistillSymbol, DistillSymbolBatch } from '../ports/distiller.port.js';
import {
  type BoundaryRule,
  BoundaryRulesFileSchema,
  checkBoundaryRules,
} from '../domain/analysis/boundaries.js';
import {
  buildSymbolEmbeddingText,
  detectSemanticClones,
} from '../domain/analysis/clones.js';
import type { EmbedBatch } from '../ports/embedder.port.js';
import type { AuditSpecAlignment } from '../ports/spec-auditor.port.js';

export interface IndexDeps {
  readonly extractor: ExtractCodebase;
  readonly collectGit: CollectGitMetrics;
  readonly createStore: (dbPath: string) => GraphStore;
  readonly distiller?: DistillSymbol | undefined;
  readonly distillBatch?: DistillSymbolBatch | undefined;
  readonly batchSize?: number | undefined;
  readonly maxBatchTokens?: number | undefined;
  readonly forceRefreshLlm?: boolean | undefined;
  readonly onLlmProgress?: ((done: number, total: number, cached: number) => void) | undefined;
  readonly nowEpochSec?: number | undefined;
  readonly boundaryRules?: readonly BoundaryRule[] | undefined;
  readonly rulesPath?: string | undefined;
  readonly embedder?: EmbedBatch | undefined;
  readonly embedModelName?: string | undefined;
  readonly cloneThreshold?: number | undefined;
  readonly specAuditor?: AuditSpecAlignment | undefined;
  readonly specPaths?: readonly string[] | undefined;
}

export const createIndexPipeline = (deps: IndexDeps) => {
  const extractStep: PipelineStep = (state) => {
    const res = deps.extractor(state.config.repoRoot, {
      tsConfigPath: state.config.tsConfigPath,
      entryGlobs: state.config.entryGlobs,
      ignoreGlobs: state.config.ignoreGlobs,
    });
    const files = res.files.map((f) => ({
      ...f,
      lastCommitAt: null,
      commitCount90d: 0,
      abandonmentScore: 0,
    }));
    return {
      ...state,
      files,
      symbols: res.symbols,
      edges: res.edges,
    };
  };

  const gitStep: PipelineStep = async (state) => {
    const gitMap = await deps.collectGit(
      state.config.repoRoot,
      state.files.map((f) => f.path)
    );
    const files = state.files.map((f) => {
      const m = gitMap.get(f.path);
      return m
        ? { ...f, lastCommitAt: m.lastCommitAt, commitCount90d: m.commitCount90d }
        : f;
    });
    return { ...state, files };
  };

  const reachabilityStep: PipelineStep = (state) => {
    const res = analyzeReachability({
      files: state.files,
      symbols: state.symbols,
      edges: state.edges,
    });
    return {
      ...state,
      symbols: res.symbols,
      findings: [...state.findings, ...res.findings],
    };
  };

  const cyclesStep: PipelineStep = (state) => {
    const fileNodes = state.files.map((f) => makeFileNodeId(f.path));
    const cycleFindings = detectCircularDependencies(fileNodes, state.edges);
    return {
      ...state,
      findings: [...state.findings, ...cycleFindings],
    };
  };

  const abandonmentStep: PipelineStep = (state) => {
    const res = analyzeAbandonment({
      files: state.files,
      symbols: state.symbols,
      threshold: state.config.abandonmentThreshold,
      ...(deps.nowEpochSec !== undefined ? { nowEpochSec: deps.nowEpochSec } : {}),
    });
    return {
      ...state,
      files: res.files,
      findings: [...state.findings, ...res.findings],
    };
  };

  const distillStep: PipelineStep = (state) => {
    if (!deps.distiller && !deps.distillBatch) return state;

    const dbPath = path.resolve(state.config.repoRoot, state.config.outDir, 'codemap.db');
    const step = createDistillSemanticsStep({
      distill: deps.distiller,
      distillBatch: deps.distillBatch,
      batchSize: deps.batchSize,
      maxBatchTokens: deps.maxBatchTokens,
      readSlice: createSourceSliceReader(state.config.repoRoot),
      forceRefresh: deps.forceRefreshLlm,
      onProgress: deps.onLlmProgress,
      loadCachedSemantics: (astHashes) => {
        if (!fs.existsSync(dbPath)) return new Map();
        const store = deps.createStore(dbPath);
        try {
          return store.getCachedSemantics(astHashes);
        } finally {
          store.close();
        }
      },
    });
    return step(state);
  };

  const boundariesStep: PipelineStep = (state) => {
    let rules: readonly BoundaryRule[] = deps.boundaryRules ?? [];
    if (rules.length === 0) {
      const candidatePath = deps.rulesPath
        ? path.resolve(state.config.repoRoot, deps.rulesPath)
        : path.join(state.config.repoRoot, 'codemap.rules.json');
      if (fs.existsSync(candidatePath)) {
        const parsed = BoundaryRulesFileSchema.parse(
          JSON.parse(fs.readFileSync(candidatePath, 'utf8'))
        );
        rules = parsed.rules;
      }
    }
    if (rules.length === 0) return state;

    const boundaryFindings = checkBoundaryRules(state.edges, rules);
    return {
      ...state,
      findings: [...state.findings, ...boundaryFindings],
    };
  };

  const clonesStep: PipelineStep = async (state) => {
    if (!deps.embedder) return state;

    const embedModel = deps.embedModelName ?? 'default-embed';
    const dbPath = path.resolve(state.config.repoRoot, state.config.outDir, 'codemap.db');

    const candidateSyms = state.symbols.filter(
      (s) => s.kind === 'function' || s.kind === 'method'
    );
    const uniqueByHash = new Map<string, string>();
    for (const sym of candidateSyms) {
      if (!uniqueByHash.has(sym.astHash)) {
        uniqueByHash.set(sym.astHash, buildSymbolEmbeddingText(sym));
      }
    }

    const cached = new Map<string, readonly number[]>();
    if (fs.existsSync(dbPath)) {
      const store = deps.createStore(dbPath);
      try {
        for (const [k, v] of store.getCachedEmbeddings(embedModel, [...uniqueByHash.keys()])) {
          cached.set(k, v);
        }
      } finally {
        store.close();
      }
    }

    const toEmbed = [...uniqueByHash.entries()]
      .filter(([hash]) => !cached.has(hash))
      .map(([key, text]) => ({ key, text }));

    if (toEmbed.length > 0) {
      const fresh = await deps.embedder(toEmbed);
      for (const [k, v] of fresh) cached.set(k, v);

      const store = deps.createStore(dbPath);
      try {
        store.saveEmbeddings(embedModel, fresh);
      } finally {
        store.close();
      }
    }

    const cloneFindings = detectSemanticClones({
      symbols: candidateSyms,
      vectorsByAstHash: cached,
      threshold: deps.cloneThreshold,
    });

    return {
      ...state,
      findings: [...state.findings, ...cloneFindings],
    };
  };

  const specAuditStep: PipelineStep = async (state) => {

    if (!deps.specAuditor || !deps.specPaths || deps.specPaths.length === 0) {
      return state;
    }

    const codemapMd = renderCodemapMarkdown(
      {
        files: state.files,
        symbols: state.symbols,
        edges: state.edges,
        findings: state.findings,
      },
      deps.nowEpochSec
    );

    const specFindings = [];
    for (const relSpec of deps.specPaths) {
      const absSpec = path.resolve(state.config.repoRoot, relSpec);
      if (!fs.existsSync(absSpec)) {
        console.warn(`[codemap:spec] Warning: spec file not found: ${absSpec}`);
        continue;
      }
      const specContent = fs.readFileSync(absSpec, 'utf8');
      const misalignments = await deps.specAuditor({
        specName: relSpec,
        specContent,
        codemapMarkdown: codemapMd,
      });
      for (const [idx, m] of misalignments.entries()) {
        specFindings.push({
          id: `spec:${relSpec}:${idx}`,
          targetId: m.targetId,
          category: 'MISALIGNMENT' as const,
          severity: m.severity,
          title: `[${m.kind}] ${m.title}`,
          detail: m.detail,
          source: 'LLM' as const,
        });
      }
    }

    return {
      ...state,
      findings: [...state.findings, ...specFindings],
    };
  };

  const persistAndRenderStep: PipelineStep = (state) => {
    const outAbs = path.resolve(state.config.repoRoot, state.config.outDir);
    fs.mkdirSync(outAbs, { recursive: true });

    const snapshot = {
      files: state.files,
      symbols: state.symbols,
      edges: state.edges,
      findings: state.findings,
    };

    const store = deps.createStore(path.join(outAbs, 'codemap.db'));
    try {
      store.saveSnapshot(snapshot);
    } finally {
      store.close();
    }

    fs.writeFileSync(
      path.join(outAbs, 'codemap.md'),
      renderCodemapMarkdown(snapshot, deps.nowEpochSec),
      'utf8'
    );
    fs.writeFileSync(
      path.join(outAbs, 'architecture.mmd'),
      renderArchitectureMermaid(snapshot),
      'utf8'
    );
    fs.writeFileSync(
      path.join(outAbs, 'audit.json'),
      JSON.stringify(buildAuditSummary(snapshot), null, 2),
      'utf8'
    );

    return state;
  };

  const run = composePipeline([
    extractStep,
    gitStep,
    reachabilityStep,
    cyclesStep,
    abandonmentStep,
    boundariesStep,
    distillStep,
    clonesStep,
    specAuditStep,
    persistAndRenderStep,
  ]);

  return async (config: CodemapConfig): Promise<PipelineState> =>
    run({
      config,
      files: [],
      symbols: [],
      edges: [],
      findings: [],
    });
};