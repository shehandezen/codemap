import type { CodeSymbol, Finding } from '../ir.js';

export interface CloneDetectionInput {
  readonly symbols: readonly CodeSymbol[];
  readonly vectorsByAstHash: ReadonlyMap<string, readonly number[]>;
  readonly threshold?: number | undefined;
  readonly minPseudocodeSteps?: number | undefined;
  readonly minLoc?: number | undefined;
}

export const cosineSimilarity = (
  a: readonly number[],
  b: readonly number[]
): number => {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
};

export const buildSymbolEmbeddingText = (sym: CodeSymbol): string => {
  if (sym.semantic) {
    return [
      `Signature: ${sym.signature}`,
      `Intent: ${sym.semantic.intent}`,
      `Pseudocode:\n${sym.semantic.pseudocode.join('\n')}`,
    ].join('\n');
  }
  return `Signature: ${sym.signature}`;
};

export const detectSemanticClones = (
  input: CloneDetectionInput
): readonly Finding[] => {
  const threshold = input.threshold ?? 0.95;
  const minSteps = input.minPseudocodeSteps ?? 3;
  const minLoc = input.minLoc ?? 5;

  const candidates = input.symbols.filter((sym) => {
    if (sym.kind !== 'function' && sym.kind !== 'method') return false;
    if (sym.locEnd - sym.locStart + 1 < minLoc) return false;
    if (sym.semantic && sym.semantic.pseudocode.length < minSteps) return false;
    return input.vectorsByAstHash.has(sym.astHash);
  });

  const scored: { sim: number; finding: Finding }[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i]!;
    const vecA = input.vectorsByAstHash.get(a.astHash)!;

    for (let j = i + 1; j < candidates.length; j++) {
      const b = candidates[j]!;
      const sim =
        a.astHash === b.astHash
          ? 1.0
          : cosineSimilarity(vecA, input.vectorsByAstHash.get(b.astHash)!);

      if (sim < threshold) continue;

      const pct = (sim * 100).toFixed(1);
      scored.push({
        sim,
        finding: {
          id: `clone:${a.id}<->${b.id}`,
          targetId: a.id,
          category: 'SEMANTIC_CLONE',
          severity: sim >= 0.97 ? 'HIGH' : 'MEDIUM',
          title: `Semantic clone (${pct}%): ${a.qualifiedName} <-> ${b.qualifiedName}`,
          detail: `${a.id} and ${b.id} share ${pct}% semantic similarity in intent/pseudocode. Candidate for consolidation.`,
          source: 'LLM',
        },
      });
    }
  }

  return scored.sort((x, y) => y.sim - x.sim).map((x) => x.finding);
};