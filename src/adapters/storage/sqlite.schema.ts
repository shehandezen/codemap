export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS files (
  path TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  is_entry_point INTEGER NOT NULL DEFAULT 0,
  is_test_file INTEGER NOT NULL DEFAULT 0,
  todo_count INTEGER NOT NULL DEFAULT 0,
  last_commit_at INTEGER,
  commit_count_90d INTEGER NOT NULL DEFAULT 0,
  abandonment_score REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS symbols (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL REFERENCES files(path) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  qualified_name TEXT NOT NULL,
  signature TEXT NOT NULL,
  ast_hash TEXT NOT NULL,
  is_exported INTEGER NOT NULL DEFAULT 0,
  is_deprecated INTEGER NOT NULL DEFAULT 0,
  loc_start INTEGER NOT NULL,
  loc_end INTEGER NOT NULL,
  is_reachable_prod INTEGER NOT NULL DEFAULT 0,
  is_reachable_test INTEGER NOT NULL DEFAULT 0,
  semantic_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_symbols_ast_hash ON symbols(ast_hash);
CREATE INDEX IF NOT EXISTS idx_symbols_file ON symbols(file_path);

CREATE TABLE IF NOT EXISTS edges (
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  edge_type TEXT NOT NULL,
  line INTEGER,
  metadata_json TEXT,
  PRIMARY KEY (source_id, target_id, edge_type)
);

CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id);

CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS embeddings (
  ast_hash TEXT NOT NULL,
  model TEXT NOT NULL,
  vector_json TEXT NOT NULL,
  PRIMARY KEY (ast_hash, model)
);
`;