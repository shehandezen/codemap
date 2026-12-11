export type SymbolKind =
  | 'function'
  | 'method'
  | 'class'
  | 'interface'
  | 'type'
  | 'enum'
  | 'variable'
  | 'route';

export type EdgeType =
  | 'IMPORTS_RUNTIME'
  | 'IMPORTS_TYPE'
  | 'CALLS'
  | 'REFERENCES'
  | 'EXTENDS'
  | 'IMPLEMENTS'
  | 'TESTS'
  | 'HANDLES_ROUTE';

export type FindingCategory =
  | 'DEAD_CODE'
  | 'TEST_ONLY_CODE'
  | 'ABANDONED'
  | 'CIRCULAR_DEP'
  | 'ARCH_VIOLATION'
  | 'ISSUE'
  | 'MISALIGNMENT'
  | 'SEMANTIC_CLONE';

export interface SemanticAnomaly {
  readonly kind: 'ISSUE' | 'MISALIGNMENT';
  readonly type: string;
  readonly severity: 'HIGH' | 'MEDIUM' | 'LOW';
  readonly detail: string;
}

export interface SemanticSummary {
  readonly intent: string;
  readonly pseudocode: readonly string[];
  readonly sideEffects: readonly string[];
  readonly throws: readonly string[];
  readonly anomalies?: readonly SemanticAnomaly[] | undefined;
}
export interface CodeFile {
  readonly path: string; // Repo-relative POSIX path, e.g. "src/services/auth.ts"
  readonly hash: string;
  readonly isEntryPoint: boolean;
  readonly isTestFile: boolean;
  readonly todoCount: number;
  readonly lastCommitAt: number | null;
  readonly commitCount90d: number;
  readonly abandonmentScore: number;
}

export interface CodeSymbol {
  readonly id: string; // e.g. "src/services/auth.ts#AuthService.login"
  readonly filePath: string;
  readonly kind: SymbolKind;
  readonly name: string;
  readonly qualifiedName: string;
  readonly signature: string;
  readonly astHash: string;
  readonly isExported: boolean;
  readonly isDeprecated: boolean;
  readonly locStart: number;
  readonly locEnd: number;
  readonly isReachableProd: boolean;
  readonly isReachableTest: boolean;
  readonly semantic: SemanticSummary | null;
}

export interface CodeEdge {
  readonly sourceId: string;
  readonly targetId: string;
  readonly edgeType: EdgeType;
  readonly line?: number | undefined;
  readonly metadata?: Readonly<Record<string, string>> | undefined;
}

export interface Finding {
  readonly id: string;
  readonly targetId: string;
  readonly category: FindingCategory;
  readonly severity: 'HIGH' | 'MEDIUM' | 'LOW';
  readonly title: string;
  readonly detail: string;
  readonly source: 'STATIC' | 'GIT' | 'LLM';
}

// Deterministic ID builders shared across all layers
export const makeFileNodeId = (relPath: string): string => `file:${relPath}`;

export const makeSymbolId = (relPath: string, qualifiedName: string): string =>
  `${relPath}#${qualifiedName}`;

export const makeRouteNodeId = (routeKey: string): string => `route:${routeKey}`;