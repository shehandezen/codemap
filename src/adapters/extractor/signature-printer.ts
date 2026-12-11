import crypto from 'node:crypto';
import {
  ArrowFunction,
  ClassDeclaration,
  EnumDeclaration,
  FunctionDeclaration,
  FunctionExpression,
  InterfaceDeclaration,
  MethodDeclaration,
  Node,
  ts,
  TypeAliasDeclaration,
  VariableDeclaration,
} from 'ts-morph';

const printer = ts.createPrinter({
  removeComments: true,
  omitTrailingSemicolon: false,
});

/**
 * Computes a comment-insensitive, whitespace-normalized SHA-256 hash of a node.
 * Ensures Phase 2 LLM distillation is skipped when only comments or formatting change.
 */
export const computeAstHash = (node: Node): string => {
  const sourceFile = node.getSourceFile();
  const printed = printer.printNode(
    ts.EmitHint.Unspecified,
    node.compilerNode,
    sourceFile.compilerNode
  );
  const normalized = printed.replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
};

export const computeFileHash = (content: string): string =>
  crypto.createHash('sha256').update(content).digest('hex');

const formatParams = (
  params: readonly { getText(): string }[]
): string => params.map((p) => p.getText().replace(/\s+/g, ' ')).join(', ');

export const printFunctionSignature = (
  fn: FunctionDeclaration | MethodDeclaration,
  nameOverride?: string
): string => {
  const asyncPrefix = fn.isAsync() ? 'async ' : '';
  const name = nameOverride ?? fn.getName() ?? 'anonymous';
  const typeParams = fn.getTypeParameters().map((tp) => tp.getText());
  const generics = typeParams.length > 0 ? `<${typeParams.join(', ')}>` : '';
  const params = formatParams(fn.getParameters());
  const returnType = fn.getReturnType().getText(fn);
  return `${asyncPrefix}${name}${generics}(${params}): ${returnType}`;
};

export const printVariableFunctionSignature = (
  varDecl: VariableDeclaration,
  fn: ArrowFunction | FunctionExpression
): string => {
  const asyncPrefix = fn.isAsync() ? 'async ' : '';
  const name = varDecl.getName();
  const typeParams = fn.getTypeParameters().map((tp) => tp.getText());
  const generics = typeParams.length > 0 ? `<${typeParams.join(', ')}>` : '';
  const params = formatParams(fn.getParameters());
  const returnType = fn.getReturnType().getText(fn);
  return `${asyncPrefix}${name}${generics}(${params}): ${returnType}`;
};

export const printClassSignature = (cls: ClassDeclaration): string => {
  const abstractPrefix = cls.isAbstract() ? 'abstract ' : '';
  const name = cls.getName() ?? 'AnonymousClass';
  const typeParams = cls.getTypeParameters().map((tp) => tp.getText());
  const generics = typeParams.length > 0 ? `<${typeParams.join(', ')}>` : '';
  const ext = cls.getExtends()?.getText();
  const impls = cls.getImplements().map((i) => i.getText());
  const clauses = [
    ext ? `extends ${ext}` : '',
    impls.length > 0 ? `implements ${impls.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `${abstractPrefix}class ${name}${generics}${clauses ? ` ${clauses}` : ''}`;
};

export const printInterfaceSignature = (iface: InterfaceDeclaration): string => {
  const name = iface.getName();
  const typeParams = iface.getTypeParameters().map((tp) => tp.getText());
  const generics = typeParams.length > 0 ? `<${typeParams.join(', ')}>` : '';
  const members = iface
    .getMembers()
    .slice(0, 8)
    .map((m) => m.getText().replace(/\s+/g, ' ').replace(/;$/, ''));
  const suffix = iface.getMembers().length > 8 ? '; ...' : '';
  return `interface ${name}${generics} { ${members.join('; ')}${suffix} }`;
};

export const printTypeAliasSignature = (alias: TypeAliasDeclaration): string => {
  const name = alias.getName();
  const typeParams = alias.getTypeParameters().map((tp) => tp.getText());
  const generics = typeParams.length > 0 ? `<${typeParams.join(', ')}>` : '';
  const rawType = alias.getTypeNode()?.getText().replace(/\s+/g, ' ') ?? 'unknown';
  const compact = rawType.length > 160 ? `${rawType.slice(0, 157)}...` : rawType;
  return `type ${name}${generics} = ${compact}`;
};

export const printEnumSignature = (en: EnumDeclaration): string => {
  const members = en.getMembers().map((m) => m.getName()).join(' | ');
  return `enum ${en.getName()} { ${members} }`;
};

export const printVariableValueSignature = (varDecl: VariableDeclaration): string => {
  const name = varDecl.getName();
  const typeText = varDecl.getType().getText(varDecl).replace(/\s+/g, ' ');
  const compact = typeText.length > 140 ? `${typeText.slice(0, 137)}...` : typeText;
  return `const ${name}: ${compact}`;
};