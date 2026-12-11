import {
  Node,
  SourceFile,
  SyntaxKind,
  TypeChecker,
} from 'ts-morph';
import {
  type CodeEdge,
  makeFileNodeId,
} from '../../domain/ir.js';
import { isTypeOnlySymbol, resolveTrueSymbol } from './barrel-resolver.js';
import { isIgnoredFile, isInsideRepo, toRepoRelative } from './path-utils.js';

export interface EdgeExtractionContext {
  readonly repoRoot: string;
  readonly sourceFile: SourceFile;
  readonly relPath: string;
  readonly isTestFile: boolean;
  readonly checker: TypeChecker;
  readonly nodeToSymbolId: ReadonlyMap<Node, string>;
  readonly declarationToSymbolId: ReadonlyMap<Node, string>;
}

const findEnclosingSymbolId = (
  node: Node,
  nodeToSymbolId: ReadonlyMap<Node, string>
): string | undefined => {
  let current: Node | undefined = node;
  while (current) {
    const id = nodeToSymbolId.get(current);
    if (id) return id;
    current = current.getParent();
  }
  return undefined;
};

const resolveDeclarationSymbolId = (
  decl: Node,
  repoRoot: string,
  declarationToSymbolId: ReadonlyMap<Node, string>
): string | undefined => {
  const direct = declarationToSymbolId.get(decl);
  if (direct) return direct;

  // Handle declaration inside an arrow/function expression whose VariableDeclaration is registered
  const parent = decl.getParent();
  if (parent) {
    const fromParent = declarationToSymbolId.get(parent);
    if (fromParent) return fromParent;
  }

  const sf = decl.getSourceFile();
  const abs = sf.getFilePath();
  if (!isInsideRepo(repoRoot, abs)) return undefined;
  const rel = toRepoRelative(repoRoot, abs);
  if (isIgnoredFile(rel)) return undefined;

  return undefined;
};

