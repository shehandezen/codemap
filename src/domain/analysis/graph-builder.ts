import type { CodeEdge, EdgeType } from '../ir.js';

export interface AdjacencyGraph {
  readonly nodes: ReadonlySet<string>;
  readonly out: ReadonlyMap<string, ReadonlySet<string>>;
  readonly in: ReadonlyMap<string, ReadonlySet<string>>;
}

const EMPTY_SET: ReadonlySet<string> = new Set();

export const getOutNeighbors = (
  graph: AdjacencyGraph,
  nodeId: string
): ReadonlySet<string> => graph.out.get(nodeId) ?? EMPTY_SET;

export const getInNeighbors = (
  graph: AdjacencyGraph,
  nodeId: string
): ReadonlySet<string> => graph.in.get(nodeId) ?? EMPTY_SET;

export const buildGraph = (
  nodeIds: Iterable<string>,
  edges: readonly CodeEdge[],
  allowedTypes?: ReadonlySet<EdgeType>
): AdjacencyGraph => {
  const nodes = new Set<string>(nodeIds);
  const out = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  const ensureNode = (id: string): void => {
    if (!nodes.has(id)) nodes.add(id);
  };

  for (const edge of edges) {
    if (allowedTypes && !allowedTypes.has(edge.edgeType)) continue;

    ensureNode(edge.sourceId);
    ensureNode(edge.targetId);

    let outSet = out.get(edge.sourceId);
    if (!outSet) {
      outSet = new Set<string>();
      out.set(edge.sourceId, outSet);
    }
    outSet.add(edge.targetId);

    let inSet = incoming.get(edge.targetId);
    if (!inSet) {
      inSet = new Set<string>();
      incoming.set(edge.targetId, inSet);
    }
    inSet.add(edge.sourceId);
  }

  return { nodes, out, in: incoming };
};