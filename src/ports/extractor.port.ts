import type { CodeEdge, CodeFile, CodeSymbol } from '../domain/ir.js';

export type ExtractedFile = Omit<
  CodeFile,
  'lastCommitAt' | 'commitCount90d' | 'abandonmentScore'
>;

export interface ExtractionOptions {
  readonly tsConfigPath?: string | undefined;
  readonly entryGlobs?: readonly string[] | undefined;
  readonly ignoreGlobs?: readonly string[] | undefined;
}

export interface ExtractionResult {
  readonly files: readonly ExtractedFile[];
  readonly symbols: readonly CodeSymbol[];
  readonly edges: readonly CodeEdge[];
}

export type ExtractCodebase = (
  repoRoot: string,
  options?: ExtractionOptions
) => ExtractionResult;