export const extractEdgesFromFile = (ctx: EdgeExtractionContext): readonly CodeEdge[] => {
  const {
    repoRoot,
    sourceFile,
    relPath,
    isTestFile,
    checker,
    nodeToSymbolId,
    declarationToSymbolId,
  } = ctx;

  const edges: CodeEdge[] = [];
  const sourceFileId = makeFileNodeId(relPath);

  // 1. File-level IMPORTS (unwrapping barrels & separating runtime vs type-only)
  for (const imp of sourceFile.getImportDeclarations()) {
    const targetFile = imp.getModuleSpecifierSourceFile();
    if (!targetFile) continue;

    const absTarget = targetFile.getFilePath();
    if (!isInsideRepo(repoRoot, absTarget)) continue;
    const rawTargetRel = toRepoRelative(repoRoot, absTarget);
    if (isIgnoredFile(rawTargetRel)) continue;

    const explicitTypeOnly = imp.isTypeOnly();
    const resolvedTargets = new Map<string, boolean>(); // targetRelPath -> isRuntime

    const recordTarget = (declFile: SourceFile, runtime: boolean): void => {
      const abs = declFile.getFilePath();
      if (!isInsideRepo(repoRoot, abs)) return;
      const rel = toRepoRelative(repoRoot, abs);
      if (isIgnoredFile(rel) || rel === relPath) return;
      const prev = resolvedTargets.get(rel) ?? false;
      resolvedTargets.set(rel, prev || runtime);
    };

    const namedImports = imp.getNamedImports();
    const defaultImport = imp.getDefaultImport();
    const namespaceImport = imp.getNamespaceImport();

    if (namedImports.length === 0 && !defaultImport && !namespaceImport) {
      // Side-effect import: `import './polyfill'`
      recordTarget(targetFile, !explicitTypeOnly);
    }

    for (const named of namedImports) {
      const sym = resolveTrueSymbol(checker.getSymbolAtLocation(named.getNameNode()), checker);
      const decls = sym?.getDeclarations() ?? [];
      if (decls.length === 0) {
        recordTarget(targetFile, !explicitTypeOnly && !named.isTypeOnly());
        continue;
      }
      const isRuntime =
        !explicitTypeOnly &&
        !named.isTypeOnly() &&
        sym !== undefined &&
        !isTypeOnlySymbol(sym);

      for (const decl of decls) {
        recordTarget(decl.getSourceFile(), isRuntime);
      }
    }

    if (defaultImport) {
      const sym = resolveTrueSymbol(checker.getSymbolAtLocation(defaultImport), checker);
      const decls = sym?.getDeclarations() ?? [];
      const isRuntime =
        !explicitTypeOnly && sym !== undefined && !isTypeOnlySymbol(sym);
      if (decls.length === 0) {
        recordTarget(targetFile, !explicitTypeOnly);
      } else {
        for (const decl of decls) {
          recordTarget(decl.getSourceFile(), isRuntime);
        }
      }
    }

    if (namespaceImport) {
      recordTarget(targetFile, !explicitTypeOnly);
    }

    for (const [targetRel, isRuntime] of resolvedTargets) {
      edges.push({
        sourceId: sourceFileId,
        targetId: makeFileNodeId(targetRel),
        edgeType: isRuntime ? 'IMPORTS_RUNTIME' : 'IMPORTS_TYPE',
        line: imp.getStartLineNumber(),
      });
    }
  }

  // 2. Symbol-level CALLS (CallExpression + NewExpression)
  const callNodes = [
    ...sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression),
    ...sourceFile.getDescendantsOfKind(SyntaxKind.NewExpression),
  ];

  for (const callNode of callNodes) {
    const callerId = findEnclosingSymbolId(callNode, nodeToSymbolId) ?? sourceFileId;
    const expr = callNode.getExpression();
    const sym = resolveTrueSymbol(checker.getSymbolAtLocation(expr), checker);
    if (!sym) continue;

    for (const decl of sym.getDeclarations()) {
      const targetId = resolveDeclarationSymbolId(decl, repoRoot, declarationToSymbolId);
      if (!targetId || targetId === callerId) continue;

      edges.push({
        sourceId: callerId,
        targetId,
        edgeType: 'CALLS',
        line: callNode.getStartLineNumber(),
      });

      if (isTestFile && !isTestFilePathFromId(targetId)) {
        edges.push({
          sourceId: callerId,
          targetId,
          edgeType: 'TESTS',
          line: callNode.getStartLineNumber(),
        });
      }
    }
  }

  // 3. Class EXTENDS & IMPLEMENTS
  for (const cls of sourceFile.getClasses()) {
    const clsId = declarationToSymbolId.get(cls);
    if (!clsId) continue;

    const ext = cls.getExtends();
    if (ext) {
      const sym = resolveTrueSymbol(checker.getSymbolAtLocation(ext.getExpression()), checker);
      for (const decl of sym?.getDeclarations() ?? []) {
        const targetId = resolveDeclarationSymbolId(decl, repoRoot, declarationToSymbolId);
        if (targetId) {
          edges.push({
            sourceId: clsId,
            targetId,
            edgeType: 'EXTENDS',
            line: ext.getStartLineNumber(),
          });
        }
      }
    }

    for (const impl of cls.getImplements()) {
      const sym = resolveTrueSymbol(checker.getSymbolAtLocation(impl.getExpression()), checker);
      for (const decl of sym?.getDeclarations() ?? []) {
        const targetId = resolveDeclarationSymbolId(decl, repoRoot, declarationToSymbolId);
        if (targetId) {
          edges.push({
            sourceId: clsId,
            targetId,
            edgeType: 'IMPLEMENTS',
            line: impl.getStartLineNumber(),
          });
        }
      }
    }
  }

  // 4. Interface EXTENDS
  for (const iface of sourceFile.getInterfaces()) {
    const ifaceId = declarationToSymbolId.get(iface);
    if (!ifaceId) continue;
    for (const ext of iface.getExtends()) {
      const sym = resolveTrueSymbol(checker.getSymbolAtLocation(ext.getExpression()), checker);
      for (const decl of sym?.getDeclarations() ?? []) {
        const targetId = resolveDeclarationSymbolId(decl, repoRoot, declarationToSymbolId);
        if (targetId) {
          edges.push({
            sourceId: ifaceId,
            targetId,
            edgeType: 'EXTENDS',
            line: ext.getStartLineNumber(),
          });
        }
      }
    }
  }

  // 5. Runtime Value REFERENCES (callbacks, DI objects, exported arrays)
  const callExprSet = new Set<Node>(callNodes.map((c) => c.getExpression()));

  for (const ident of sourceFile.getDescendantsOfKind(SyntaxKind.Identifier)) {
    const parent = ident.getParent();
    if (!parent) continue;

    // Skip import/export specifiers (unused imports/re-exports must NOT mark targets reachable)
    if (
      Node.isImportSpecifier(parent) ||
      Node.isImportClause(parent) ||
      Node.isNamespaceImport(parent) ||
      Node.isExportSpecifier(parent)
    ) {
      continue;
    }

    // Skip declaration name sites themselves
    if (
      (Node.isFunctionDeclaration(parent) ||
        Node.isMethodDeclaration(parent) ||
        Node.isClassDeclaration(parent) ||
        Node.isInterfaceDeclaration(parent) ||
        Node.isTypeAliasDeclaration(parent) ||
        Node.isEnumDeclaration(parent) ||
        Node.isVariableDeclaration(parent) ||
        Node.isParameterDeclaration(parent) ||
        Node.isPropertyDeclaration(parent)) &&
      parent.getNameNode() === ident
    ) {
      continue;
    }

    // Skip pure type positions
    if (ident.getFirstAncestor(Node.isTypeNode)) {
      continue;
    }

    // Skip direct CallExpression targets (already recorded as CALLS)
    if (
      callExprSet.has(ident) ||
      (Node.isPropertyAccessExpression(parent) &&
        callExprSet.has(parent) &&
        parent.getNameNode() === ident)
    ) {
      continue;
    }

    const referencerId = findEnclosingSymbolId(ident, nodeToSymbolId) ?? sourceFileId;
    const sym = resolveTrueSymbol(checker.getSymbolAtLocation(ident), checker);
    if (!sym) continue;

    for (const decl of sym.getDeclarations()) {
      const targetId = resolveDeclarationSymbolId(decl, repoRoot, declarationToSymbolId);
      if (!targetId || targetId === referencerId) continue;

      edges.push({
        sourceId: referencerId,
        targetId,
        edgeType: 'REFERENCES',
        line: ident.getStartLineNumber(),
      });

      if (isTestFile && !isTestFilePathFromId(targetId)) {
        edges.push({
          sourceId: referencerId,
          targetId,
          edgeType: 'TESTS',
          line: ident.getStartLineNumber(),
        });
      }
    }
  }

  // 6. JSX Component References (<UserCard />, <UI.Button>)
  const jsxTags = [
    ...sourceFile
      .getDescendantsOfKind(SyntaxKind.JsxOpeningElement)
      .map((el) => el.getTagNameNode()),
    ...sourceFile
      .getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement)
      .map((el) => el.getTagNameNode()),
  ];

  for (const tagNode of jsxTags) {
    const tagText = tagNode.getText();
    // Skip intrinsic lowercase HTML/SVG tags like <div>, <span>
    if (!tagText || tagText[0] === tagText[0]?.toLowerCase()) continue;

    const referencerId = findEnclosingSymbolId(tagNode, nodeToSymbolId) ?? sourceFileId;
    const sym = resolveTrueSymbol(checker.getSymbolAtLocation(tagNode), checker);
    if (!sym) continue;

    for (const decl of sym.getDeclarations()) {
      const targetId = resolveDeclarationSymbolId(decl, repoRoot, declarationToSymbolId);
      if (!targetId || targetId === referencerId) continue;

      edges.push({
        sourceId: referencerId,
        targetId,
        edgeType: 'REFERENCES',
        line: tagNode.getStartLineNumber(),
      });
    }
  }


  return edges;
};

const isTestFilePathFromId = (symbolId: string): boolean => {
  const filePart = symbolId.split('#')[0] ?? '';
  return /\.(test|spec)\.[cm]?[tj]sx?$/.test(filePart) || filePart.includes('__tests__/');
};