import {
  Node,
  SourceFile,
  SyntaxKind,
} from 'ts-morph';
import { type CodeSymbol, makeSymbolId } from '../../domain/ir.js';
import {
  computeAstHash,
  printClassSignature,
  printEnumSignature,
  printFunctionSignature,
  printInterfaceSignature,
  printTypeAliasSignature,
  printVariableFunctionSignature,
  printVariableValueSignature,
} from './signature-printer.js';

export interface FileSymbolExtraction {
  readonly symbols: readonly CodeSymbol[];
  readonly nodeToSymbolId: ReadonlyMap<Node, string>;
  readonly declarationToSymbolId: ReadonlyMap<Node, string>;
  readonly todoCount: number;
}

const hasDeprecatedTag = (node: Node): boolean => {
  if (!Node.isJSDocable(node)) return false;
  return node
    .getJsDocs()
    .some((doc) => doc.getTags().some((tag) => tag.getTagName() === 'deprecated'));
};

const countTodoComments = (sourceFile: SourceFile): number => {
  const matches = sourceFile
    .getFullText()
    .match(/\/\/[^\n]*\b(TODO|FIXME|HACK)\b|\/\*[\s\S]*?\b(TODO|FIXME|HACK)\b[\s\S]*?\*\//gi);
  return matches ? matches.length : 0;
};

export const extractSymbolsFromFile = (
  sourceFile: SourceFile,
  relPath: string
): FileSymbolExtraction => {
  const symbols: CodeSymbol[] = [];
  const nodeToSymbolId = new Map<Node, string>();
  const declarationToSymbolId = new Map<Node, string>();

  const registerSymbol = (
    astNode: Node,
    declNode: Node,
    sym: Omit<CodeSymbol, 'isReachableProd' | 'isReachableTest' | 'semantic'>
  ): void => {
    const fullSym: CodeSymbol = {
      ...sym,
      isReachableProd: false,
      isReachableTest: false,
      semantic: null,
    };
    symbols.push(fullSym);
    nodeToSymbolId.set(astNode, fullSym.id);
    declarationToSymbolId.set(declNode, fullSym.id);
  };

  // 1. Top-level Functions
  for (const fn of sourceFile.getFunctions()) {
    const name = fn.getName();
    if (!name) continue;
    registerSymbol(fn, fn, {
      id: makeSymbolId(relPath, name),
      filePath: relPath,
      kind: 'function',
      name,
      qualifiedName: name,
      signature: printFunctionSignature(fn),
      astHash: computeAstHash(fn),
      isExported: fn.isExported() || fn.isDefaultExport(),
      isDeprecated: hasDeprecatedTag(fn),
      locStart: fn.getStartLineNumber(),
      locEnd: fn.getEndLineNumber(),
    });
  }

  // 2. Top-level Arrow Functions / Function Expressions assigned to variables
  for (const stmt of sourceFile.getVariableStatements()) {
    const stmtExported = stmt.isExported() || stmt.isDefaultExport();
    const stmtDeprecated = hasDeprecatedTag(stmt);
    for (const decl of stmt.getDeclarations()) {
      const init = decl.getInitializer();
      const name = decl.getName();
      if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
        registerSymbol(init, decl, {
          id: makeSymbolId(relPath, name),
          filePath: relPath,
          kind: 'function',
          name,
          qualifiedName: name,
          signature: printVariableFunctionSignature(decl, init),
          astHash: computeAstHash(decl),
          isExported: stmtExported,
          isDeprecated: stmtDeprecated || hasDeprecatedTag(decl),
          locStart: decl.getStartLineNumber(),
          locEnd: decl.getEndLineNumber(),
        });
      } else if (stmtExported) {
        registerSymbol(decl, decl, {
          id: makeSymbolId(relPath, name),
          filePath: relPath,
          kind: 'variable',
          name,
          qualifiedName: name,
          signature: printVariableValueSignature(decl),
          astHash: computeAstHash(decl),
          isExported: true,
          isDeprecated: stmtDeprecated || hasDeprecatedTag(decl),
          locStart: decl.getStartLineNumber(),
          locEnd: decl.getEndLineNumber(),
        });
      }
    }
  }

  // 3. Classes & Methods
  for (const cls of sourceFile.getClasses()) {
    const clsName = cls.getName();
    if (!clsName) continue;
    const clsExported = cls.isExported() || cls.isDefaultExport();
    registerSymbol(cls, cls, {
      id: makeSymbolId(relPath, clsName),
      filePath: relPath,
      kind: 'class',
      name: clsName,
      qualifiedName: clsName,
      signature: printClassSignature(cls),
      astHash: computeAstHash(cls),
      isExported: clsExported,
      isDeprecated: hasDeprecatedTag(cls),
      locStart: cls.getStartLineNumber(),
      locEnd: cls.getEndLineNumber(),
    });

    for (const method of cls.getMethods()) {
      const methodName = method.getName();
      const qualified = `${clsName}.${methodName}`;
      const isPublic =
        !method.hasModifier(SyntaxKind.PrivateKeyword) &&
        !method.hasModifier(SyntaxKind.ProtectedKeyword);
      registerSymbol(method, method, {
        id: makeSymbolId(relPath, qualified),
        filePath: relPath,
        kind: 'method',
        name: methodName,
        qualifiedName: qualified,
        signature: printFunctionSignature(method, qualified),
        astHash: computeAstHash(method),
        isExported: clsExported && isPublic,
        isDeprecated: hasDeprecatedTag(method),
        locStart: method.getStartLineNumber(),
        locEnd: method.getEndLineNumber(),
      });
    }
  }

  // 4. Interfaces
  for (const iface of sourceFile.getInterfaces()) {
    const name = iface.getName();
    registerSymbol(iface, iface, {
      id: makeSymbolId(relPath, name),
      filePath: relPath,
      kind: 'interface',
      name,
      qualifiedName: name,
      signature: printInterfaceSignature(iface),
      astHash: computeAstHash(iface),
      isExported: iface.isExported(),
      isDeprecated: hasDeprecatedTag(iface),
      locStart: iface.getStartLineNumber(),
      locEnd: iface.getEndLineNumber(),
    });
  }

  // 5. Type Aliases
  for (const alias of sourceFile.getTypeAliases()) {
    const name = alias.getName();
    registerSymbol(alias, alias, {
      id: makeSymbolId(relPath, name),
      filePath: relPath,
      kind: 'type',
      name,
      qualifiedName: name,
      signature: printTypeAliasSignature(alias),
      astHash: computeAstHash(alias),
      isExported: alias.isExported(),
      isDeprecated: hasDeprecatedTag(alias),
      locStart: alias.getStartLineNumber(),
      locEnd: alias.getEndLineNumber(),
    });
  }

  // 6. Enums
  for (const en of sourceFile.getEnums()) {
    const name = en.getName();
    registerSymbol(en, en, {
      id: makeSymbolId(relPath, name),
      filePath: relPath,
      kind: 'enum',
      name,
      qualifiedName: name,
      signature: printEnumSignature(en),
      astHash: computeAstHash(en),
      isExported: en.isExported(),
      isDeprecated: hasDeprecatedTag(en),
      locStart: en.getStartLineNumber(),
      locEnd: en.getEndLineNumber(),
    });
  }

  return {
    symbols,
    nodeToSymbolId,
    declarationToSymbolId,
    todoCount: countTodoComments(sourceFile),
  };
};