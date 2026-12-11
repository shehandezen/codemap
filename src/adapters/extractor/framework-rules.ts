// src/adapters/extractor/framework-rules.ts
import { Node, SourceFile, SyntaxKind, TypeChecker } from 'ts-morph';
import { type CodeEdge, makeRouteNodeId } from '../../domain/ir.js';
import { resolveTrueSymbol } from './barrel-resolver.js';

export interface FrameworkRuleContext {
  readonly sourceFile: SourceFile;
  readonly relPath: string;
  readonly checker: TypeChecker;
  readonly declarationToSymbolId: ReadonlyMap<Node, string>;
}

export type FrameworkRule = (ctx: FrameworkRuleContext) => readonly CodeEdge[];

const HTTP_VERBS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const ROUTE_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All']);
const CHAIN_HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all']);
const TRPC_PROCEDURE_METHODS = new Set(['query', 'mutation', 'subscription']);

export const nextJsRouterRule: FrameworkRule = ({
  sourceFile,
  relPath,
  declarationToSymbolId,
}) => {
  const edges: CodeEdge[] = [];
  const routeMatch = relPath.match(/(?:^|\/)app\/(.+)\/route\.[tj]sx?$/);
  if (routeMatch) {
    const routePath = `/${routeMatch[1]}`;
    for (const [name, declarations] of sourceFile.getExportedDeclarations()) {
      if (!HTTP_VERBS.has(name)) continue;
      for (const decl of declarations) {
        const symId = declarationToSymbolId.get(decl);
        if (symId) {
          edges.push({
            sourceId: makeRouteNodeId(`${name} ${routePath}`),
            targetId: symId,
            edgeType: 'HANDLES_ROUTE',
            line: decl.getStartLineNumber(),
            metadata: { framework: 'nextjs', method: name, path: routePath },
          });
        }
      }
    }
  }
  return edges;
};

export const decoratorControllerRule: FrameworkRule = ({
  sourceFile,
  declarationToSymbolId,
}) => {
  const edges: CodeEdge[] = [];
  for (const cls of sourceFile.getClasses()) {
    const ctrlDec = cls.getDecorator('Controller');
    if (!ctrlDec) continue;

    const baseArg = ctrlDec.getArguments()[0]?.getText().replace(/['"`]/g, '') ?? '';
    for (const method of cls.getMethods()) {
      for (const dec of method.getDecorators()) {
        const decName = dec.getName();
        if (!ROUTE_DECORATORS.has(decName)) continue;

        const subArg = dec.getArguments()[0]?.getText().replace(/['"`]/g, '') ?? '';
        const fullRoute = `/${[baseArg, subArg].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
        const symId = declarationToSymbolId.get(method);
        if (symId) {
          edges.push({
            sourceId: makeRouteNodeId(`${decName.toUpperCase()} ${fullRoute}`),
            targetId: symId,
            edgeType: 'HANDLES_ROUTE',
            line: method.getStartLineNumber(),
            metadata: {
              framework: 'decorator-controller',
              method: decName.toUpperCase(),
              path: fullRoute,
            },
          });
        }
      }
    }
  }
  return edges;
};

/**
 * Detects Express / Fastify / Hono route registrations:
 * e.g. `app.get('/users', authMiddleware, getUsers)`
 */
export const expressRouterRule: FrameworkRule = ({
  sourceFile,
  checker,
  declarationToSymbolId,
}) => {
  const edges: CodeEdge[] = [];

  for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();
    if (!Node.isPropertyAccessExpression(expr)) continue;

    const methodName = expr.getName();
    if (!CHAIN_HTTP_METHODS.has(methodName)) continue;

    const args = call.getArguments();
    const firstArg = args[0];
    if (!firstArg || !Node.isStringLiteral(firstArg)) continue;

    const routePath = firstArg.getLiteralText();
    if (!routePath.startsWith('/')) continue;

    for (const handlerArg of args.slice(1)) {
      const sym = resolveTrueSymbol(checker.getSymbolAtLocation(handlerArg), checker);
      for (const decl of sym?.getDeclarations() ?? []) {
        const symId = declarationToSymbolId.get(decl) ??
          (decl.getParent() ? declarationToSymbolId.get(decl.getParent()!) : undefined);
        if (symId) {
          edges.push({
            sourceId: makeRouteNodeId(`${methodName.toUpperCase()} ${routePath}`),
            targetId: symId,
            edgeType: 'HANDLES_ROUTE',
            line: call.getStartLineNumber(),
            metadata: {
              framework: 'http-router',
              method: methodName.toUpperCase(),
              path: routePath,
            },
          });
        }
      }
    }
  }

  return edges;
};

/**
 * Detects tRPC procedures: `publicProcedure.input(...).query(handler)`
 */
export const trpcProcedureRule: FrameworkRule = ({
  sourceFile,
  checker,
  declarationToSymbolId,
}) => {
  const edges: CodeEdge[] = [];

  for (const call of sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expr = call.getExpression();
    if (!Node.isPropertyAccessExpression(expr)) continue;

    const procType = expr.getName();
    if (!TRPC_PROCEDURE_METHODS.has(procType)) continue;
    if (!expr.getExpression().getText().toLowerCase().includes('procedure')) continue;

    const handlerArg = call.getArguments()[0];
    if (!handlerArg) continue;

    const sym = resolveTrueSymbol(checker.getSymbolAtLocation(handlerArg), checker);
    for (const decl of sym?.getDeclarations() ?? []) {
      const symId = declarationToSymbolId.get(decl) ??
        (decl.getParent() ? declarationToSymbolId.get(decl.getParent()!) : undefined);
      if (symId) {
        const propParent = call.getFirstAncestorByKind(SyntaxKind.PropertyAssignment);
        const procName = propParent?.getName() ?? `line_${call.getStartLineNumber()}`;
        edges.push({
          sourceId: makeRouteNodeId(`TRPC.${procType} ${procName}`),
          targetId: symId,
          edgeType: 'HANDLES_ROUTE',
          line: call.getStartLineNumber(),
          metadata: { framework: 'trpc', method: procType, path: procName },
        });
      }
    }
  }

  return edges;
};

export const DEFAULT_FRAMEWORK_RULES: readonly FrameworkRule[] = [
  nextJsRouterRule,
  decoratorControllerRule,
  expressRouterRule,
  trpcProcedureRule,
];