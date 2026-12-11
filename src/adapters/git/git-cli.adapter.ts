import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { CollectGitMetrics, GitFileMetrics } from '../../ports/git.port.js';

const execFileAsync = promisify(execFile);

const NINETY_DAYS_SEC = 90 * 86_400;

/**
 * Pure parser for `git log --format="__COMMIT__%ct" --name-only` stdout.
 */
export const parseGitLogOutput = (
  stdout: string,
  nowEpochSec: number = Math.floor(Date.now() / 1000)
): ReadonlyMap<string, GitFileMetrics> => {
  const metrics = new Map<string, { lastCommitAt: number | null; commitCount90d: number }>();
  const cutoff90d = nowEpochSec - NINETY_DAYS_SEC;

  let currentTs: number | null = null;

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('__COMMIT__')) {
      const parsed = Number.parseInt(line.slice('__COMMIT__'.length), 10);
      currentTs = Number.isFinite(parsed) ? parsed : null;
      continue;
    }

    if (currentTs === null) continue;

    const normalizedPath = line.split(path.sep).join('/');
    const existing = metrics.get(normalizedPath) ?? {
      lastCommitAt: null,
      commitCount90d: 0,
    };

    const lastCommitAt =
      existing.lastCommitAt === null
        ? currentTs
        : Math.max(existing.lastCommitAt, currentTs);
    const commitCount90d =
      currentTs >= cutoff90d ? existing.commitCount90d + 1 : existing.commitCount90d;

    metrics.set(normalizedPath, { lastCommitAt, commitCount90d });
  }

  return metrics;
};

export const collectGitCli: CollectGitMetrics = async (repoRoot, filePaths) => {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', path.resolve(repoRoot), 'log', '--format=__COMMIT__%ct', '--name-only', '--since=365 days ago'],
      { maxBuffer: 64 * 1024 * 1024 }
    );
    const allMetrics = parseGitLogOutput(stdout);
    const filtered = new Map<string, GitFileMetrics>();
    for (const rel of filePaths) {
      const m = allMetrics.get(rel);
      if (m) filtered.set(rel, m);
    }
    return filtered;
  } catch {
    // Not a git repo, git unavailable, or repo has 0 commits yet
    return new Map();
  }
};