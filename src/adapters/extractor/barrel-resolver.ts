import { Symbol as TsMorphSymbol, ts, TypeChecker } from 'ts-morph';

/**
 * Unwraps alias chains (e.g. `export { Foo } from './foo'` in barrel `index.ts`)
 * to the true defining symbol so graph edges point to real implementations.
 */
export const resolveTrueSymbol = (
  symbol: TsMorphSymbol | undefined,
  checker: TypeChecker
): TsMorphSymbol | undefined => {
  if (!symbol) return undefined;

  let current: TsMorphSymbol = symbol;
  const visited = new Set<TsMorphSymbol>();

  for (let hop = 0; hop < 12; hop++) {
    if (visited.has(current)) break;
    visited.add(current);

    if (!current.isAlias()) {
      return current;
    }

    try {
      const aliased = checker.getAliasedSymbol(current);
      if (!aliased || aliased === current) {
        return current;
      }
      current = aliased;
    } catch {
      // Unresolved ambient or broken alias: fall back to current symbol
      return current;
    }
  }

  return current;
};

const TYPE_ONLY_FLAGS =
  ts.SymbolFlags.Interface |
  ts.SymbolFlags.TypeAlias |
  ts.SymbolFlags.TypeParameter |
  ts.SymbolFlags.TypeLiteral;

const RUNTIME_VALUE_FLAGS =
  ts.SymbolFlags.Function |
  ts.SymbolFlags.Variable |
  ts.SymbolFlags.Class |
  ts.SymbolFlags.Enum |
  ts.SymbolFlags.ValueModule |
  ts.SymbolFlags.Method |
  ts.SymbolFlags.Property;

/**
 * Returns true if a resolved symbol exists purely at the TypeScript type level
 * (no runtime JS emit), even if the developer omitted `import type`.
 */
export const isTypeOnlySymbol = (symbol: TsMorphSymbol): boolean => {
  const flags = symbol.getFlags();
  const hasType = (flags & TYPE_ONLY_FLAGS) !== 0;
  const hasRuntime = (flags & RUNTIME_VALUE_FLAGS) !== 0;
  return hasType && !hasRuntime;
};