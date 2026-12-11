import type { CodeSymbol, SemanticSummary } from '../domain/ir.js';

export interface CalleeContext {
  readonly id: string;
  readonly qualifiedName: string;
  readonly intent: string;
  readonly sideEffects: readonly string[];
}

export interface DistillSymbolInput {
  readonly symbol: CodeSymbol;
  readonly sourceCode: string;
  readonly jsDoc: string;
  readonly callees: readonly CalleeContext[];
}

export interface DistillSymbolOutput {
  readonly semantic: SemanticSummary;
}

export type DistillSymbol = (
  input: DistillSymbolInput
) => Promise<DistillSymbolOutput>;

export type DistillSymbolBatch = (
  inputs: readonly DistillSymbolInput[]
) => Promise<ReadonlyMap<string, SemanticSummary>>;