import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  computeImpactRadius,
  filterFindings,
  queryModuleCodemap,
  searchCodemap,
  traceCallFlow,
} from '../../domain/harness/queries.js';
import type { CodebaseSnapshot } from '../../ports/store.port.js';

export const createCodemapMcpServer = (
  loadSnapshot: () => CodebaseSnapshot
): McpServer => {
  const server = new McpServer({
    name: 'codemap',
    version: '0.1.0',
  });

  server.registerTool(
    'get_module_codemap',
    {
      description:
        'Returns the compressed pseudocode, exact signatures, call edges, callers, and findings for a single TypeScript file.',
      inputSchema: {
        filePath: z.string().describe('Repo-relative file path, e.g. "src/cli/main.ts"'),
      },
    },
    async ({ filePath }) => {
      const snapshot = loadSnapshot();
      const block = queryModuleCodemap(snapshot, filePath);
      return {
        content: [
          {
            type: 'text',
            text: block ?? `Module not found in index: ${filePath}`,
          },
        ],
      };
    }
  );

  server.registerTool(
    'trace_flow',
    {
      description:
        'Traces downstream CALLS/REFERENCES edges from a symbol or route ID and returns an execution narrative + Mermaid sequence diagram.',
      inputSchema: {
        symbolId: z.string().describe('Symbol ID, e.g. "src/cli/main.ts#run"'),
        maxDepth: z.number().int().min(1).max(8).optional(),
      },
    },
    async ({ symbolId, maxDepth }) => {
      const snapshot = loadSnapshot();
      const trace = traceCallFlow(snapshot, symbolId, maxDepth ?? 4);
      return {
        content: [
          {
            type: 'text',
            text: [
              trace.narrative,
              '',
              '```mermaid',
              trace.sequenceMermaid,
              '```',
            ].join('\n'),
          },
        ],
      };
    }
  );

  server.registerTool(
    'impact_radius',
    {
      description:
        'Finds every upstream caller, test, and API route affected by modifying a symbol.',
      inputSchema: {
        symbolId: z.string().describe('Symbol ID to inspect before refactoring'),
        maxDepth: z.number().int().min(1).max(10).optional(),
      },
    },
    async ({ symbolId, maxDepth }) => {
      const snapshot = loadSnapshot();
      const impact = computeImpactRadius(snapshot, symbolId, maxDepth ?? 5);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(impact, null, 2),
          },
        ],
      };
    }
  );

  server.registerTool(
    'list_findings',
    {
      description:
        'Lists detected issues, misalignments, dead code, abandoned modules, semantic clones, circular deps, and architecture violations.',
      inputSchema: {
        category: z
          .enum([
            'DEAD_CODE',
            'TEST_ONLY_CODE',
            'ABANDONED',
            'CIRCULAR_DEP',
            'ARCH_VIOLATION',
            'ISSUE',
            'MISALIGNMENT',
            'SEMANTIC_CLONE',
          ])
          .optional(),
        severity: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
      },
    },
    async ({ category, severity }) => {
      const snapshot = loadSnapshot();
      const items = filterFindings(snapshot, category, severity);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(items, null, 2),
          },
        ],
      };
    }
  );

  server.registerTool(
    'search_codemap',
    {
      description:
        'Searches symbols across the codebase by name, signature, intent, or pseudocode keywords.',
      inputSchema: {
        query: z.string().describe('Keywords to search for'),
        limit: z.number().int().min(1).max(50).optional(),
      },
    },
    async ({ query, limit }) => {
      const snapshot = loadSnapshot();
      const hits = searchCodemap(snapshot, query, limit ?? 20);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(hits, null, 2),
          },
        ],
      };
    }
  );

  return server;
};

export const serveMcpStdio = async (
  loadSnapshot: () => CodebaseSnapshot
): Promise<void> => {
  const server = createCodemapMcpServer(loadSnapshot);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Diagnostics MUST go to stderr so stdout remains clean JSON-RPC
  console.error('[codemap:mcp] stdio server listening');
};