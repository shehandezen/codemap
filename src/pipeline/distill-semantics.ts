import { computeTopologicalWaves } from '../domain/analysis/cycles.js';
import type { CodeSymbol, Finding, SemanticSummary } from '../domain/ir.js';
import type {
  CalleeContext,
  DistillSymbol,
  DistillSymbolBatch,
  DistillSymbolInput,
} from '../ports/distiller.port.js';
import type { SourceSlice } from '../adapters/extractor/source-reader.js';
import { estimateInputTokens } from '../adapters/llm/rate-limiter.js';
import type { PipelineStep } from './runner.js';

export interface DistillStepDeps {
  readonly distill?: DistillSymbol | undefined;
  readonly distillBatch?: DistillSymbolBatch | undefined;
  readonly batchSize?: number | undefined;
  readonly maxBatchTokens?: number | undefined;
  readonly readSlice: (symbol: CodeSymbol) => SourceSlice;
  readonly loadCachedSemantics: (
    astHashes: readonly string[]
  ) => ReadonlyMap<string, SemanticSummary>;
  readonly forceRefresh?: boolean | undefined;
  readonly includeTestFiles?: boolean | undefined;
  readonly onProgress?: ((done: number, total: number, cached: number) => void) | undefined;
}

const DISTILLABLE_KINDS: ReadonlySet<CodeSymbol['kind']> = new Set([
  'function',
  'method',
]);

const extractFindingsFromSemantic = (
  symbolId: string,
  semantic: SemanticSummary
): Finding[] =>
  (semantic.anomalies ?? []).map((a, idx) => ({
    id: `llm:${a.kind.toLowerCase()}:${symbolId}:${idx}`,
    targetId: symbolId,
    category: a.kind,
    severity: a.severity,
    title: `${a.type}: ${symbolId}`,
    detail: a.detail,
    source: 'LLM',
  }));

const chunkInputsBySizeAndTokens = (
  inputs: readonly DistillSymbolInput[],
  maxItems: number,
  maxTokens: number
): DistillSymbolInput[][] => {
  const batches: DistillSymbolInput[][] = [];
  let current: DistillSymbolInput[] = [];
  let currentTokens = 500;

  for (const inp of inputs) {
    const est = estimateInputTokens(inp.sourceCode + inp.jsDoc, 120);
    if (
      current.length > 0 &&
      (current.length >= maxItems || currentTokens + est > maxTokens)
    ) {
      batches.push(current);
      current = [];
      currentTokens = 500;
    }
    current.push(inp);
    currentTokens += est;
  }
  if (current.length > 0) batches.push(current);
  return batches;
};

export const createDistillSemanticsStep = (deps: DistillStepDeps): PipelineStep => {
  return async (state) => {
    if (!deps.distill && !deps.distillBatch) return state;

    const testFilePaths = new Set(
      state.files.filter((f) => f.isTestFile).map((f) => f.path)
    );
    const targets = state.symbols.filter(
      (s) =>
        DISTILLABLE_KINDS.has(s.kind) &&
        (deps.includeTestFiles || !testFilePaths.has(s.filePath))
    );
    if (targets.length === 0) return state;

    const targetMap = new Map(targets.map((s) => [s.id, s]));
    const waves = computeTopologicalWaves(
      targets.map((s) => s.id),
      state.edges
    );

    const cachedByHash = deps.forceRefresh
      ? new Map<string, SemanticSummary>()
      : deps.loadCachedSemantics(targets.map((s) => s.astHash));

    const calleesBySymbol = new Map<string, string[]>();
    for (const edge of state.edges) {
      if (edge.edgeType !== 'CALLS') continue;
      const list = calleesBySymbol.get(edge.sourceId) ?? [];
      list.push(edge.targetId);
      calleesBySymbol.set(edge.sourceId, list);
    }

    const semanticBySymbolId = new Map<string, SemanticSummary>();
    const llmFindings: Finding[] = [];
    let cacheHits = 0;
    let processed = 0;

    const batchSize = Math.max(1, deps.batchSize ?? (deps.distillBatch ? 8 : 1));
    const maxBatchTokens = deps.maxBatchTokens ?? 16_000;

    for (const wave of waves) {
      const pendingInputs: DistillSymbolInput[] = [];

      for (const symId of wave) {
        const sym = targetMap.get(symId);
        if (!sym) continue;

        const cached = cachedByHash.get(sym.astHash);
        if (cached) {
          semanticBySymbolId.set(symId, cached);
          llmFindings.push(...extractFindingsFromSemantic(symId, cached));
          cacheHits++;
          processed++;
          deps.onProgress?.(processed, targets.length, cacheHits);
          continue;
        }

        const calleeContexts: CalleeContext[] = [];
        for (const calleeId of calleesBySymbol.get(symId) ?? []) {
          const calleeSym = targetMap.get(calleeId);
          const calleeSem = semanticBySymbolId.get(calleeId);
          if (calleeSym && calleeSem) {
            calleeContexts.push({
              id: calleeId,
              qualifiedName: calleeSym.qualifiedName,
              intent: calleeSem.intent,
              sideEffects: calleeSem.sideEffects,
            });
          }
        }

        const slice = deps.readSlice(sym);
        pendingInputs.push({
          symbol: sym,
          sourceCode: slice.sourceCode,
          jsDoc: slice.jsDoc,
          callees: calleeContexts,
        });
      }

      if (pendingInputs.length === 0) continue;

      if (deps.distillBatch && batchSize > 1) {
        const batches = chunkInputsBySizeAndTokens(
          pendingInputs,
          batchSize,
          maxBatchTokens
        );
        for (const batch of batches) {
          try {
            const batchMap = await deps.distillBatch(batch);
            for (const [symId, semantic] of batchMap) {
              semanticBySymbolId.set(symId, semantic);
              llmFindings.push(...extractFindingsFromSemantic(symId, semantic));
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn(`[codemap:llm] wave batch failed (${batch.length} symbols): ${msg}`);
            if (err instanceof Error && err.name === 'DailyQuotaExhaustedError') {
              throw err;
            }
          }
          processed += batch.length;
          deps.onProgress?.(processed, targets.length, cacheHits);
        }
      } else if (deps.distill) {
        for (const inp of pendingInputs) {
          try {
            const { semantic } = await deps.distill(inp);
            semanticBySymbolId.set(inp.symbol.id, semantic);
            llmFindings.push(...extractFindingsFromSemantic(inp.symbol.id, semantic));
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn(`[codemap:llm] skipped ${inp.symbol.id}: ${msg}`);
            if (err instanceof Error && err.name === 'DailyQuotaExhaustedError') {
              throw err;
            }
          }
          processed++;
          deps.onProgress?.(processed, targets.length, cacheHits);
        }
      }
    }

    const updatedSymbols = state.symbols.map((sym) => {
      const sem = semanticBySymbolId.get(sym.id);
      return sem ? { ...sym, semantic: sem } : sym;
    });

    return {
      ...state,
      symbols: updatedSymbols,
      findings: [...state.findings, ...llmFindings],
    };
  };
};