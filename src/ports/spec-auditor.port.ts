export interface SpecMisalignment {
  readonly kind: 'DOC_DRIFT' | 'MISSING_IMPLEMENTATION' | 'UNDOCUMENTED_FEATURE' | 'ARCH_MISMATCH';
  readonly severity: 'HIGH' | 'MEDIUM' | 'LOW';
  readonly targetId: string;
  readonly title: string;
  readonly detail: string;
}

export interface SpecAuditInput {
  readonly specName: string;
  readonly specContent: string;
  readonly codemapMarkdown: string;
}

export type AuditSpecAlignment = (
  input: SpecAuditInput
) => Promise<readonly SpecMisalignment[]>;