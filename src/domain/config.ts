export interface CodemapConfig {
  readonly repoRoot: string;
  readonly outDir: string;
  readonly tsConfigPath?: string | undefined;
  readonly entryGlobs: readonly string[];
  readonly ignoreGlobs: readonly string[];
  readonly abandonmentThreshold: number;
}

export const defaultConfig = (repoRoot: string): CodemapConfig => ({
  repoRoot,
  outDir: '.codemap',
  entryGlobs: [],
  ignoreGlobs: [],
  abandonmentThreshold: 65,
});