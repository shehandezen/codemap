// src/adapters/storage/sqlite.adapter.ts
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type {
  CodeEdge,
  CodeFile,
  CodeSymbol,
  Finding,
  SemanticSummary,
} from '../../domain/ir.js';
import type { CodebaseSnapshot, GraphStore } from '../../ports/store.port.js';
import { SCHEMA_SQL } from './sqlite.schema.js';

interface FileRow {
  path: string;
  hash: string;
  is_entry_point: number;
  is_test_file: number;
  todo_count: number;
  last_commit_at: number | null;
  commit_count_90d: number;
  abandonment_score: number;
}

interface SymbolRow {
  id: string;
  file_path: string;
  kind: CodeSymbol['kind'];
  name: string;
  qualified_name: string;
  signature: string;
  ast_hash: string;
  is_exported: number;
  is_deprecated: number;
  loc_start: number;
  loc_end: number;
  is_reachable_prod: number;
  is_reachable_test: number;
  semantic_json: string | null;
}

interface EdgeRow {
  source_id: string;
  target_id: string;
  edge_type: CodeEdge['edgeType'];
  line: number | null;
  metadata_json: string | null;
}

interface FindingRow {
  id: string;
  target_id: string;
  category: Finding['category'];
  severity: Finding['severity'];
  title: string;
  detail: string;
  source: Finding['source'];
}

