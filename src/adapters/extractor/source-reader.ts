import fs from 'node:fs';
import path from 'node:path';
import type { CodeSymbol } from '../../domain/ir.js';

export interface SourceSlice {
  readonly sourceCode: string;
  readonly jsDoc: string;
}

export const createSourceSliceReader = (repoRoot: string) => {
  const fileCache = new Map<string, readonly string[]>();

  const getLines = (relPath: string): readonly string[] => {
    const cached = fileCache.get(relPath);
    if (cached) return cached;
    const abs = path.resolve(repoRoot, relPath);
    const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
    fileCache.set(relPath, lines);
    return lines;
  };

  return (symbol: CodeSymbol): SourceSlice => {
    const lines = getLines(symbol.filePath);
    const startIdx = Math.max(0, symbol.locStart - 1);
    const endIdx = Math.min(lines.length, symbol.locEnd);
    const sourceCode = lines.slice(startIdx, endIdx).join('\n');

    // Scan upward up to 15 lines for an immediately preceding JSDoc comment `/** ... */`
    const docLines: string[] = [];
    let cursor = startIdx - 1;
    while (cursor >= 0 && (lines[cursor]?.trim() ?? '') === '') {
      cursor--;
    }
    if (cursor >= 0 && (lines[cursor]?.trim().endsWith('*/') ?? false)) {
      const limit = Math.max(0, cursor - 15);
      while (cursor >= limit) {
        const line = lines[cursor] ?? '';
        docLines.unshift(line.trim());
        if (line.trim().startsWith('/**')) break;
        if (line.trim().startsWith('/*') && !line.trim().startsWith('/**')) {
          docLines.length = 0;
          break;
        }
        cursor--;
      }
    }

    const jsDoc = docLines
      .join(' ')
      .replace(/^\/\*\*|\*\/$/g, '')
      .replace(/\s*\*\s?/g, ' ')
      .trim();

    return { sourceCode, jsDoc };
  };
};