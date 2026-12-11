import type { CodeEdge, CodeFile, CodeSymbol, Finding } from '../domain/ir.js';
import type { CodemapConfig } from '../domain/config.js';

export interface PipelineState {
  readonly config: CodemapConfig;
  readonly files: readonly CodeFile[];
  readonly symbols: readonly CodeSymbol[];
  readonly edges: readonly CodeEdge[];
  readonly findings: readonly Finding[];
}

export type PipelineStep = (
  state: PipelineState
) => Promise<PipelineState> | PipelineState;

export const composePipeline =
  (steps: readonly PipelineStep[]) =>
  async (initial: PipelineState): Promise<PipelineState> => {
    let current = initial;
    for (const step of steps) {
      current = await step(current);
    }
    return current;
  };