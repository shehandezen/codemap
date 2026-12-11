import type {
  CodeEdge,
  CodeFile,
  CodeSymbol,
  Finding,
  SemanticSummary,
} from '../domain/ir.js';

export interface CodebaseSnapshot {
  readonly files: readonly CodeFile[];
  readonly symbols: readonly CodeSymbol[];
  readonly edges: readonly CodeEdge[];
  readonly findings: readonly Finding[];
}

export interface GraphStore {
  readonly saveSnapshot: (snapshot: CodebaseSnapshot) => void;
  readonly loadSnapshot: () => CodebaseSnapshot;
  readonly getCachedSemantics: (
    astHashes: readonly string[]
  ) => ReadonlyMap<string, SemanticSummary>;
  readonly getCachedEmbeddings: (
    model: string,
    astHashes: readonly string[]
  ) => ReadonlyMap<string, readonly number[]>;
  readonly saveEmbeddings: (
    model: string,
    vectors: ReadonlyMap<string, readonly number[]>
  ) => void;
  readonly close: () => void;
}