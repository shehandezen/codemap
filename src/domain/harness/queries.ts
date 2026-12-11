import type { CodebaseSnapshot } from '../../ports/store.port.js';
import {
  buildGraph,
  getInNeighbors,
  getOutNeighbors,
} from '../analysis/graph-builder.js';
import {
  type CodeEdge,
  type CodeSymbol,
  type EdgeType,
  type Finding,
  type FindingCategory,
  makeFileNodeId,
} from '../ir.js';
import { renderModuleBlock } from '../renderers/codemap-md.js';

const DOWNSTREAM_EDGES: ReadonlySet<EdgeType> = new Set([
  'CALLS',
  'REFERENCES',
  'HANDLES_ROUTE',
]);

const UPSTREAM_IMPACT_EDGES: ReadonlySet<EdgeType> = new Set([
  'CALLS',
  'REFERENCES',
  'EXTENDS',
  'IMPLEMENTS',
  'TESTS',
  'HANDLES_ROUTE',
]);

export interface FlowStep {
  readonly depth: number;
  readonly fromId: string;
  readonly toId: string;
  readonly edgeType: EdgeType;
  readonly intent: string | null;
  readonly pseudocode: readonly string[];
}

export interface FlowTraceResult {
  readonly rootId: string;
  readonly steps: readonly FlowStep[];
  readonly sequenceMermaid: string;
  readonly narrative: string;
}

export interface ImpactRadiusResult {
  readonly targetId: string;
  readonly impactedCallers: readonly string[];
  readonly impactedTests: readonly string[];
  readonly impactedRoutes: readonly string[];
  readonly totalImpacted: number;
}

export interface SearchHit {
  readonly id: string;
  readonly filePath: string;
  readonly kind: CodeSymbol['kind'];
  readonly signature: string;
  readonly intent: string | null;
  readonly score: number;
}

export const queryModuleCodemap = (
  snapshot: CodebaseSnapshot,
  filePath: string
): string | null => {
  const normalized = filePath.replace(/\\/g, '/').replace(/^file:/, '');
  const file = snapshot.files.find((f) => f.path === normalized);
  if (!file) return null;

  const symbolsByFile = new Map<string, CodeSymbol[]>();
  symbolsByFile.set(
    normalized,
    snapshot.symbols.filter((s) => s.filePath === normalized)
  );

  const findingsByTarget = new Map<string, Finding[]>();
  for (const f of snapshot.findings) {
    const arr = findingsByTarget.get(f.targetId) ?? [];
    arr.push(f);
    findingsByTarget.set(f.targetId, arr);
  }

  const outEdges = new Map<string, CodeEdge[]>();
  const inEdges = new Map<string, CodeEdge[]>();
  for (const e of snapshot.edges) {
    const o = outEdges.get(e.sourceId) ?? [];
    o.push(e);
    outEdges.set(e.sourceId, o);

    const i = inEdges.get(e.targetId) ?? [];
    i.push(e);
    inEdges.set(e.targetId, i);
  }

  return renderModuleBlock(
    file,
    symbolsByFile,
    findingsByTarget,
    outEdges,
    inEdges,
    Math.floor(Date.now() / 1000)
  );
};

const shortLabel = (id: string): string => {
  if (id.startsWith('route:')) return id.slice(6);
  const hashIdx = id.indexOf('#');
  if (hashIdx >= 0) return id.slice(hashIdx + 1);
  return id.replace(/^file:/, '');
};

const safeParticipantId = (id: string): string =>
  'p_' + id.replace(/[^a-zA-Z0-9]/g, '_');

