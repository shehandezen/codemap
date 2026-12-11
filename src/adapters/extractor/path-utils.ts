import path from 'node:path';
import { matchSimpleGlob } from '../../domain/glob.js';

export const toPosixPath = (p: string): string => p.split(path.sep).join('/');

export const toRepoRelative = (repoRoot: string, absPath: string): string =>
  toPosixPath(path.relative(path.resolve(repoRoot), path.resolve(absPath)));

export const isInsideRepo = (repoRoot: string, absPath: string): boolean => {
  const rel = path.relative(path.resolve(repoRoot), path.resolve(absPath));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

export const isIgnoredFile = (
  relPath: string,
  extraIgnore: readonly string[] = []
): boolean => {
  const normalized = toPosixPath(relPath);
  if (
    normalized.includes('node_modules/') ||
    normalized.startsWith('node_modules/') ||
    normalized.includes('/dist/') ||
    normalized.startsWith('dist/') ||
    normalized.includes('/build/') ||
    normalized.startsWith('build/') ||
    normalized.endsWith('.d.ts')
  ) {
    return true;
  }
  return extraIgnore.some((pattern) => matchSimpleGlob(normalized, pattern));
};

export const isTestFilePath = (relPath: string): boolean => {
  const p = toPosixPath(relPath);
  return (
    /(?:^|\/)__tests__\//.test(p) ||
    /\.(test|spec)\.[cm]?[tj]sx?$/.test(p)
  );
};

export const isEntryPointPath = (
  relPath: string,
  entryGlobs: readonly string[] = []
): boolean => {
  const p = toPosixPath(relPath);
  if (entryGlobs.some((g) => matchSimpleGlob(p, g))) {
    return true;
  }
  return (
    /^(?:src\/)?(?:main|index|server|app|cli)\.[cm]?[tj]sx?$/.test(p) ||
    /^(?:src\/)?(?:cli|bin)\/[^/]+\.[cm]?[tj]sx?$/.test(p) ||
    /(?:^|\/)app\/(?:.+\/)?(?:route|page)\.[tj]sx?$/.test(p) ||
    /(?:^|\/)pages\/.+\.[tj]sx?$/.test(p)
  );
};