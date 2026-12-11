export interface EmbedInput {
  readonly key: string;
  readonly text: string;
}

export type EmbedBatch = (
  items: readonly EmbedInput[]
) => Promise<ReadonlyMap<string, readonly number[]>>;