export const traceCallFlow = (
  snapshot: CodebaseSnapshot,
  startId: string,
  maxDepth = 4
): FlowTraceResult => {
  const symMap = new Map(snapshot.symbols.map((s) => [s.id, s]));
  const nodeIds = [
    ...snapshot.files.map((f) => makeFileNodeId(f.path)),
    ...snapshot.symbols.map((s) => s.id),
  ];
  const graph = buildGraph(nodeIds, snapshot.edges, DOWNSTREAM_EDGES);

  const edgeLookup = new Map<string, CodeEdge>();
  for (const e of snapshot.edges) {
    if (DOWNSTREAM_EDGES.has(e.edgeType)) {
      edgeLookup.set(`${e.sourceId}|${e.targetId}`, e);
    }
  }

  const visited = new Set<string>([startId]);
  const queue: { id: string; depth: number }[] = [{ id: startId, depth: 0 }];
  const steps: FlowStep[] = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || current.depth >= maxDepth) continue;

    for (const nextId of [...getOutNeighbors(graph, current.id)].sort()) {
      const edge = edgeLookup.get(`${current.id}|${nextId}`);
      const targetSym = symMap.get(nextId);

      steps.push({
        depth: current.depth + 1,
        fromId: current.id,
        toId: nextId,
        edgeType: edge?.edgeType ?? 'CALLS',
        intent: targetSym?.semantic?.intent ?? null,
        pseudocode: targetSym?.semantic?.pseudocode ?? [],
      });

      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push({ id: nextId, depth: current.depth + 1 });
      }
    }
  }

  // Build Mermaid sequenceDiagram
  const participants = new Set<string>([startId]);
  for (const st of steps) {
    participants.add(st.fromId);
    participants.add(st.toId);
  }

  const seqLines: string[] = ['sequenceDiagram'];
  for (const p of participants) {
    seqLines.push(`  participant ${safeParticipantId(p)} as ${shortLabel(p)}`);
  }
  for (const st of steps) {
    seqLines.push(
      `  ${safeParticipantId(st.fromId)}->>${safeParticipantId(st.toId)}: ${st.edgeType}`
    );
  }

  // Build readable execution narrative
  const rootSym = symMap.get(startId);
  const narrativeLines: string[] = [
    `Flow from ${startId}${rootSym?.semantic ? ` — ${rootSym.semantic.intent}` : ''}`,
  ];
  for (const st of steps) {
    const indent = '  '.repeat(st.depth);
    narrativeLines.push(
      `${indent}-> [${st.edgeType}] ${st.toId}${st.intent ? `: ${st.intent}` : ''}`
    );
  }

  return {
    rootId: startId,
    steps,
    sequenceMermaid: seqLines.join('\n'),
    narrative: narrativeLines.join('\n'),
  };
};

export const computeImpactRadius = (
  snapshot: CodebaseSnapshot,
  targetId: string,
  maxDepth = 5
): ImpactRadiusResult => {
  const nodeIds = [
    ...snapshot.files.map((f) => makeFileNodeId(f.path)),
    ...snapshot.symbols.map((s) => s.id),
  ];
  const graph = buildGraph(nodeIds, snapshot.edges, UPSTREAM_IMPACT_EDGES);

  const visited = new Set<string>([targetId]);
  const queue: { id: string; depth: number }[] = [{ id: targetId, depth: 0 }];

  const impactedCallers: string[] = [];
  const impactedTests: string[] = [];
  const impactedRoutes: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || current.depth >= maxDepth) continue;

    for (const prevId of [...getInNeighbors(graph, current.id)].sort()) {
      if (!visited.has(prevId)) {
        visited.add(prevId);
        queue.push({ id: prevId, depth: current.depth + 1 });

        if (prevId.startsWith('route:')) {
          impactedRoutes.push(prevId.slice(6));
        } else if (/\.(test|spec)\.[cm]?[tj]sx?/.test(prevId) || prevId.includes('__tests__/')) {
          impactedTests.push(prevId);
        } else {
          impactedCallers.push(prevId);
        }
      }
    }
  }

  return {
    targetId,
    impactedCallers,
    impactedTests,
    impactedRoutes,
    totalImpacted: impactedCallers.length + impactedTests.length + impactedRoutes.length,
  };
};

export const searchCodemap = (
  snapshot: CodebaseSnapshot,
  query: string,
  limit = 20
): readonly SearchHit[] => {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return [];

  const hits: SearchHit[] = [];

  for (const sym of snapshot.symbols) {
    const idLower = sym.id.toLowerCase();
    const nameLower = sym.name.toLowerCase();
    const sigLower = sym.signature.toLowerCase();
    const intentLower = sym.semantic?.intent.toLowerCase() ?? '';
    const pseudoLower = sym.semantic?.pseudocode.join(' ').toLowerCase() ?? '';

    let score = 0;
    for (const tok of tokens) {
      if (nameLower === tok) score += 10;
      else if (nameLower.includes(tok)) score += 6;
      if (idLower.includes(tok)) score += 4;
      if (sigLower.includes(tok)) score += 3;
      if (intentLower.includes(tok)) score += 4;
      if (pseudoLower.includes(tok)) score += 2;
    }

    if (score > 0) {
      hits.push({
        id: sym.id,
        filePath: sym.filePath,
        kind: sym.kind,
        signature: sym.signature,
        intent: sym.semantic?.intent ?? null,
        score,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
};

export const filterFindings = (
  snapshot: CodebaseSnapshot,
  category?: FindingCategory | undefined,
  severity?: Finding['severity'] | undefined
): readonly Finding[] =>
  snapshot.findings.filter(
    (f) =>
      (category === undefined || f.category === category) &&
      (severity === undefined || f.severity === severity)
  );