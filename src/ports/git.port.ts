export interface GitFileMetrics {
  readonly lastCommitAt: number | null;
  readonly commitCount90d: number;
}

export type CollectGitMetrics = (
  repoRoot: string,
  filePaths: readonly string[]
) => Promise<ReadonlyMap<string, GitFileMetrics>>;