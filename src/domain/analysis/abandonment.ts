import { type CodeFile, type CodeSymbol, type Finding, makeFileNodeId } from '../ir.js';

export interface AbandonmentInput {
  readonly files: readonly CodeFile[];
  readonly symbols: readonly CodeSymbol[];
  readonly nowEpochSec?: number;
  readonly threshold?: number;
}

export interface AbandonmentResult {
  readonly files: readonly CodeFile[];
  readonly findings: readonly Finding[];
}

const RUNTIME_KINDS: ReadonlySet<CodeSymbol['kind']> = new Set([
  'function',
  'method',
  'class',
  'variable',
  'route',
]);

export const computeFileAbandonmentScore = (
  file: CodeFile,
  fileSymbols: readonly CodeSymbol[],
  nowEpochSec: number
): number => {
  if (file.isTestFile) return 0;

  // 1. Age factor (0 - 40 pts): scales linearly over 365 days since last commit
  let ageScore = 0;
  if (file.lastCommitAt !== null) {
    const daysSince = Math.max(0, (nowEpochSec - file.lastCommitAt) / 86400);
    ageScore = Math.min(40, (daysSince / 365) * 40);
  }

  // 2. Unreachable runtime code ratio (0 - 40 pts)
  const runtimeSyms = fileSymbols.filter((s) => RUNTIME_KINDS.has(s.kind));
  let deadScore = 0;
  if (runtimeSyms.length > 0) {
    const unreachableCount = runtimeSyms.filter(
      (s) => !s.isReachableProd && !s.isReachableTest
    ).length;
    deadScore = (unreachableCount / runtimeSyms.length) * 40;
  }

  // 3. Rot markers (0 - 20 pts): TODOs + @deprecated tags
  const deprecatedCount = fileSymbols.filter((s) => s.isDeprecated).length;
  const rotScore = Math.min(20, file.todoCount * 4 + deprecatedCount * 10);

  return Math.round(ageScore + deadScore + rotScore);
};

export const analyzeAbandonment = (input: AbandonmentInput): AbandonmentResult => {
  const {
    files,
    symbols,
    nowEpochSec = Math.floor(Date.now() / 1000),
    threshold = 65,
  } = input;

  const symbolsByFile = new Map<string, CodeSymbol[]>();
  for (const sym of symbols) {
    let list = symbolsByFile.get(sym.filePath);
    if (!list) {
      list = [];
      symbolsByFile.set(sym.filePath, list);
    }
    list.push(sym);
  }

  const findings: Finding[] = [];
  const updatedFiles: CodeFile[] = files.map((file) => {
    const fileSyms = symbolsByFile.get(file.path) ?? [];
    const score = computeFileAbandonmentScore(file, fileSyms, nowEpochSec);

    if (!file.isTestFile && score >= threshold) {
      const daysOld =
        file.lastCommitAt !== null
          ? Math.round(Math.max(0, (nowEpochSec - file.lastCommitAt) / 86400))
          : null;

      findings.push({
        id: `abandoned:${file.path}`,
        targetId: makeFileNodeId(file.path),
        category: 'ABANDONED',
        severity: score >= 80 ? 'HIGH' : 'MEDIUM',
        title: `Likely abandoned module (score ${score}/100): ${file.path}`,
        detail: [
          daysOld !== null ? `last commit ${daysOld}d ago` : 'no git history',
          `${file.todoCount} TODO/FIXME`,
          `${fileSyms.filter((s) => !s.isReachableProd).length}/${fileSyms.length} symbols unreachable from prod`,
        ].join(', '),
        source: 'GIT',
      });
    }

    return { ...file, abandonmentScore: score };
  });

  return { files: updatedFiles, findings };
};