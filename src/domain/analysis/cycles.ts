import { type CodeEdge, type EdgeType, type Finding } from '../ir.js';
import { type AdjacencyGraph, buildGraph, getOutNeighbors } from './graph-builder.js';

/**
 * Pure Tarjan's Strongly Connected Components algorithm.
 * Note: Tarjan naturally emits SCCs in reverse topological order (leaves/sinks first!).
 */
export const findStronglyConnectedComponents = (
  graph: AdjacencyGraph
): readonly (readonly string[])[] => {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const sccs: string[][] = [];

  // Deterministic node traversal order
  const sortedNodes = [...graph.nodes].sort();

  const strongConnect = (v: string): void => {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    const neighbors = [...getOutNeighbors(graph, v)].sort();
    for (const w of neighbors) {
      if (!indices.has(w)) {
        strongConnect(w);
        const lowV = lowlink.get(v) ?? 0;
        const lowW = lowlink.get(w) ?? 0;
        lowlink.set(v, Math.min(lowV, lowW));
      } else if (onStack.has(w)) {
        const lowV = lowlink.get(v) ?? 0;
        const idxW = indices.get(w) ?? 0;
        lowlink.set(v, Math.min(lowV, idxW));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component: string[] = [];
      while (true) {
        const w = stack.pop();
        if (w === undefined) break;
        onStack.delete(w);
        component.push(w);
        if (w === v) break;
      }
      sccs.push(component);
    }
  };

  for (const node of sortedNodes) {
    if (!indices.has(node)) {
      strongConnect(node);
    }
  }

  return sccs;
};

const RUNTIME_IMPORT_TYPES: ReadonlySet<EdgeType> = new Set(['IMPORTS_RUNTIME']);
const SYMBOL_CALL_TYPES: ReadonlySet<EdgeType> = new Set(['CALLS']);

const formatFileLabel = (nodeId: string): string =>
  nodeId.startsWith('file:') ? nodeId.slice(5) : nodeId;

export const detectCircularDependencies = (
  fileNodeIds: readonly string[],
  edges: readonly CodeEdge[]
): readonly Finding[] => {
  // Strictly check IMPORTS_RUNTIME (never IMPORTS_TYPE) to avoid false TS type-cycle alarms
  const runtimeImportGraph = buildGraph(fileNodeIds, edges, RUNTIME_IMPORT_TYPES);
  const sccs = findStronglyConnectedComponents(runtimeImportGraph);

  const findings: Finding[] = [];
  for (const scc of sccs) {
    if (scc.length <= 1) continue;
    const sortedMembers = [...scc].map(formatFileLabel).sort();
    findings.push({
      id: `cycle:import:${sortedMembers.join('->')}`,
      targetId: `file:${sortedMembers[0] ?? ''}`,
      category: 'CIRCULAR_DEP',
      severity: 'HIGH',
      title: `Runtime circular import (${sortedMembers.length} files)`,
      detail: `Runtime import cycle detected among: ${sortedMembers.join(' <-> ')}`,
      source: 'STATIC',
    });
  }

  return findings;
};

/**
 * Phase 2 Primitive: Returns symbol IDs ordered leaves-first (callees before callers)
 * so the Small LLM can summarize leaf functions first and propagate 1-line summaries upward.
 */
export const topologicalOrderLeavesFirst = (
  symbolIds: readonly string[],
  edges: readonly CodeEdge[]
): readonly string[] => {
  const callGraph = buildGraph(symbolIds, edges, SYMBOL_CALL_TYPES);
  const sccs = findStronglyConnectedComponents(callGraph);
  // Tarjan emits sink SCCs first; flatten deterministically
  return sccs.flatMap((scc) => [...scc].sort());
};

export const computeTopologicalWaves = (
  symbolIds: readonly string[],
  edges: readonly CodeEdge[]
): readonly (readonly string[])[] => {
  const callGraph = buildGraph(symbolIds, edges, SYMBOL_CALL_TYPES);
  const sccs = findStronglyConnectedComponents(callGraph);

  const nodeToScc = new Map<string, number>();
  sccs.forEach((scc, idx) => {
    for (const id of scc) nodeToScc.set(id, idx);
  });

  const sccWave = new Array<number>(sccs.length).fill(0);
  // Tarjan emits sink SCCs first: every edge sccIdx -> targetSccIdx has targetSccIdx < sccIdx
  for (let sccIdx = 0; sccIdx < sccs.length; sccIdx++) {
    let maxChildWave = -1;
    for (const nodeId of sccs[sccIdx] ?? []) {
      for (const targetId of getOutNeighbors(callGraph, nodeId)) {
        const targetScc = nodeToScc.get(targetId);
        if (targetScc !== undefined && targetScc !== sccIdx) {
          maxChildWave = Math.max(maxChildWave, sccWave[targetScc] ?? 0);
        }
      }
    }
    sccWave[sccIdx] = maxChildWave + 1;
  }

  const waves: string[][] = [];
  for (let sccIdx = 0; sccIdx < sccs.length; sccIdx++) {
    const w = sccWave[sccIdx] ?? 0;
    while (waves.length <= w) waves.push([]);
    waves[w]?.push(...(sccs[sccIdx] ?? []));
  }

  return waves.map((w) => w.sort()).filter((w) => w.length > 0);
};