export const createSqliteStore = (dbPath: string): GraphStore => {
  fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new Database(dbPath);
  db.exec(SCHEMA_SQL);

  const insertFile = db.prepare(`
    INSERT INTO files (
      path, hash, is_entry_point, is_test_file, todo_count,
      last_commit_at, commit_count_90d, abandonment_score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSymbol = db.prepare(`
    INSERT INTO symbols (
      id, file_path, kind, name, qualified_name, signature, ast_hash,
      is_exported, is_deprecated, loc_start, loc_end,
      is_reachable_prod, is_reachable_test, semantic_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEdge = db.prepare(`
    INSERT INTO edges (source_id, target_id, edge_type, line, metadata_json)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertFinding = db.prepare(`
    INSERT INTO findings (id, target_id, category, severity, title, detail, source)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const upsertEmbedding = db.prepare(`
    INSERT INTO embeddings (ast_hash, model, vector_json)
    VALUES (?, ?, ?)
    ON CONFLICT(ast_hash, model) DO UPDATE SET vector_json = excluded.vector_json
  `);

  const saveTx = db.transaction((snapshot: CodebaseSnapshot) => {
    db.exec('DELETE FROM findings; DELETE FROM edges; DELETE FROM symbols; DELETE FROM files;');

    for (const f of snapshot.files) {
      insertFile.run(
        f.path,
        f.hash,
        f.isEntryPoint ? 1 : 0,
        f.isTestFile ? 1 : 0,
        f.todoCount,
        f.lastCommitAt,
        f.commitCount90d,
        f.abandonmentScore
      );
    }

    for (const s of snapshot.symbols) {
      insertSymbol.run(
        s.id,
        s.filePath,
        s.kind,
        s.name,
        s.qualifiedName,
        s.signature,
        s.astHash,
        s.isExported ? 1 : 0,
        s.isDeprecated ? 1 : 0,
        s.locStart,
        s.locEnd,
        s.isReachableProd ? 1 : 0,
        s.isReachableTest ? 1 : 0,
        s.semantic ? JSON.stringify(s.semantic) : null
      );
    }

    for (const e of snapshot.edges) {
      insertEdge.run(
        e.sourceId,
        e.targetId,
        e.edgeType,
        e.line ?? null,
        e.metadata ? JSON.stringify(e.metadata) : null
      );
    }

    for (const fd of snapshot.findings) {
      insertFinding.run(
        fd.id,
        fd.targetId,
        fd.category,
        fd.severity,
        fd.title,
        fd.detail,
        fd.source
      );
    }
  });

  const saveEmbeddingsTx = db.transaction(
    (model: string, vectors: ReadonlyMap<string, readonly number[]>) => {
      for (const [astHash, vec] of vectors) {
        upsertEmbedding.run(astHash, model, JSON.stringify(vec));
      }
    }
  );

  return {
    saveSnapshot: (snapshot) => {
      saveTx(snapshot);
    },

    loadSnapshot: () => {
      const fileRows = db.prepare('SELECT * FROM files ORDER BY path').all() as FileRow[];
      const symRows = db.prepare('SELECT * FROM symbols ORDER BY file_path, loc_start').all() as SymbolRow[];
      const edgeRows = db.prepare('SELECT * FROM edges').all() as EdgeRow[];
      const findingRows = db.prepare('SELECT * FROM findings').all() as FindingRow[];

      const files: CodeFile[] = fileRows.map((r) => ({
        path: r.path,
        hash: r.hash,
        isEntryPoint: r.is_entry_point === 1,
        isTestFile: r.is_test_file === 1,
        todoCount: r.todo_count,
        lastCommitAt: r.last_commit_at,
        commitCount90d: r.commit_count_90d,
        abandonmentScore: r.abandonment_score,
      }));

      const symbols: CodeSymbol[] = symRows.map((r) => ({
        id: r.id,
        filePath: r.file_path,
        kind: r.kind,
        name: r.name,
        qualifiedName: r.qualified_name,
        signature: r.signature,
        astHash: r.ast_hash,
        isExported: r.is_exported === 1,
        isDeprecated: r.is_deprecated === 1,
        locStart: r.loc_start,
        locEnd: r.loc_end,
        isReachableProd: r.is_reachable_prod === 1,
        isReachableTest: r.is_reachable_test === 1,
        semantic: r.semantic_json ? (JSON.parse(r.semantic_json) as SemanticSummary) : null,
      }));

      const edges: CodeEdge[] = edgeRows.map((r) => ({
        sourceId: r.source_id,
        targetId: r.target_id,
        edgeType: r.edge_type,
        ...(r.line !== null ? { line: r.line } : {}),
        ...(r.metadata_json !== null
          ? { metadata: JSON.parse(r.metadata_json) as Record<string, string> }
          : {}),
      }));

      const findings: Finding[] = findingRows.map((r) => ({
        id: r.id,
        targetId: r.target_id,
        category: r.category,
        severity: r.severity,
        title: r.title,
        detail: r.detail,
        source: r.source,
      }));

      return { files, symbols, edges, findings };
    },

    getCachedSemantics: (astHashes) => {
      const cache = new Map<string, SemanticSummary>();
      if (astHashes.length === 0) return cache;

      const wanted = new Set(astHashes);
      const rows = db
        .prepare('SELECT ast_hash, semantic_json FROM symbols WHERE semantic_json IS NOT NULL')
        .all() as { ast_hash: string; semantic_json: string }[];

      for (const row of rows) {
        if (wanted.has(row.ast_hash) && !cache.has(row.ast_hash)) {
          cache.set(row.ast_hash, JSON.parse(row.semantic_json) as SemanticSummary);
        }
      }
      return cache;
    },

    getCachedEmbeddings: (model, astHashes) => {
      const cache = new Map<string, readonly number[]>();
      if (astHashes.length === 0) return cache;

      const wanted = new Set(astHashes);
      const rows = db
        .prepare('SELECT ast_hash, vector_json FROM embeddings WHERE model = ?')
        .all(model) as { ast_hash: string; vector_json: string }[];

      for (const row of rows) {
        if (wanted.has(row.ast_hash) && !cache.has(row.ast_hash)) {
          cache.set(row.ast_hash, JSON.parse(row.vector_json) as number[]);
        }
      }
      return cache;
    },

    saveEmbeddings: (model, vectors) => {
      if (vectors.size === 0) return;
      saveEmbeddingsTx(model, vectors);
    },

    close: () => {
      db.close();
    },
  };
};