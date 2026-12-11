import fs from 'node:fs';
import path from 'node:path';
import { Node, Project, SourceFile } from 'ts-morph';
import type { CodeEdge, CodeSymbol } from '../../domain/ir.js';
import type {
  ExtractCodebase,
  ExtractedFile,
  ExtractionOptions,
  ExtractionResult,
} from '../../ports/extractor.port.js';
import { extractEdgesFromFile } from './edge-extractor.js';
import { DEFAULT_FRAMEWORK_RULES, type FrameworkRule } from './framework-rules.js';
import {
  isEntryPointPath,
  isIgnoredFile,
  isInsideRepo,
  isTestFilePath,
  toRepoRelative,
} from './path-utils.js';
import { computeFileHash } from './signature-printer.js';
import { extractSymbolsFromFile } from './symbol-walker.js';

const dedupeEdges = (edges: readonly CodeEdge[]): readonly CodeEdge[] => {
  const seen = new Map<string, CodeEdge>();
  for (const edge of edges) {
    const key = `${edge.sourceId}|${edge.targetId}|${edge.edgeType}`;
    if (!seen.has(key)) {
      seen.set(key, edge);
    }
  }
  return [...seen.values()];
};

export const extractFromProject = (
  project: Project,
  repoRoot: string,
  options: ExtractionOptions = {},
  frameworkRules: readonly FrameworkRule[] = DEFAULT_FRAMEWORK_RULES
): ExtractionResult => {
  const checker = project.getTypeChecker();
  const ignoreGlobs = options.ignoreGlobs ?? [];
  const entryGlobs = options.entryGlobs ?? [];

  const targetFiles: { sf: SourceFile; relPath: string }[] = [];
  for (const sf of project.getSourceFiles()) {
    const abs = sf.getFilePath();
    if (!isInsideRepo(repoRoot, abs)) continue;
    const relPath = toRepoRelative(repoRoot, abs);
    if (isIgnoredFile(relPath, ignoreGlobs)) continue;
    targetFiles.push({ sf, relPath });
  }

  // Pass 1: Extract all symbols across all files first so cross-file declarations map cleanly
  const files: ExtractedFile[] = [];
  const allSymbols: CodeSymbol[] = [];
  const globalNodeToSymbolId = new Map<Node, string>();
  const globalDeclarationToSymbolId = new Map<Node, string>();
  const fileEntries: { sf: SourceFile; relPath: string; isTestFile: boolean }[] = [];

  for (const { sf, relPath } of targetFiles) {
    const isTest = isTestFilePath(relPath);
    const isEntry = !isTest && isEntryPointPath(relPath, entryGlobs);
    const symResult = extractSymbolsFromFile(sf, relPath);

    files.push({
      path: relPath,
      hash: computeFileHash(sf.getFullText()),
      isEntryPoint: isEntry,
      isTestFile: isTest,
      todoCount: symResult.todoCount,
    });

    allSymbols.push(...symResult.symbols);
    for (const [k, v] of symResult.nodeToSymbolId) globalNodeToSymbolId.set(k, v);
    for (const [k, v] of symResult.declarationToSymbolId) globalDeclarationToSymbolId.set(k, v);
    fileEntries.push({ sf, relPath, isTestFile: isTest });
  }

  // Pass 2: Extract edges & framework synthetic edges
  const rawEdges: CodeEdge[] = [];
  for (const { sf, relPath, isTestFile } of fileEntries) {
    rawEdges.push(
      ...extractEdgesFromFile({
        repoRoot,
        sourceFile: sf,
        relPath,
        isTestFile,
        checker,
        nodeToSymbolId: globalNodeToSymbolId,
        declarationToSymbolId: globalDeclarationToSymbolId,
      })
    );

    for (const rule of frameworkRules) {
      rawEdges.push(
        ...rule({
          sourceFile: sf,
          relPath,
          checker,
          declarationToSymbolId: globalDeclarationToSymbolId,
        })
      );
    }
  }

  return {
    files,
    symbols: allSymbols,
    edges: dedupeEdges(rawEdges),
  };
};

export const extractTsMorph: ExtractCodebase = (repoRoot, options = {}) => {
  const resolvedRoot = path.resolve(repoRoot);
  const tsConfigCandidate = options.tsConfigPath
    ? path.resolve(resolvedRoot, options.tsConfigPath)
    : path.join(resolvedRoot, 'tsconfig.json');

  const hasTsConfig = fs.existsSync(tsConfigCandidate);
  const project = hasTsConfig
    ? new Project({ tsConfigFilePath: tsConfigCandidate })
    : new Project({
        compilerOptions: { allowJs: true, checkJs: false },
      });

  if (!hasTsConfig) {
    project.addSourceFilesAtPaths([
      path.join(resolvedRoot, '**/*.ts'),
      path.join(resolvedRoot, '**/*.tsx'),
      `!${path.join(resolvedRoot, 'node_modules/**')}`,
    ]);
  }

  return extractFromProject(project, resolvedRoot, options);
};