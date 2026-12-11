import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export const CodemapFileConfigSchema = z.object({
  outDir: z.string().optional(),
  tsConfigPath: z.string().optional(),
  entryGlobs: z.array(z.string()).optional(),
  ignoreGlobs: z.array(z.string()).optional(),
  abandonmentThreshold: z.number().min(0).max(100).optional(),
  rulesPath: z.string().optional(),
  cloneThreshold: z.number().min(0).max(1).optional(),
  specs: z.array(z.string()).optional(),
  llm: z
    .object({
      provider: z.enum(['ollama', 'openai', 'gemini']).optional(),
      model: z.string().optional(),
      baseUrl: z.string().optional(),
      tier: z.enum(['free', 'tier1', 'tier2', 'tier3']).optional(),
      batchSize: z.number().int().min(1).max(32).optional(),
    })
    .optional(),
});

export type CodemapFileConfig = z.infer<typeof CodemapFileConfigSchema>;

export const loadCodemapFileConfig = (
  repoRoot: string,
  explicitPath?: string | undefined
): CodemapFileConfig => {
  const candidates = explicitPath
    ? [path.resolve(repoRoot, explicitPath)]
    : [
        path.join(repoRoot, 'codemap.config.json'),
        path.join(repoRoot, '.codemaprc.json'),
      ];

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const raw = JSON.parse(fs.readFileSync(candidate, 'utf8'));
    return CodemapFileConfigSchema.parse(raw);
  }

  return {};
};