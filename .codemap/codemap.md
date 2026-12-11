# CODEBASE REPRESENTATION MAP
> Files: 41 | Symbols: 179 | Edges: 393 | Findings: 51

## MODULE: src/adapters/extractor/barrel-resolver.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL resolveTrueSymbol (function, L7-37, prod)
    #Sig: resolveTrueSymbol(symbol: TsMorphSymbol | undefined, checker: TypeChecker): TsMorphSymbol | undefined
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile]
    #Intent: Unwraps symbol alias chains to locate the true defining symbol.
    #Pseudo:
      1. IF symbol is falsy RETURN undefined
      2. MUTATE current = symbol and initialize visited Set
      3. LOOP up to 12 hops
      4. IF visited contains current BREAK loop
      5. MUTATE add current to visited
      6. IF current is not alias RETURN current
      7. TRY get aliased symbol via checker, handle errors by returning current
  SYMBOL isTypeOnlySymbol (function, L58-63, prod)
    #Sig: isTypeOnlySymbol(symbol: TsMorphSymbol): boolean
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile]
    #Intent: Determines if a symbol exists purely at the TypeScript type level without runtime emit.
    #Pseudo:
      1. MUTATE flags = symbol.getFlags()
      2. MUTATE hasType = flags & TYPE_ONLY_FLAGS non-zero
      3. MUTATE hasRuntime = flags & RUNTIME_VALUE_FLAGS non-zero
      4. RETURN hasType AND NOT hasRuntime

## MODULE: src/adapters/extractor/edge-extractor.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/ir.ts, src/adapters/extractor/barrel-resolver.ts, src/adapters/extractor/path-utils.ts]
  SYMBOL EdgeExtractionContext (interface, L14-22, unreached)
    #Sig: interface EdgeExtractionContext { readonly repoRoot: string; readonly sourceFile: SourceFile; readonly relPath: string; readonly isTestFile: boolean; readonly checker: TypeChecker; readonly nodeToSymbolId: ReadonlyMap<Node, string>; readonly declarationToSymbolId: ReadonlyMap<Node, string> }
  SYMBOL findEnclosingSymbolId (function, L24-35, prod)
    #Sig: findEnclosingSymbolId(node: Node, nodeToSymbolId: ReadonlyMap<Node, string>): string | undefined
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile]
    #Intent: Traverses parent nodes to find the enclosing symbol ID from a map.
    #Pseudo:
      1. MUTATE current = node
      2. LOOP while current is truthy
      3. MUTATE id = nodeToSymbolId.get(current)
      4. IF id is truthy RETURN id
      5. MUTATE current = current.getParent()
      6. RETURN undefined
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/edge-extractor.ts#findEnclosingSymbolId and src/adapters/extractor/edge-extractor.ts#resolveDeclarationSymbolId share 92.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL resolveDeclarationSymbolId (function, L37-59, prod)
    #Sig: resolveDeclarationSymbolId(decl: Node, repoRoot: string, declarationToSymbolId: ReadonlyMap<Node, string>): string | undefined
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#isInsideRepo, CALLS->src/adapters/extractor/path-utils.ts#toRepoRelative, CALLS->src/adapters/extractor/path-utils.ts#isIgnoredFile]
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile]
    #Intent: Resolves the symbol identifier for a declaration node if present within the map or its parent.
    #Pseudo:
      1. MUTATE direct = lookup decl in declarationToSymbolId map.
      2. IF direct exists, RETURN direct.
      3. MUTATE parent = get parent of decl.
      4. IF parent exists, lookup parent in declarationToSymbolId and RETURN if found.
      5. MUTATE abs = get file path from decl source file.
      6. IF abs is not inside repoRoot, RETURN undefined.
      7. MUTATE rel = convert abs to repo-relative path.
      8. IF rel is an ignored file, RETURN undefined.
      9. RETURN undefined.
  SYMBOL extractEdgesFromFile (function, L61-318, prod)
    #Sig: extractEdgesFromFile(ctx: EdgeExtractionContext): readonly CodeEdge[]
    #Edges: [CALLS->src/domain/ir.ts#makeFileNodeId, CALLS->src/adapters/extractor/path-utils.ts#isInsideRepo, CALLS->src/adapters/extractor/path-utils.ts#toRepoRelative, CALLS->src/adapters/extractor/path-utils.ts#isIgnoredFile, CALLS->src/adapters/extractor/barrel-resolver.ts#resolveTrueSymbol, CALLS->src/adapters/extractor/barrel-resolver.ts#isTypeOnlySymbol, CALLS->src/adapters/extractor/edge-extractor.ts#findEnclosingSymbolId, CALLS->src/adapters/extractor/edge-extractor.ts#resolveDeclarationSymbolId, CALLS->src/adapters/extractor/edge-extractor.ts#isTestFilePathFromId]
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Extracts code edges representing imports, calls, class inheritance, and interface extensions from a source file.
    #Pseudo:
      1. MUTATE edges: initialize as an empty array and construct sourceFileId from relative path.
      2. LOOP through import declarations in the source file, unwrapping targets and determining runtime versus type-only status.
      3. LOOP through call and new expressions in the source file, mapping callers and declaration targets to create CALLS and TESTS edges.
      4. LOOP through class declarations to find extends and implements relationships, creating EXTENDS and IMPLEMENTS edges.
      5. LOOP through interface declarations to find extends relationships, creating EXTENDS edges.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile and src/adapters/extractor/framework-rules.ts#nextJsRouterRule share 90.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile and src/adapters/extractor/framework-rules.ts#decoratorControllerRule share 91.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile and src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile share 90.8% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL isTestFilePathFromId (function, L320-323, prod)
    #Sig: isTestFilePathFromId(symbolId: string): boolean
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile]
    #Intent: Checks if a symbol ID originates from a test file path.
    #Pseudo:
      1. MUTATE filePart = symbolId split by hash or empty string
      2. RETURN test file regex test on filePart OR filePart includes __tests__/
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/edge-extractor.ts#isTestFilePathFromId and src/adapters/extractor/path-utils.ts#isTestFilePath share 90.4% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/extractor/framework-rules.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/ir.ts]
  SYMBOL FrameworkRuleContext (interface, L4-8, unreached)
    #Sig: interface FrameworkRuleContext { readonly sourceFile: SourceFile; readonly relPath: string; readonly declarationToSymbolId: ReadonlyMap<Node, string> }
  SYMBOL FrameworkRule (type, L10-10, unreached)
    #Sig: type FrameworkRule = (ctx: FrameworkRuleContext) => readonly CodeEdge[]
  SYMBOL nextJsRouterRule (function, L18-44, prod)
    #Sig: nextJsRouterRule({ sourceFile, relPath, declarationToSymbolId, }): CodeEdge[]
    #Edges: [CALLS->src/domain/ir.ts#makeRouteNodeId]
    #Intent: Detects Next.js App Router route handlers and returns route mapping code edges.
    #Pseudo:
      1. MUTATE edges to an empty array.
      2. MATCH relPath against Next.js route file regex.
      3. IF matched, LOOP through exported declarations matching HTTP verbs.
      4. CALL makeRouteNodeId and construct CodeEdge for each matching declaration, pushing to edges.
      5. RETURN edges.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/framework-rules.ts#nextJsRouterRule and src/adapters/extractor/framework-rules.ts#decoratorControllerRule share 94.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL decoratorControllerRule (function, L49-80, prod)
    #Sig: decoratorControllerRule({ sourceFile, declarationToSymbolId, }): CodeEdge[]
    #Edges: [CALLS->src/domain/ir.ts#makeRouteNodeId]
    #Intent: Detects NestJS or routing-controllers decorator endpoints and generates corresponding route code edges.
    #Pseudo:
      1. MUTATE edges to an empty array.
      2. LOOP through each class in sourceFile.
      3. IF class lacks Controller decorator, continue.
      4. LOOP through each method and its decorators, filtering for route decorators.
      5. CALL makeRouteNodeId and construct CodeEdge, pushing to edges.
      6. RETURN edges.
  SYMBOL DEFAULT_FRAMEWORK_RULES (variable, L82-85, prod)
    #Sig: const DEFAULT_FRAMEWORK_RULES: readonly FrameworkRule[]

## MODULE: src/adapters/extractor/path-utils.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL toPosixPath (function, L3-3, prod)
    #Sig: toPosixPath(p: string): string
    #CalledBy: [src/adapters/extractor/path-utils.ts#toRepoRelative, src/adapters/extractor/path-utils.ts#isIgnoredFile, src/adapters/extractor/path-utils.ts#isTestFilePath, src/adapters/extractor/path-utils.ts#matchSimpleGlob, src/adapters/extractor/path-utils.ts#isEntryPointPath]
    #Intent: Converts file path separators to POSIX forward slashes.
    #Pseudo:
      1. MUTATE parts = p split by path.sep
      2. RETURN parts joined by /
  SYMBOL toRepoRelative (function, L5-6, prod)
    #Sig: toRepoRelative(repoRoot: string, absPath: string): string
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#toPosixPath]
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#resolveDeclarationSymbolId, src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile, src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Converts an absolute path to a POSIX repository-relative path.
    #Pseudo:
      1. RESOLVE repoRoot and absPath.
      2. COMPUTE relative path between repoRoot and absPath.
      3. CALL toPosixPath on the relative path and RETURN it.
  SYMBOL isInsideRepo (function, L8-11, prod)
    #Sig: isInsideRepo(repoRoot: string, absPath: string): boolean
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#resolveDeclarationSymbolId, src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile, src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Determines if an absolute path resides inside the repository root.
    #Pseudo:
      1. MUTATE rel = relative path from resolved repoRoot to resolved absPath
      2. RETURN rel is not empty AND does not start with .. AND is not absolute
  SYMBOL isIgnoredFile (function, L13-30, prod)
    #Sig: isIgnoredFile(relPath: string, extraIgnore: readonly string[] = []): boolean
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#toPosixPath, CALLS->src/adapters/extractor/path-utils.ts#matchSimpleGlob]
    #CalledBy: [src/adapters/extractor/edge-extractor.ts#resolveDeclarationSymbolId, src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile, src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Determines whether a given relative file path should be ignored according to standard exclusions and extra patterns.
    #Pseudo:
      1. MUTATE normalized path using POSIX path separators.
      2. IF normalized path contains or starts with node_modules, dist, build, or ends with .d.ts return true.
      3. RETURN whether any extra ignore pattern matches the normalized path.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/path-utils.ts#isIgnoredFile and src/adapters/extractor/path-utils.ts#isTestFilePath share 90.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/path-utils.ts#isIgnoredFile and src/adapters/extractor/path-utils.ts#isEntryPointPath share 91.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL isTestFilePath (function, L32-38, prod)
    #Sig: isTestFilePath(relPath: string): boolean
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#toPosixPath]
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Determines whether a given relative file path points to a test file or directory.
    #Pseudo:
      1. CALL toPosixPath with relPath.
      2. RETURN boolean indicating if path matches test directory or file extension patterns.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/path-utils.ts#isTestFilePath and src/adapters/extractor/path-utils.ts#isEntryPointPath share 92.6% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL matchSimpleGlob (function, L40-47, prod)
    #Sig: matchSimpleGlob(target: string, pattern: string): boolean
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#toPosixPath]
    #CalledBy: [src/adapters/extractor/path-utils.ts#isIgnoredFile, src/adapters/extractor/path-utils.ts#isEntryPointPath, src/domain/analysis/boundaries.ts#checkBoundaryRules]
    #Intent: Tests if a target path matches a simple glob pattern.
    #Pseudo:
      1. CALL toPosixPath with pattern and escape special regex characters.
      2. REPLACE glob wildcards with corresponding regular expression segments.
      3. RETURN result of testing target against the generated RegExp.
  SYMBOL isEntryPointPath (function, L49-63, prod)
    #Sig: isEntryPointPath(relPath: string, entryGlobs: readonly string[] = []): boolean
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#toPosixPath, CALLS->src/adapters/extractor/path-utils.ts#matchSimpleGlob]
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Determines if a given relative file path represents an entry point based on globs and standard naming conventions.
    #Pseudo:
      1. MUTATE normalized path using POSIX path separators.
      2. IF normalized path matches any entry glob return true.
      3. RETURN true if path matches common entry point regex patterns, otherwise false.

## MODULE: src/adapters/extractor/signature-printer.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL computeAstHash (function, L25-34, prod)
    #Sig: computeAstHash(node: Node): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Computes a normalized, comment-insensitive SHA-256 hash of an AST node.
    #Pseudo:
      1. MUTATE sourceFile = node.getSourceFile()
      2. MUTATE printed = printer.printNode for compiler node
      3. MUTATE normalized = printed with whitespace replaced and trimmed
      4. RETURN sha256 hex digest of normalized
  SYMBOL computeFileHash (function, L36-37, prod)
    #Sig: computeFileHash(content: string): string
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Computes the SHA-256 hash of file content string.
    #Pseudo:
      1. RETURN sha256 hex digest of content
  SYMBOL formatParams (function, L39-41, prod)
    #Sig: formatParams(params: readonly { getText(): string }[]): string
    #CalledBy: [src/adapters/extractor/signature-printer.ts#printFunctionSignature, src/adapters/extractor/signature-printer.ts#printVariableFunctionSignature]
    #Intent: Format a collection of parameters into a single normalized comma-separated string.
    #Pseudo:
      1. CALL params.map to transform each parameter using getText and normalize whitespace.
      2. CALL join with ', ' to concatenate the mapped parameters.
      3. RETURN the resulting string.
  SYMBOL printFunctionSignature (function, L43-54, prod)
    #Sig: printFunctionSignature(fn: FunctionDeclaration | MethodDeclaration, nameOverride?: string): string
    #Edges: [CALLS->src/adapters/extractor/signature-printer.ts#formatParams]
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Builds and returns a string representation of a function or method signature.
    #Pseudo:
      1. DETERMINE async prefix and function name.
      2. COLLECT and format type parameters and parameters.
      3. RETRIEVE return type text.
      4. RETURN concatenated signature string.
    #Flag [SEMANTIC_CLONE:HIGH] src/adapters/extractor/signature-printer.ts#printFunctionSignature and src/adapters/extractor/signature-printer.ts#printVariableFunctionSignature share 96.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/signature-printer.ts#printFunctionSignature and src/adapters/extractor/signature-printer.ts#printClassSignature share 90.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL printVariableFunctionSignature (function, L56-67, prod)
    #Sig: printVariableFunctionSignature(varDecl: VariableDeclaration, fn: ArrowFunction | FunctionExpression): string
    #Edges: [CALLS->src/adapters/extractor/signature-printer.ts#formatParams]
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Builds and returns a string representation of a variable-assigned function signature.
    #Pseudo:
      1. DETERMINE async prefix and variable name.
      2. COLLECT and format type parameters and parameters from the inner function.
      3. RETRIEVE return type text.
      4. RETURN concatenated signature string.
  SYMBOL printClassSignature (function, L69-83, prod)
    #Sig: printClassSignature(cls: ClassDeclaration): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Generate a string signature representing a class declaration, including generics, heritage clauses, and modifiers.
    #Pseudo:
      1. MUTATE abstractPrefix with 'abstract ' if the class is abstract, else empty.
      2. MUTATE name with the class name or 'AnonymousClass'.
      3. MUTATE generics with type parameters if present.
      4. BUILD clauses using extends and implements declarations.
      5. RETURN the combined signature string.
  SYMBOL printInterfaceSignature (function, L85-95, prod)
    #Sig: printInterfaceSignature(iface: InterfaceDeclaration): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Generate a string signature representing an interface declaration with truncated members if necessary.
    #Pseudo:
      1. EXTRACT name and type parameters to form generics.
      2. MAP up to the first 8 interface members, normalizing their text.
      3. APPEND a truncation suffix if there are more than 8 members.
      4. RETURN the formatted interface signature.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/signature-printer.ts#printInterfaceSignature and src/adapters/extractor/signature-printer.ts#printTypeAliasSignature share 91.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/signature-printer.ts#printInterfaceSignature and src/adapters/extractor/signature-printer.ts#printVariableValueSignature share 90.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL printTypeAliasSignature (function, L97-104, prod)
    #Sig: printTypeAliasSignature(alias: TypeAliasDeclaration): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Generate a string signature representing a type alias declaration with truncation for overly long type definitions.
    #Pseudo:
      1. EXTRACT name and type parameters to form generics.
      2. EXTRACT and normalize the raw type node text.
      3. TRUNCATE the raw type if its length exceeds 160 characters.
      4. RETURN the formatted type alias signature string.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/signature-printer.ts#printTypeAliasSignature and src/adapters/extractor/signature-printer.ts#printVariableValueSignature share 93.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL printEnumSignature (function, L106-109, prod)
    #Sig: printEnumSignature(en: EnumDeclaration): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Generate a compact string signature representing an enum declaration and its members.
    #Pseudo:
      1. MAP enum members to their names and join them with ' | '.
      2. RETURN the formatted enum signature string with name and members.
  SYMBOL printVariableValueSignature (function, L111-116, prod)
    #Sig: printVariableValueSignature(varDecl: VariableDeclaration): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Generate a string signature representing a variable declaration and its type with truncation.
    #Pseudo:
      1. EXTRACT variable name and type text with normalized whitespace.
      2. TRUNCATE the type text if its length exceeds 140 characters.
      3. RETURN the formatted constant signature string.

## MODULE: src/adapters/extractor/source-reader.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL SourceSlice (interface, L5-8, prod)
    #Sig: interface SourceSlice { readonly sourceCode: string; readonly jsDoc: string }
  SYMBOL createSourceSliceReader (function, L10-56, prod)
    #Sig: createSourceSliceReader(repoRoot: string): (symbol: CodeSymbol) => SourceSlice
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Create a function to read source code slices and associated JSDoc comments for given symbols using caching and file system reads.
    #SideEffects: [IO:FS]
    #Pseudo:
      1. INITIALIZE a fileCache map.
      2. DEFINE getLines helper to retrieve or read and cache file lines.
      3. RETURN a closure that takes a CodeSymbol.
      4. READ target line slice using symbol start and end locations.
      5. SCAN upward for preceding JSDoc comments and parse them.
      6. RETURN an object containing sourceCode and jsDoc.

## MODULE: src/adapters/extractor/symbol-walker.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/ir.ts, src/adapters/extractor/signature-printer.ts]
  SYMBOL FileSymbolExtraction (interface, L18-23, prod)
    #Sig: interface FileSymbolExtraction { readonly symbols: readonly CodeSymbol[]; readonly nodeToSymbolId: ReadonlyMap<Node, string>; readonly declarationToSymbolId: ReadonlyMap<Node, string>; readonly todoCount: number }
  SYMBOL hasDeprecatedTag (function, L25-30, prod)
    #Sig: hasDeprecatedTag(node: Node): boolean
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Determines whether a given AST node has a JSDoc comment with a deprecated tag.
    #Pseudo:
      IF node is not JSDocable, RETURN false.
      CALL node.getJsDocs() and iterate over each doc.
      CHECK if any tag within the JSDoc has a tag name equal to 'deprecated'.
      RETURN true if found, otherwise false.
  SYMBOL countTodoComments (function, L32-37, prod)
    #Sig: countTodoComments(sourceFile: SourceFile): number
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Count the total number of TODO, FIXME, or HACK comments in a source file.
    #Pseudo:
      1. CALL getFullText on the sourceFile.
      2. MATCH text against regular expression for TODO, FIXME, and HACK comments.
      3. RETURN the count of matches or zero if none found.
  SYMBOL extractSymbolsFromFile (function, L39-222, prod)
    #Sig: extractSymbolsFromFile(sourceFile: SourceFile, relPath: string): FileSymbolExtraction
    #Edges: [CALLS->src/domain/ir.ts#makeSymbolId, CALLS->src/adapters/extractor/signature-printer.ts#printFunctionSignature, CALLS->src/adapters/extractor/signature-printer.ts#computeAstHash, CALLS->src/adapters/extractor/symbol-walker.ts#hasDeprecatedTag, CALLS->src/adapters/extractor/signature-printer.ts#printVariableFunctionSignature, CALLS->src/adapters/extractor/signature-printer.ts#printVariableValueSignature, CALLS->src/adapters/extractor/signature-printer.ts#printClassSignature, CALLS->src/adapters/extractor/signature-printer.ts#printInterfaceSignature, CALLS->src/adapters/extractor/signature-printer.ts#printTypeAliasSignature, CALLS->src/adapters/extractor/signature-printer.ts#printEnumSignature, CALLS->src/adapters/extractor/symbol-walker.ts#countTodoComments]
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Extracts and indexes code symbols from a TypeScript source file AST.
    #Pseudo:
      1. INITIALIZE empty symbols array and mapping structures.
      2. LOOP through top-level functions and register valid symbols.
      3. LOOP through variable statements, registering functions or exported values.
      4. LOOP through classes and their methods, registering symbols.
      5. LOOP through interfaces, type aliases, and enums, registering their symbols.
      6. RETURN extracted symbol lists, mappings, and TODO comment counts.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile and src/adapters/extractor/ts-morph.adapter.ts#extractFromProject share 92.1% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/extractor/ts-morph.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/adapters/extractor/edge-extractor.ts, src/adapters/extractor/framework-rules.ts, src/adapters/extractor/path-utils.ts, src/adapters/extractor/signature-printer.ts, src/adapters/extractor/symbol-walker.ts]
  IMPORTS_TYPE: [src/domain/ir.ts, src/ports/extractor.port.ts]
  SYMBOL dedupeEdges (function, L23-32, prod)
    #Sig: dedupeEdges(edges: readonly CodeEdge[]): readonly CodeEdge[]
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Deduplicates a collection of code edges using a composite string key.
    #Pseudo:
      INITIALIZE an empty Map 'seen' for unique edges.
      LOOP through each edge in the input array.
      CONSTRUCT a unique key using sourceId, targetId, and edgeType.
      IF 'seen' does not contain the key, STORE the edge in 'seen'.
      RETURN an array containing all values from the 'seen' map.
  SYMBOL extractFromProject (function, L34-110, prod)
    #Sig: extractFromProject(project: Project, repoRoot: string, options: ExtractionOptions = {}, frameworkRules: readonly FrameworkRule[] = DEFAULT_FRAMEWORK_RULES): ExtractionResult
    #Edges: [CALLS->src/adapters/extractor/path-utils.ts#isInsideRepo, CALLS->src/adapters/extractor/path-utils.ts#toRepoRelative, CALLS->src/adapters/extractor/path-utils.ts#isIgnoredFile, CALLS->src/adapters/extractor/path-utils.ts#isTestFilePath, CALLS->src/adapters/extractor/path-utils.ts#isEntryPointPath, CALLS->src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile, CALLS->src/adapters/extractor/signature-printer.ts#computeFileHash, CALLS->src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile, CALLS->src/adapters/extractor/ts-morph.adapter.ts#dedupeEdges]
    #CalledBy: [src/adapters/extractor/ts-morph.adapter.ts#extractTsMorph]
    #Intent: Extracts files, symbols, and code edges from a TypeScript project using a two-pass AST traversal.
    #Pseudo:
      1. CALL project.getTypeChecker and initialize ignore/entry glob filters.
      2. LOOP through all project source files, filtering for those inside the repository root and not ignored, collecting valid target files.
      3. LOOP through target files in Pass 1 to extract file metadata, compute file hashes, accumulate symbols, and map AST nodes and declarations.
      4. LOOP through file entries in Pass 2 to extract code edges and apply framework-specific synthetic rules.
      5. CALL dedupeEdges on the accumulated raw edges and RETURN the final ExtractionResult containing files, symbols, and deduplicated edges.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/extractor/ts-morph.adapter.ts#extractFromProject and src/adapters/extractor/ts-morph.adapter.ts#extractTsMorph share 92.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL extractTsMorph (function, L112-134, prod)
    #Sig: extractTsMorph(repoRoot, options = {}): ExtractionResult
    #Edges: [CALLS->src/adapters/extractor/ts-morph.adapter.ts#extractFromProject]
    #Intent: Extracts codebase files and symbols using ts-morph by locating a tsconfig or falling back to glob patterns.
    #SideEffects: [IO:FS]
    #Pseudo:
      1. MUTATE resolvedRoot = path.resolve(repoRoot).
      2. MUTATE tsConfigCandidate = resolve tsconfig path from options or default location.
      3. MUTATE hasTsConfig = check if tsConfigCandidate exists using IO:FS.
      4. MUTATE project = initialize new ts-morph Project with config or fallback options.
      5. IF hasTsConfig is false, CALL project.addSourceFilesAtPaths with glob patterns for ts and tsx files excluding node_modules.
      6. RETURN CALL extractFromProject with project, resolvedRoot, and options.

## MODULE: src/adapters/git/git-cli.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/ports/git.port.ts]
  SYMBOL parseGitLogOutput (function, L13-51, prod)
    #Sig: parseGitLogOutput(stdout: string, nowEpochSec: number = Math.floor(Date.now() / 1000)): ReadonlyMap<string, GitFileMetrics>
    #CalledBy: [src/adapters/git/git-cli.adapter.ts#collectGitCli]
    #Intent: Parses git log stdout to extract commit timestamps and 90-day commit counts per file.
    #Pseudo:
      INITIALIZE metrics map and compute 90-day cutoff timestamp.
      SPLIT stdout into lines and iterate through each trimmed line.
      IF line represents a commit header, parse and update the current commit timestamp.
      IF no active commit timestamp, skip the line.
      NORMALIZE the file path and retrieve or initialize existing metrics for the file.
      UPDATE the last commit timestamp and increment the 90-day count if within range.
      STORE the updated metrics back into the map and RETURN the final map.
  SYMBOL collectGitCli (function, L53-71, prod)
    #Sig: async collectGitCli(repoRoot, filePaths): Promise<Map<any, any>>
    #Edges: [CALLS->src/adapters/git/git-cli.adapter.ts#parseGitLogOutput]
    #Intent: Collects git commit metrics for specified file paths via git CLI execution.
    #SideEffects: [IO:FS]
    #Pseudo:
      1. TRY executing git log command via execFileAsync.
      2. CALL parseGitLogOutput with stdout to get all metrics.
      3. FILTER metrics for requested filePaths into a Map.
      4. RETURN filtered Map, or empty Map on catch.
    #Flag [ISSUE:LOW] Catch block swallows all errors silently and returns an empty map, hiding potential git execution failures.

## MODULE: src/adapters/llm/gemini-embedder.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/adapters/llm/rate-limiter.ts]
  IMPORTS_TYPE: [src/ports/embedder.port.ts]
  SYMBOL GeminiEmbedConfig (interface, L8-15, prod)
    #Sig: interface GeminiEmbedConfig { readonly apiKey: string; readonly model?: string | undefined; readonly outputDimensionality?: number | undefined; readonly baseUrl?: string | undefined; readonly limiter: GeminiRateLimiter; readonly fetchFn?: typeof fetch | undefined }
  SYMBOL createGeminiEmbedder (function, L17-88, prod)
    #Sig: createGeminiEmbedder(config: GeminiEmbedConfig): EmbedBatch
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#estimateInputTokens, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute, CALLS->src/adapters/llm/rate-limiter.ts#RateLimitHttpError]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates a batch embedding function using the Gemini API with rate limiting and automatic chunking.
    #SideEffects: [IO:Network]
    #Pseudo:
      1. MUTATE configure fetch, model, dimensions, base URL, and task type support.
      2. RETURN an async function that accepts items to embed.
      3. LOOP through items in chunks of 100.
      4. CALL estimateInputTokens to estimate chunk token usage.
      5. CALL config.limiter.execute to perform rate-limited HTTP POST to batchEmbedContents endpoint.
      6. IF response is not ok, THROW RateLimitHttpError or generic Error.
      7. CALL reconcile with token usage metadata.
      8. MUTATE result map with valid embedding vectors and return result.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/gemini.adapter.ts#createGeminiDistiller share 90.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller share 92.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder share 94.8% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor share 91.3% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/llm/gemini.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/distill/prompt.ts, src/adapters/llm/rate-limiter.ts]
  IMPORTS_TYPE: [src/domain/ir.ts, src/ports/distiller.port.ts]
  SYMBOL GeminiConfig (interface, L21-30, prod)
    #Sig: interface GeminiConfig { readonly apiKey: string; readonly model?: string | undefined; readonly baseUrl?: string | undefined; readonly limiter: GeminiRateLimiter; readonly maxOutputTokensPerSymbol?: number | undefined; readonly thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high' | undefined; readonly timeoutMs?: number | undefined; readonly fetchFn?: typeof fetch | undefined }
  SYMBOL GeminiGenerateResponse (interface, L32-42, prod)
    #Sig: interface GeminiGenerateResponse { candidates?: { content?: { parts?: { text?: string }[] }; }[]; usageMetadata?: { promptTokenCount?: number; cachedContentTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; } }
  SYMBOL parseRetryAfterMs (function, L74-85, prod)
    #Sig: parseRetryAfterMs(headerVal: string | null): number | null
    #CalledBy: [src/adapters/llm/gemini.adapter.ts#callGeminiGenerate]
    #Intent: Parses a retry-after header value into a millisecond duration.
    #Pseudo:
      IF headerVal is null or empty, RETURN null.
      ATTEMPT to parse headerVal as a numeric seconds value and convert to milliseconds if valid.
      ATTEMPT to parse headerVal as a date string and compute remaining milliseconds relative to current time.
      RETURN null if all parsing attempts fail.
  SYMBOL callGeminiGenerate (function, L87-181, prod)
    #Sig: async callGeminiGenerate(config: GeminiConfig, userPrompt: string, responseJsonSchema: unknown, maxOutputTokens: number): Promise<string>
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#estimateInputTokens, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute, CALLS->src/adapters/llm/gemini.adapter.ts#parseRetryAfterMs, CALLS->src/adapters/llm/rate-limiter.ts#RateLimitHttpError]
    #CalledBy: [src/adapters/llm/gemini.adapter.ts#createGeminiDistiller, src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller]
    #Intent: Calls the Gemini content generation API with rate limiting, timeouts, and token usage reconciliation.
    #SideEffects: [IO:Network]
    #Pseudo:
      1. MUTATE fetchImpl, model, baseUrl, and timeoutMs from config or default values.
      2. CALL estimateInputTokens to calculate the estimated input token count.
      3. CALL config.limiter.execute with the estimated tokens and an asynchronous execution callback.
      4. IO:NETWORK send an HTTP POST request to the Gemini generateContent endpoint using an AbortController signal.
      5. IF response is not ok, THROW a RateLimitHttpError or standard Error depending on status code.
      6. PARSE JSON response data and invoke reconcile if usageMetadata is present, then return the trimmed candidate text.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#callGeminiGenerate and src/adapters/llm/gemini.adapter.ts#createGeminiDistiller share 90.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#callGeminiGenerate and src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor share 91.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL createGeminiDistiller (function, L183-194, prod)
    #Sig: createGeminiDistiller(config: GeminiConfig): DistillSymbol
    #Edges: [CALLS->src/adapters/llm/gemini.adapter.ts#callGeminiGenerate, CALLS->src/domain/distill/prompt.ts#buildDistillUserPrompt, CALLS->src/domain/distill/prompt.ts#parseDistillResponse]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags, src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller]
    #Intent: Creates and returns an asynchronous symbol distiller function backed by the Gemini API.
    #SideEffects: [IO:Network]
    #Pseudo:
      1. MUTATE maxOut with config.maxOutputTokensPerSymbol or default to 1024.
      2. RETURN an async function that accepts an input symbol and executes distillation.
      3. CALL buildDistillUserPrompt with input to construct the prompt string.
      4. CALL callGeminiGenerate with configuration, prompt, schema, and max tokens, and await the raw response.
      5. CALL parseDistillResponse on the raw response and RETURN an object containing the parsed semantic result.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#createGeminiDistiller and src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller share 93.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#createGeminiDistiller and src/adapters/llm/ollama.adapter.ts#createOllamaDistiller share 92.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#createGeminiDistiller and src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller share 92.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#createGeminiDistiller and src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor share 91.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL buildBatchUserPrompt (function, L196-205, prod)
    #Sig: buildBatchUserPrompt(inputs: readonly DistillSymbolInput[]): string
    #Edges: [CALLS->src/domain/distill/prompt.ts#buildDistillUserPrompt]
    #CalledBy: [src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller]
    #Intent: Builds a formatted batch user prompt containing multiple symbol distillation items.
    #Pseudo:
      1. MAP each input item to a formatted string using index and symbol ID, calling buildDistillUserPrompt.
      2. JOIN the instruction header and the mapped blocks with double newlines and RETURN.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#buildBatchUserPrompt and src/domain/distill/prompt.ts#buildDistillUserPrompt share 91.2% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL createGeminiBatchDistiller (function, L207-256, prod)
    #Sig: createGeminiBatchDistiller(config: GeminiConfig): DistillSymbolBatch
    #Edges: [CALLS->src/adapters/llm/gemini.adapter.ts#createGeminiDistiller, CALLS->src/adapters/llm/gemini.adapter.ts#callGeminiGenerate, CALLS->src/adapters/llm/gemini.adapter.ts#buildBatchUserPrompt]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates a batch distiller function that processes multiple symbols using the Gemini API, with single-item fallbacks and batch parsing.
    #SideEffects: [IO:Network]
    #Pseudo:
      1. MUTATE singleDistill = CALL createGeminiDistiller with config.
      2. MUTATE maxOutPerSymbol = resolve maxOutputTokensPerSymbol or default to 768.
      3. RETURN async function taking inputs array.
      4. MUTATE outMap = new Map.
      5. IF inputs length is 0, RETURN outMap.
      6. IF inputs length is 1, CALL singleDistill, populate outMap, and RETURN outMap.
      7. MUTATE raw = CALL callGeminiGenerate with batch prompt, schema, and calculated max tokens (IO:Network).
      8. MUTATE parsed = parse raw response string using JSON.parse and BatchResponseSchema.
      9. LOOP through parsed results, populating outMap with semantic summaries.
      10. LOOP through inputs, and for any missing ID in outMap, CALL singleDistill as fallback and update outMap.
      11. RETURN outMap.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller and src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder share 91.8% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/llm/ollama-embedder.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/ports/embedder.port.ts]
  SYMBOL OllamaEmbedConfig (interface, L3-7, prod)
    #Sig: interface OllamaEmbedConfig { readonly baseUrl: string; readonly model?: string | undefined; readonly fetchFn?: typeof fetch | undefined }
  SYMBOL createOllamaEmbedder (function, L9-39, prod)
    #Sig: createOllamaEmbedder(config: OllamaEmbedConfig): EmbedBatch
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates a batch embedding function that interacts with an Ollama endpoint to generate vector representations.
    #SideEffects: [IO:HTTP]
    #Pseudo:
      1. MUTATE fetchImpl, baseUrl, and model from configuration parameters.
      2. RETURN an async batch embedding function accepting items.
      3. IF items array is empty, RETURN an empty Map.
      4. IO:CALL fetchImpl with POST request containing the model and item texts to the API endpoint.
      5. IF response is not ok, THROW an Error containing the status and response text.
      6. PARSE response JSON to extract embeddings and populate the output map using item keys and vector indices.
      7. RETURN the output map.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder and src/adapters/llm/ollama.adapter.ts#createOllamaDistiller share 92.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder and src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller share 90.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder and src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor share 91.7% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/llm/ollama.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/distill/prompt.ts]
  IMPORTS_TYPE: [src/ports/distiller.port.ts]
  SYMBOL OllamaConfig (interface, L9-15, prod)
    #Sig: interface OllamaConfig { readonly baseUrl: string; readonly model: string; readonly numCtx?: number | undefined; readonly timeoutMs?: number | undefined; readonly fetchFn?: typeof fetch | undefined }
  SYMBOL createOllamaDistiller (function, L17-63, prod)
    #Sig: createOllamaDistiller(config: OllamaConfig): DistillSymbol
    #Edges: [CALLS->src/domain/distill/prompt.ts#buildDistillUserPrompt, CALLS->src/domain/distill/prompt.ts#parseDistillResponse]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates an asynchronous distillation function that communicates with an Ollama LLM endpoint.
    #SideEffects: [IO:HTTP]
    #Pseudo:
      1. NORMALIZE base URL, establish fetch implementation, and set up a timeout controller.
      2. MAKE POST request to Ollama chat API with system prompt and user prompt.
      3. CHECK response status and THROW error if not ok.
      4. PARSE response JSON and extract content, throwing error if missing.
      5. PARSE and RETURN the distill response via parseDistillResponse inside a finally block clearing the timeout.
    #Flag [SEMANTIC_CLONE:HIGH] src/adapters/llm/ollama.adapter.ts#createOllamaDistiller and src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller share 97.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/ollama.adapter.ts#createOllamaDistiller and src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor share 92.4% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/llm/openai-compat.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/distill/prompt.ts]
  IMPORTS_TYPE: [src/ports/distiller.port.ts]
  SYMBOL OpenAiCompatConfig (interface, L9-15, prod)
    #Sig: interface OpenAiCompatConfig { readonly baseUrl: string; readonly model: string; readonly apiKey?: string | undefined; readonly timeoutMs?: number | undefined; readonly fetchFn?: typeof fetch | undefined }
  SYMBOL createOpenAiCompatDistiller (function, L17-76, prod)
    #Sig: createOpenAiCompatDistiller(config: OpenAiCompatConfig): DistillSymbol
    #Edges: [CALLS->src/domain/distill/prompt.ts#buildDistillUserPrompt, CALLS->src/domain/distill/prompt.ts#parseDistillResponse]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates an asynchronous distillation function that communicates with an OpenAI-compatible LLM endpoint.
    #SideEffects: [IO:HTTP]
    #Pseudo:
      1. CONFIGURE headers, base URL, and timeout controller.
      2. MAKE POST request to chat completions API with schema and messages.
      3. CHECK response status and THROW error if not ok.
      4. EXTRACT message content from response JSON, throwing if empty.
      5. RETURN parsed response using parseDistillResponse.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller and src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor share 90.6% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/adapters/llm/rate-limiter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL GeminiUsageTier (type, L4-4, unreached)
    #Sig: type GeminiUsageTier = 'free' | 'tier1' | 'tier2' | 'tier3'
  SYMBOL GeminiPricingRates (interface, L6-10, prod)
    #Sig: interface GeminiPricingRates { readonly inputPer1MUsd: number; readonly cachedInputPer1MUsd: number; readonly outputPer1MUsd: number }
  SYMBOL RateLimiterConfig (interface, L12-25, prod)
    #Sig: interface RateLimiterConfig { readonly rpm: number; readonly tpm: number; readonly rpd: number | null; readonly maxSpendPer10MinUsd: number | null; readonly maxConcurrent: number; readonly maxRetries: number; readonly baseBackoffMs: number; readonly pricing?: GeminiPricingRates | undefined; ... }
  SYMBOL TokenUsageReport (interface, L27-31, prod)
    #Sig: interface TokenUsageReport { readonly inputTokens: number; readonly cachedInputTokens: number; readonly outputTokens: number }
  SYMBOL DailyQuotaExhaustedError (class, L33-38, prod)
    #Sig: class DailyQuotaExhaustedError extends Error
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute]
  SYMBOL RateLimitHttpError (class, L40-57, prod)
    #Sig: class RateLimitHttpError extends Error
    #CalledBy: [src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder, src/adapters/llm/gemini.adapter.ts#callGeminiGenerate, src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor]
  SYMBOL GEMINI_TIER_PRESETS (variable, L63-94, prod)
    #Sig: const GEMINI_TIER_PRESETS: Readonly<Record<GeminiUsageTier, Pick<RateLimiterConfig, "rpm" | "tpm" | "rpd" | "maxSpendPer10MinUsd" | "maxConcurrent">>>
  SYMBOL DEFAULT_FLASH_LITE_PRICING (variable, L96-100, prod)
    #Sig: const DEFAULT_FLASH_LITE_PRICING: GeminiPricingRates
  SYMBOL getPacificDateKey (function, L108-120, prod)
    #Sig: getPacificDateKey(epochMs: number): string
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.loadDailyState, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.pruneWindows]
    #Intent: Returns the date formatted as YYYY-MM-DD for the Pacific Time zone given an epoch timestamp.
    #Pseudo:
      1. CALL DateTimeFormat with 'en-CA' locale and 'America/Los_Angeles' time zone on the given epoch timestamp.
      2. EXTRACT year, month, and day format parts with fallbacks.
      3. RETURN formatted date string in YYYY-MM-DD format.
  SYMBOL estimateInputTokens (function, L122-123, prod)
    #Sig: estimateInputTokens(text: string, schemaOverheadTokens = 350): number
    #CalledBy: [src/pipeline/distill-semantics.ts#chunkInputsBySizeAndTokens, src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder, src/adapters/llm/gemini.adapter.ts#callGeminiGenerate, src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor]
    #Intent: Estimates the number of input tokens for a given text string with added schema overhead.
    #Pseudo:
      1. MUTATE compute byte length of input text using utf8 encoding.
      2. DIVIDE byte length by 3.5 and round up to next integer.
      3. ADD schemaOverheadTokens and RETURN the result.
  SYMBOL RequestEntry (interface, L125-128, prod)
    #Sig: interface RequestEntry { ts: number; inputTokens: number }
  SYMBOL SpendEntry (interface, L130-133, prod)
    #Sig: interface SpendEntry { ts: number; usd: number }
  SYMBOL PersistedRpdState (interface, L135-138, prod)
    #Sig: interface PersistedRpdState { pacificDate: string; count: number }
  SYMBOL QuotaReservation (interface, L140-143, prod)
    #Sig: interface QuotaReservation { reconcile: (usage: TokenUsageReport) => void; releaseConcurrency: () => void }
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute]
  SYMBOL GeminiRateLimiter (class, L145-425, prod)
    #Sig: class GeminiRateLimiter
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.loadDailyState]
    #CalledBy: [src/cli/main.ts#createGeminiLimiterFromFlags, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.loadDailyState, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.getStats]
  SYMBOL GeminiRateLimiter.loadDailyState (method, L169-185, prod)
    #Sig: GeminiRateLimiter.loadDailyState(): PersistedRpdState
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#getPacificDateKey, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter]
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter]
    #Intent: Loads and validates the daily rate limiter state from disk, resetting it if corrupt or outdated.
    #SideEffects: [IO:FS]
    #Pseudo:
      1. GET current Pacific date key.
      2. CHECK if state path exists; if not, RETURN default state with zero count.
      3. READ and parse file content as JSON inside try-catch block.
      4. VERIFY date matches today and count is a number, returning state if valid.
      5. RETURN default state if parsing fails or validation fails.
  SYMBOL GeminiRateLimiter.saveDailyState (method, L187-197, prod)
    #Sig: GeminiRateLimiter.saveDailyState(): void
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.pruneWindows, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire]
    #Intent: Persists the daily rate limiter state to disk as a JSON file if configured.
    #SideEffects: [IO:FS]
    #Pseudo:
      IF rpdStatePath configuration is missing, RETURN early.
      ENSURE the target directory exists recursively using file system operations.
      SERIALIZE dailyState to a JSON string and WRITE it to the configured state path.
  SYMBOL GeminiRateLimiter.pruneWindows (method, L199-215, prod)
    #Sig: GeminiRateLimiter.pruneWindows(currentMs: number): void
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#getPacificDateKey, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.saveDailyState]
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.getStats]
    #Intent: Prunes expired request timestamps from sliding minute/spend windows and resets daily counters if the date changed.
    #SideEffects: [MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS]
    #Pseudo:
      1. REMOVE minute requests older than one minute cutoff.
      2. REMOVE spend window entries older than ten minutes cutoff.
      3. CHECK if stored Pacific date differs from today.
      4. IF date changed, RESET daily state count and SAVE daily state.
  SYMBOL GeminiRateLimiter.currentMinuteTokens (method, L217-221, prod)
    #Sig: GeminiRateLimiter.currentMinuteTokens(): number
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.getStats]
    #Intent: Calculates the total input tokens used within the current minute tracking window.
    #Pseudo:
      INITIALIZE sum to zero.
      LOOP through each request entry in minuteRequests.
      ACCUMULATE inputTokens into sum.
      RETURN the final sum.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.currentMinuteTokens and src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.currentTenMinSpend share 92.9% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL GeminiRateLimiter.currentTenMinSpend (method, L223-227, prod)
    #Sig: GeminiRateLimiter.currentTenMinSpend(): number
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire, src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.getStats]
    #Intent: Calculates the total spend in USD across the ten-minute spend window.
    #Pseudo:
      INITIALIZE sum to zero.
      LOOP through each spend entry in spendWindow.
      ACCUMULATE usd into sum.
      RETURN the final sum.
  SYMBOL GeminiRateLimiter.computeSpendUsd (method, L229-236, prod)
    #Sig: GeminiRateLimiter.computeSpendUsd(usage: TokenUsageReport): number
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire]
    #Intent: Computes the total USD spend for a given token usage report based on configured pricing.
    #Pseudo:
      CALCULATE uncached input tokens as max of 0 and inputTokens minus cachedInputTokens.
      COMPUTE spend by multiplying uncached input, cached input, and output tokens by their respective 1M pricing rates.
      RETURN the total sum of costs.
  SYMBOL GeminiRateLimiter.acquire (method, L238-357, prod)
    #Sig: async GeminiRateLimiter.acquire(estimatedInputTokens: number, estimatedOutputTokens = 600): Promise<QuotaReservation>
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.computeSpendUsd, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.pruneWindows, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.currentMinuteTokens, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.currentTenMinSpend, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.saveDailyState, CALLS->src/adapters/llm/rate-limiter.ts#DailyQuotaExhaustedError]
    #CalledBy: [src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute]
    #Intent: Acquires rate limit permission for a Gemini LLM request, waiting or throwing if quotas are exceeded.
    #SideEffects: [MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS]
    #Pseudo:
      1. IF estimated input tokens exceed TPM limit THROW an error.
      2. ENTER a gate check loop inside an asynchronous queue chain.
      3. PRUNE sliding windows and check RPD, global cooldown, concurrency, RPM, TPM, and spend limits.
      4. IF any limit blocks execution, wait and repeat check; otherwise record request/spend entry and update states.
      5. SAVE daily state and increment in-flight count, returning the quota reservation object.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire and src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute share 91.2% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL GeminiRateLimiter.execute (method, L359-407, prod)
    #Sig: async GeminiRateLimiter.execute<T>(estimatedInputTokens: number, fn: (reconcile: (usage: TokenUsageReport) => void) => Promise<T>, estimatedOutputTokens = 600): Promise<T>
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.acquire, CALLS->src/adapters/llm/rate-limiter.ts#QuotaReservation, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter, CALLS->src/adapters/llm/rate-limiter.ts#DailyQuotaExhaustedError]
    #CalledBy: [src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder, src/adapters/llm/gemini.adapter.ts#callGeminiGenerate, src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor]
    #Intent: Executes an LLM function call with rate-limiting, retries, exponential backoff, and token usage reconciliation.
    #SideEffects: [MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS]
    #Pseudo:
      1. LOOP from attempt = 0 up to maxRetries.
      2. CALL acquire to reserve rate limit slots.
      3. TRY to execute the passed function with a reconciliation callback.
      4. CATCH error, reconcile token usage if not already reconciled, and handle specific rate limit or quota errors.
      5. IF daily quota exhausted or max retries exceeded, THROW error.
      6. IF rate limit error with 429/503 status, calculate backoff with jitter, sleep, and continue loop.
      7. FINALLY release concurrency reservation.
  SYMBOL GeminiRateLimiter.getStats (method, L409-424, prod)
    #Sig: GeminiRateLimiter.getStats(): { readonly dailyRequests: number; readonly pacificDate: string; readonly minuteRequests: number; readonly minuteInputTokens: number; readonly tenMinSpendUsd: number; }
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.pruneWindows, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.currentMinuteTokens, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.currentTenMinSpend]
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Retrieves current usage statistics and sliding window metrics for the rate limiter.
    #SideEffects: [MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS]
    #Pseudo:
      1. CALL pruneWindows with current timestamp.
      2. RETURN an object containing daily request counts, Pacific date, minute request count, minute input tokens, and ten-minute spend USD.

## MODULE: src/adapters/llm/spec-auditor.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/distill/spec-audit.ts, src/adapters/llm/rate-limiter.ts]
  IMPORTS_TYPE: [src/ports/spec-auditor.port.ts]
  SYMBOL createGeminiSpecAuditor (function, L14-86, prod)
    #Sig: createGeminiSpecAuditor(config: { readonly apiKey: string; readonly model?: string | undefined; readonly limiter: GeminiRateLimiter; readonly fetchFn?: typeof fetch | undefined; }): AuditSpecAlignment
    #Edges: [CALLS->src/domain/distill/spec-audit.ts#buildSpecAuditUserPrompt, CALLS->src/adapters/llm/rate-limiter.ts#estimateInputTokens, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.execute, CALLS->src/domain/distill/spec-audit.ts#parseSpecAuditResponse, CALLS->src/adapters/llm/rate-limiter.ts#RateLimitHttpError]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates a specification auditor function using the Gemini API to analyze spec and code alignment.
    #SideEffects: [IO:Network]
    #Pseudo:
      1. MUTATE configure fetch implementation and model name.
      2. RETURN an async function that accepts input for specification auditing.
      3. CALL buildSpecAuditUserPrompt to generate user prompt text.
      4. CALL estimateInputTokens to compute input token count.
      5. CALL config.limiter.execute to perform rate-limited HTTP POST to generateContent endpoint.
      6. IF response is not ok, THROW RateLimitHttpError or generic Error.
      7. CALL reconcile with usage metadata if present.
      8. CALL parseSpecAuditResponse on raw output and return the result.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor and src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor share 95.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL createOllamaSpecAuditor (function, L88-118, prod)
    #Sig: createOllamaSpecAuditor(config: { readonly baseUrl: string; readonly model: string; readonly fetchFn?: typeof fetch | undefined; }): AuditSpecAlignment
    #Edges: [CALLS->src/domain/distill/spec-audit.ts#buildSpecAuditUserPrompt, CALLS->src/domain/distill/spec-audit.ts#parseSpecAuditResponse]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates an Ollama spec auditor function that calls the Ollama API to audit specification alignment and parses the result.
    #SideEffects: [IO:HTTP]
    #Pseudo:
      1. MUTATE: resolve fetch implementation and normalize base URL.
      2. RETURN an asynchronous audit function taking input.
      3. IO: CALL fetchImpl to POST chat request to Ollama API.
      4. IF response is not ok, THROW Error with status and response text.
      5. PARSE JSON response data from response stream.
      6. RETURN parsed spec audit response using parseSpecAuditResponse.

## MODULE: src/adapters/storage/sqlite.adapter.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/adapters/storage/sqlite.schema.ts]
  IMPORTS_TYPE: [src/domain/ir.ts, src/ports/store.port.ts]
  SYMBOL FileRow (interface, L15-24, prod)
    #Sig: interface FileRow { path: string; hash: string; is_entry_point: number; is_test_file: number; todo_count: number; last_commit_at: number | null; commit_count_90d: number; abandonment_score: number }
  SYMBOL SymbolRow (interface, L26-41, prod)
    #Sig: interface SymbolRow { id: string; file_path: string; kind: CodeSymbol['kind']; name: string; qualified_name: string; signature: string; ast_hash: string; is_exported: number; ... }
  SYMBOL EdgeRow (interface, L43-49, prod)
    #Sig: interface EdgeRow { source_id: string; target_id: string; edge_type: CodeEdge['edgeType']; line: number | null; metadata_json: string | null }
  SYMBOL FindingRow (interface, L51-59, prod)
    #Sig: interface FindingRow { id: string; target_id: string; category: Finding['category']; severity: Finding['severity']; title: string; detail: string; source: Finding['source'] }
  SYMBOL createSqliteStore (function, L61-268, prod)
    #Sig: createSqliteStore(dbPath: string): GraphStore
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Initializes a SQLite database store and returns graph persistence and retrieval handlers.
    #SideEffects: [IO:FS, IO:DB, MUTATE:param]
    #Pseudo:
      1. IO:FS create directory path for the sqlite database.
      2. MUTATE db connection and execute schema creation SQL.
      3. PREPARE SQL statements for insertion and updates.
      4. DEFINE transactions for saving snapshots and embedding vectors.
      5. RETURN object exposing saveSnapshot, loadSnapshot, getCachedSemantics, and getCachedEmbeddings.

## MODULE: src/adapters/storage/sqlite.schema.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL SCHEMA_SQL (variable, L1-62, prod)
    #Sig: const SCHEMA_SQL: "\nPRAGMA journal_mode = WAL;\nPRAGMA foreign_keys = ON;\n\nCREATE TABLE IF NOT EXISTS files (\n path TEXT PRIMARY KEY,\n hash TEXT NOT N...

## MODULE: src/cli/main.ts [role:entry, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/adapters/extractor/ts-morph.adapter.ts, src/adapters/git/git-cli.adapter.ts, src/adapters/llm/gemini-embedder.adapter.ts, src/adapters/llm/gemini.adapter.ts, src/adapters/llm/ollama-embedder.adapter.ts, src/adapters/llm/ollama.adapter.ts, src/adapters/llm/openai-compat.adapter.ts, src/adapters/llm/rate-limiter.ts, src/adapters/llm/spec-auditor.adapter.ts, src/adapters/storage/sqlite.adapter.ts, src/domain/config.ts, src/domain/renderers/audit-report.ts, src/pipeline/index-codebase.ts]
  IMPORTS_TYPE: [src/ports/distiller.port.ts, src/ports/embedder.port.ts, src/ports/spec-auditor.port.ts]
  SYMBOL parseArgs (function, L31-52, prod)
    #Sig: parseArgs(argv: readonly string[]): { command: string; targetArg: string | undefined; flags: Map<string, string[]>; }
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Parses command line arguments into command, target argument, and flags.
    #Pseudo:
      1. DESTRUCTURE argv into command, optional targetArg, and tail rest tokens.
      2. INITIALIZE flags Map.
      3. LOOP through rest tokens, identifying flag keys and values, and store them in the flags map.
      4. RETURN an object containing command, targetArg, and flags.
  SYMBOL createGeminiLimiterFromFlags (function, L54-78, prod)
    #Sig: createGeminiLimiterFromFlags(flags: Map<string, string[]>, outAbs: string): GeminiRateLimiter
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter]
    #CalledBy: [src/cli/main.ts#createAiAdaptersFromFlags]
    #Intent: Creates and returns a GeminiRateLimiter instance configured from CLI flags and tier presets.
    #Pseudo:
      1. Extract tier argument from flags with default fallback to 'free'.
      2. Validate tier against presets, falling back to 'free' if invalid.
      3. Parse rpm, tpm, and rpd from flags using preset values as defaults.
      4. Construct and return a new GeminiRateLimiter using the resolved configuration and state path.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/cli/main.ts#createGeminiLimiterFromFlags and src/cli/main.ts#createAiAdaptersFromFlags share 91.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL createAiAdaptersFromFlags (function, L80-193, prod)
    #Sig: createAiAdaptersFromFlags(flags: Map<string, string[]>, outAbs: string): { distiller?: DistillSymbol | undefined; distillBatch?: DistillSymbolBatch | undefined; batchSize?: number | undefined; embedder?: EmbedBatch | undefined; embedModelName?: string | undefined; specAuditor?: AuditSpecAlignment | undefined; limiter?: GeminiRateLimiter | undefined; }
    #Edges: [CALLS->src/cli/main.ts#createGeminiLimiterFromFlags, CALLS->src/adapters/llm/gemini.adapter.ts#createGeminiDistiller, CALLS->src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller, CALLS->src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder, CALLS->src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor, CALLS->src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller, CALLS->src/adapters/llm/ollama.adapter.ts#createOllamaDistiller, CALLS->src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder, CALLS->src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor]
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Creates and returns various AI adapter functions and configurations based on CLI flags and environment variables.
    #SideEffects: [IO:Network]
    #Pseudo:
      1. MUTATE check feature flags for distillation, clones, and spec auditing.
      2. IF no feature flags are active, RETURN empty object.
      3. RESOLVE LLM provider from flags, environment, or default to ollama.
      4. IF provider is gemini, VALIDATE api-key and CREATE gemini adapters and limiter.
      5. IF provider is openai, CREATE openai-compatible distillation adapter.
      6. ELSE CREATE ollama distillation, embedding, and spec auditing adapters.
  SYMBOL run (function, L195-274, prod)
    #Sig: async run(): Promise<void>
    #Edges: [CALLS->src/cli/main.ts#parseArgs, CALLS->src/domain/config.ts#defaultConfig, CALLS->src/cli/main.ts#createAiAdaptersFromFlags, CALLS->src/pipeline/index-codebase.ts#createIndexPipeline, CALLS->src/domain/renderers/audit-report.ts#buildAuditSummary, CALLS->src/domain/renderers/audit-report.ts#formatAuditText, CALLS->src/adapters/llm/rate-limiter.ts#GeminiRateLimiter.getStats, CALLS->src/adapters/storage/sqlite.adapter.ts#createSqliteStore, CALLS->src/ports/store.port.ts#GraphStore]
    #CalledBy: [file:src/cli/main.ts]
    #Intent: Parses command line arguments to execute either an indexing or auditing workflow for a repository.
    #SideEffects: [IO:FS, IO:Network, IO:DB, MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState]
    #Pseudo:
      1. CALL parseArgs with process arguments to extract command, target argument, and flags.
      2. RESOLVE repository root and output directories.
      3. IF command equals 'index', THEN initialize configuration, AI adapters, and index pipeline, run the indexing process, build and output an audit summary, print rate limiter stats if present, and output completion message.
      4. ELSE IF command equals 'audit', THEN initialize SQLite store, load snapshot, build and print audit summary in JSON or text format, and ensure store is closed in a finally block.
      5. ELSE print usage instructions to the console.

## MODULE: src/domain/analysis/abandonment.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/ir.ts]
  SYMBOL AbandonmentInput (interface, L3-8, unreached)
    #Sig: interface AbandonmentInput { readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly nowEpochSec?: number; readonly threshold?: number }
  SYMBOL AbandonmentResult (interface, L10-13, prod)
    #Sig: interface AbandonmentResult { readonly files: readonly CodeFile[]; readonly findings: readonly Finding[] }
  SYMBOL computeFileAbandonmentScore (function, L23-52, prod)
    #Sig: computeFileAbandonmentScore(file: CodeFile, fileSymbols: readonly CodeSymbol[], nowEpochSec: number): number
    #CalledBy: [src/domain/analysis/abandonment.ts#analyzeAbandonment]
    #Intent: Computes an abandonment score for a file based on age, unreachable symbols, and code rot indicators.
    #Pseudo:
      1. IF file is a test file, RETURN 0.
      2. CALCULATE ageScore based on time elapsed since last commit up to 40 points.
      3. CALCULATE deadScore based on the ratio of unreachable runtime symbols up to 40 points.
      4. CALCULATE rotScore based on TODO counts and deprecated symbol counts up to 20 points.
      5. RETURN the rounded sum of ageScore, deadScore, and rotScore.
  SYMBOL analyzeAbandonment (function, L54-102, prod)
    #Sig: analyzeAbandonment(input: AbandonmentInput): AbandonmentResult
    #Edges: [CALLS->src/domain/analysis/abandonment.ts#computeFileAbandonmentScore, CALLS->src/domain/ir.ts#makeFileNodeId]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Analyzes files and symbols to compute code abandonment scores and generate findings.
    #Pseudo:
      1. GROUP symbols by their file path into a map.
      2. ITERATE over each file, compute abandonment score using file metadata and symbols.
      3. IF file is not a test file and score meets or exceeds threshold, CREATE an abandonment finding.
      4. UPDATE file with the computed abandonment score.
      5. RETURN updated files and accumulated findings.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/analysis/abandonment.ts#analyzeAbandonment and src/domain/analysis/reachability.ts#analyzeReachability share 90.0% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/domain/analysis/boundaries.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/adapters/extractor/path-utils.ts]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL BoundaryRuleSchema (variable, L5-22, prod)
    #Sig: const BoundaryRuleSchema: z.ZodObject<{ name: z.ZodString; from: z.ZodString; disallow: z.ZodArray<z.ZodString>; edgeTypes: z.ZodDefault<z.ZodArray<z.ZodEnum<{ IMP...
  SYMBOL BoundaryRulesFileSchema (variable, L24-26, prod)
    #Sig: const BoundaryRulesFileSchema: z.ZodObject<{ rules: z.ZodArray<z.ZodObject<{ name: z.ZodString; from: z.ZodString; disallow: z.ZodArray<z.ZodString>; edgeTypes: z.ZodDe...
  SYMBOL BoundaryRule (type, L28-28, unreached)
    #Sig: type BoundaryRule = z.infer<typeof BoundaryRuleSchema>
  SYMBOL extractFilePath (function, L30-35, prod)
    #Sig: extractFilePath(nodeId: string): string | null
    #CalledBy: [src/domain/analysis/boundaries.ts#checkBoundaryRules]
    #Intent: Extracts and returns a file path from a given node identifier string.
    #Pseudo:
      1. IF nodeId starts with 'file:', RETURN the substring after 'file:'.
      2. FIND the index of '#' in nodeId.
      3. IF '#' index is greater than 0, RETURN the substring up to that index.
      4. RETURN null.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/analysis/boundaries.ts#extractFilePath and src/domain/analysis/cycles.ts#formatFileLabel share 92.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL checkBoundaryRules (function, L37-76, prod)
    #Sig: checkBoundaryRules(edges: readonly CodeEdge[], rules: readonly BoundaryRule[]): readonly Finding[]
    #Edges: [CALLS->src/domain/analysis/boundaries.ts#extractFilePath, CALLS->src/adapters/extractor/path-utils.ts#matchSimpleGlob]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Analyzes code edges against architectural boundary rules and returns deduplicated findings for any violations.
    #Pseudo:
      1. IF rules array is empty, RETURN an empty array.
      2. Initialize findings array and seen Set for deduplication.
      3. LOOP through each edge in edges, extracting source and target file paths.
      4. LOOP through each rule, checking if edge type matches, source path matches 'from', and target path matches any 'disallow' pattern.
      5. MUTATE seen Set and push a new architectural violation Finding if the violation is unique.
      6. RETURN the accumulated findings array.

## MODULE: src/domain/analysis/clones.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL CloneDetectionInput (interface, L3-8, prod)
    #Sig: interface CloneDetectionInput { readonly symbols: readonly CodeSymbol[]; readonly vectorsByAstHash: ReadonlyMap<string, readonly number[]>; readonly threshold?: number | undefined; readonly minPseudocodeSteps?: number | undefined }
  SYMBOL cosineSimilarity (function, L10-27, prod)
    #Sig: cosineSimilarity(a: readonly number[], b: readonly number[]): number
    #CalledBy: [src/domain/analysis/clones.ts#detectSemanticClones]
    #Intent: Calculates the cosine similarity between two numeric vectors.
    #Pseudo:
      1. IF vector a is empty or lengths of a and b do not match, RETURN 0.
      2. LOOP through each index to calculate dot product, normA, and normB.
      3. COMPUTE denominator as the product of square roots of normA and normB.
      4. IF denominator is 0, RETURN 0, otherwise RETURN dot divided by denominator.
  SYMBOL buildSymbolEmbeddingText (function, L29-38, prod)
    #Sig: buildSymbolEmbeddingText(sym: CodeSymbol): string
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Builds a text representation of a symbol combining its signature, intent, and pseudocode if semantic data is available.
    #Pseudo:
      1. IF symbol contains semantic data, RETURN a formatted string containing signature, intent, and joined pseudocode lines.
      2. OTHERWISE, RETURN a string containing only the signature.
  SYMBOL detectSemanticClones (function, L40-80, prod)
    #Sig: detectSemanticClones(input: CloneDetectionInput): readonly Finding[]
    #Edges: [CALLS->src/domain/analysis/clones.ts#cosineSimilarity]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Detects semantic clone pairs among function and method symbols based on vector cosine similarity.
    #Pseudo:
      1. MUTATE: set default threshold and minSteps from input.
      2. FILTER symbols to get valid candidates based on kind, pseudocode length, and vector presence.
      3. LOOP through each pair of candidates and compute their cosine similarity.
      4. IF similarity meets or exceeds threshold, create and push a semantic clone finding.
      5. RETURN the list of findings.

## MODULE: src/domain/analysis/cycles.ts [role:module, status:active, abandon:8, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/analysis/graph-builder.ts]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL findStronglyConnectedComponents (function, L8-62, prod)
    #Sig: findStronglyConnectedComponents(graph: AdjacencyGraph): readonly (readonly string[])[]
    #Edges: [CALLS->src/domain/analysis/graph-builder.ts#getOutNeighbors]
    #CalledBy: [src/domain/analysis/cycles.ts#detectCircularDependencies, src/domain/analysis/cycles.ts#topologicalOrderLeavesFirst, src/domain/analysis/cycles.ts#computeTopologicalWaves]
    #Intent: Finds strongly connected components in an adjacency graph using Tarjan's algorithm.
    #Pseudo:
      1. SORT graph nodes deterministically.
      2. DEFINE recursive strongConnect function tracking indices, lowlink, and stack.
      3. ITERATE through sorted nodes and invoke strongConnect on unvisited nodes.
      4. COLLECT and return all strongly connected components.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/analysis/cycles.ts#findStronglyConnectedComponents and src/domain/analysis/cycles.ts#topologicalOrderLeavesFirst share 90.2% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/analysis/cycles.ts#findStronglyConnectedComponents and src/domain/analysis/cycles.ts#computeTopologicalWaves share 90.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL formatFileLabel (function, L67-68, prod)
    #Sig: formatFileLabel(nodeId: string): string
    #Intent: Strips the 'file:' prefix from a node identifier if present.
    #Pseudo:
      1. IF nodeId starts with 'file:', RETURN slice starting from index 5.
      2. ELSE, RETURN nodeId unmodified.
  SYMBOL detectCircularDependencies (function, L70-94, prod)
    #Sig: detectCircularDependencies(fileNodeIds: readonly string[], edges: readonly CodeEdge[]): readonly Finding[]
    #Edges: [CALLS->src/domain/analysis/graph-builder.ts#buildGraph, CALLS->src/domain/analysis/cycles.ts#findStronglyConnectedComponents]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Detects runtime circular dependencies among files using runtime import graphs.
    #Pseudo:
      1. CALL buildGraph for runtime import types.
      2. CALL findStronglyConnectedComponents to identify import cycles.
      3. LOOP through SCCs with more than one member, format file labels, and build circular dependency findings.
      4. RETURN the array of findings.
  SYMBOL topologicalOrderLeavesFirst (function, L100-108, unreached)
    #Sig: topologicalOrderLeavesFirst(symbolIds: readonly string[], edges: readonly CodeEdge[]): readonly string[]
    #Edges: [CALLS->src/domain/analysis/graph-builder.ts#buildGraph, CALLS->src/domain/analysis/cycles.ts#findStronglyConnectedComponents]
    #Intent: Returns symbol IDs ordered leaves-first using strongly connected components of the call graph.
    #Pseudo:
      1. CALL buildGraph to create a call adjacency graph.
      2. CALL findStronglyConnectedComponents on the graph.
      3. FLATMAP and sort SCC members deterministically, then return the resulting symbol IDs.
    #Flag [DEAD_CODE:MEDIUM] src/domain/analysis/cycles.ts#topologicalOrderLeavesFirst is not reachable from any production entry point, route handler, or test.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/analysis/cycles.ts#topologicalOrderLeavesFirst and src/domain/analysis/cycles.ts#computeTopologicalWaves share 93.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL computeTopologicalWaves (function, L110-145, prod)
    #Sig: computeTopologicalWaves(symbolIds: readonly string[], edges: readonly CodeEdge[]): readonly (readonly string[])[]
    #Edges: [CALLS->src/domain/analysis/graph-builder.ts#buildGraph, CALLS->src/domain/analysis/cycles.ts#findStronglyConnectedComponents, CALLS->src/domain/analysis/graph-builder.ts#getOutNeighbors]
    #CalledBy: [src/pipeline/distill-semantics.ts#createDistillSemanticsStep]
    #Intent: Computes topological waves of strongly connected components in a call graph for phased execution.
    #Pseudo:
      1. CALL buildGraph with symbol IDs and edges for call types.
      2. CALL findStronglyConnectedComponents to obtain graph components.
      3. MAP nodes to SCC indices and compute maximum child wave for each SCC.
      4. GROUP SCCs into waves and return sorted, non-empty wave arrays.

## MODULE: src/domain/analysis/graph-builder.ts [role:module, status:active, abandon:13, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL AdjacencyGraph (interface, L3-7, prod)
    #Sig: interface AdjacencyGraph { readonly nodes: ReadonlySet<string>; readonly out: ReadonlyMap<string, ReadonlySet<string>>; readonly in: ReadonlyMap<string, ReadonlySet<string>> }
  SYMBOL getOutNeighbors (function, L11-14, prod)
    #Sig: getOutNeighbors(graph: AdjacencyGraph, nodeId: string): ReadonlySet<string>
    #CalledBy: [src/domain/analysis/cycles.ts#findStronglyConnectedComponents, src/domain/analysis/cycles.ts#computeTopologicalWaves, src/domain/analysis/reachability.ts#runBfs]
    #Intent: Returns the set of out-neighbors for a given node in an adjacency graph, or an empty set if not found.
    #Pseudo:
      1. CALL graph.out.get with nodeId.
      2. RETURN the retrieved set if present, otherwise return EMPTY_SET.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/analysis/graph-builder.ts#getOutNeighbors and src/domain/analysis/graph-builder.ts#getInNeighbors share 94.8% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL getInNeighbors (function, L16-19, unreached)
    #Sig: getInNeighbors(graph: AdjacencyGraph, nodeId: string): ReadonlySet<string>
    #Intent: Retrieves the incoming neighbor nodes for a given node from the adjacency graph.
    #Pseudo:
      1. RETRIEVE the incoming neighbor set for nodeId from graph.in map.
      2. RETURN the neighbor set if found, or an empty set fallback.
    #Flag [DEAD_CODE:MEDIUM] src/domain/analysis/graph-builder.ts#getInNeighbors is not reachable from any production entry point, route handler, or test.
  SYMBOL buildGraph (function, L21-56, prod)
    #Sig: buildGraph(nodeIds: Iterable<string>, edges: readonly CodeEdge[], allowedTypes?: ReadonlySet<EdgeType>): AdjacencyGraph
    #CalledBy: [src/domain/analysis/cycles.ts#detectCircularDependencies, src/domain/analysis/cycles.ts#topologicalOrderLeavesFirst, src/domain/analysis/cycles.ts#computeTopologicalWaves, src/domain/analysis/reachability.ts#analyzeReachability]
    #Intent: Builds an adjacency graph from node IDs and edges with optional type filtering.
    #Pseudo:
      1. INITIALIZE nodes set, out map, and incoming map.
      2. LOOP through each edge and check if it matches allowedTypes if provided.
      3. ENSURE source and target nodes exist in the nodes set.
      4. ADD target to out neighbors of source and source to in neighbors of target.
      5. RETURN AdjacencyGraph containing nodes, out, and in maps.

## MODULE: src/domain/analysis/reachability.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/ir.ts, src/domain/analysis/graph-builder.ts]
  SYMBOL ReachabilityInput (interface, L11-17, unreached)
    #Sig: interface ReachabilityInput { readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[]; readonly includeExportedInEntryFiles?: boolean }
  SYMBOL ReachabilityResult (interface, L19-22, prod)
    #Sig: interface ReachabilityResult { readonly symbols: readonly CodeSymbol[]; readonly findings: readonly Finding[] }
  SYMBOL runBfs (function, L48-76, prod)
    #Sig: runBfs(roots: readonly string[], graph: ReturnType<typeof buildGraph>): ReadonlySet<string>
    #Edges: [CALLS->src/domain/analysis/graph-builder.ts#getOutNeighbors]
    #CalledBy: [src/domain/analysis/reachability.ts#analyzeReachability]
    #Intent: Performs a breadth-first search traversal starting from root nodes through an adjacency graph.
    #Pseudo:
      1. INITIALIZE visited set and queue with unique root nodes.
      2. LOOP through the queue while head is less than queue length.
      3. FETCH out-neighbors for current node.
      4. ADD unvisited neighbors to visited set and queue.
      5. RETURN the set of visited nodes.
  SYMBOL analyzeReachability (function, L78-173, prod)
    #Sig: analyzeReachability(input: ReachabilityInput): ReachabilityResult
    #Edges: [CALLS->src/domain/ir.ts#makeFileNodeId, CALLS->src/domain/analysis/graph-builder.ts#buildGraph, CALLS->src/domain/analysis/reachability.ts#runBfs]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Analyzes symbol and file reachability to identify dead code or test-only code using a two-pass BFS graph traversal.
    #Pseudo:
      MUTATE: map files by path and collect all node IDs.
      LOOP: collect production roots from entry files, exported symbols, and route handler edges.
      LOOP: collect test roots from test files and associated symbols.
      CALL: build production and test graphs, then run BFS on both sets of roots.
      LOOP: inspect runtime symbol reachability to generate dead code or test-only findings and update symbol states.
      RETURN: updated symbols and generated findings.

## MODULE: src/domain/config.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL CodemapConfig (interface, L1-8, prod)
    #Sig: interface CodemapConfig { readonly repoRoot: string; readonly outDir: string; readonly tsConfigPath?: string | undefined; readonly entryGlobs: readonly string[]; readonly ignoreGlobs: readonly string[]; readonly abandonmentThreshold: number }
  SYMBOL defaultConfig (function, L10-16, prod)
    #Sig: defaultConfig(repoRoot: string): CodemapConfig
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Generates and returns a default CodemapConfig object using the provided repository root path.
    #Pseudo:
      1. RETURN an object containing the repoRoot, default outDir, empty entry and ignore globs, and abandonmentThreshold.

## MODULE: src/domain/distill/prompt.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts, src/ports/distiller.port.ts]
  SYMBOL SemanticOutputSchema (variable, L5-20, prod)
    #Sig: const SemanticOutputSchema: z.ZodObject<{ intent: z.ZodString; pseudocode: z.ZodArray<z.ZodString>; side_effects: z.ZodDefault<z.ZodArray<z.ZodString>>; throws: z.Zo...
  SYMBOL RawSemanticOutput (type, L22-22, unreached)
    #Sig: type RawSemanticOutput = z.infer<typeof SemanticOutputSchema>
  SYMBOL DISTILL_JSON_SCHEMA (variable, L28-52, prod)
    #Sig: const DISTILL_JSON_SCHEMA: { readonly type: "object"; readonly additionalProperties: false; readonly required: readonly ["intent", "pseudocode", "side_effects", "th...
  SYMBOL DISTILL_SYSTEM_PROMPT (variable, L58-70, prod)
    #Sig: const DISTILL_SYSTEM_PROMPT: "You are a TypeScript static-to-pseudocode compiler.\nRespond ONLY with valid JSON matching the required schema.\n\nRules:\n1. \"intent\"...
  SYMBOL buildDistillUserPrompt (function, L72-99, prod)
    #Sig: buildDistillUserPrompt(input: DistillSymbolInput): string
    #CalledBy: [src/adapters/llm/gemini.adapter.ts#createGeminiDistiller, src/adapters/llm/gemini.adapter.ts#buildBatchUserPrompt, src/adapters/llm/ollama.adapter.ts#createOllamaDistiller, src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller]
    #Intent: Constructs and returns a formatted user prompt string for symbol distillation containing symbol details, JSDoc, callees, and source code.
    #Pseudo:
      1. MUTATE callees list into a formatted string block or 'None'.
      2. MUTATE sourceCode by truncating it if its length exceeds 6000 characters.
      3. RETURN joined sections containing symbol metadata, JSDoc, callees, and source code.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/distill/prompt.ts#buildDistillUserPrompt and src/domain/distill/spec-audit.ts#buildSpecAuditUserPrompt share 91.8% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL parseDistillResponse (function, L104-126, prod)
    #Sig: parseDistillResponse(rawText: string): SemanticSummary
    #CalledBy: [src/adapters/llm/gemini.adapter.ts#createGeminiDistiller, src/adapters/llm/ollama.adapter.ts#createOllamaDistiller, src/adapters/llm/openai-compat.adapter.ts#createOpenAiCompatDistiller]
    #Intent: Cleans a raw LLM response by removing thinking blocks and markdown fences, then parses and validates it against the semantic output schema.
    #Pseudo:
      1. MUTATE rawText by removing think tags and trimming whitespace.
      2. MUTATE text further by removing markdown code fences.
      3. EXTRACT JSON substring using first and last curly braces.
      4. PARSE JSON candidate and validate against SemanticOutputSchema.
      5. RETURN formatted SemanticSummary object containing intent, pseudocode, side effects, throws, and optional anomalies.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/distill/prompt.ts#parseDistillResponse and src/domain/distill/spec-audit.ts#parseSpecAuditResponse share 94.3% semantic similarity in intent/pseudocode. Candidate for consolidation.

## MODULE: src/domain/distill/spec-audit.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/ports/spec-auditor.port.ts]
  SYMBOL SpecAuditOutputSchema (variable, L4-19, prod)
    #Sig: const SpecAuditOutputSchema: z.ZodObject<{ misalignments: z.ZodArray<z.ZodObject<{ kind: z.ZodEnum<{ DOC_DRIFT: "DOC_DRIFT"; MISSING_IMPLEMENTATION: "MISSING_IMPLEMEN...
  SYMBOL SPEC_AUDIT_JSON_SCHEMA (variable, L21-50, prod)
    #Sig: const SPEC_AUDIT_JSON_SCHEMA: { readonly type: "object"; readonly additionalProperties: false; readonly required: readonly ["misalignments"]; readonly properties: { re...
  SYMBOL SPEC_AUDIT_SYSTEM_PROMPT (variable, L52-62, prod)
    #Sig: const SPEC_AUDIT_SYSTEM_PROMPT: "You are a Principal Software Architect auditing alignment between a specification/README and an implemented codebase map.\nRespond ONLY ...
  SYMBOL buildSpecAuditUserPrompt (function, L64-75, prod)
    #Sig: buildSpecAuditUserPrompt(input: SpecAuditInput): string
    #CalledBy: [src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor, src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor]
    #Intent: Constructs a user prompt containing the specification document and a truncated codemap for auditing.
    #Pseudo:
      1. DEFINE maxCodemap limit to 120000 characters.
      2. CONDITIONAL truncate codemapMarkdown if it exceeds maxCodemap.
      3. RETURN formatted string combining the specification document and the compressed codebase map.
  SYMBOL parseSpecAuditResponse (function, L77-98, prod)
    #Sig: parseSpecAuditResponse(rawText: string): readonly SpecMisalignment[]
    #CalledBy: [src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor, src/adapters/llm/spec-auditor.adapter.ts#createOllamaSpecAuditor]
    #Intent: Cleans raw LLM response text, extracts JSON content, and parses it into a list of specification misalignments.
    #Pseudo:
      1. MUTATE rawText by stripping out think tags and markdown code blocks.
      2. EXTRACT substring between the first opening brace and last closing brace.
      3. PARSE the extracted JSON using SpecAuditOutputSchema.
      4. MAP parsed misalignments to return an array of simplified misalignment objects.

## MODULE: src/domain/ir.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL SymbolKind (type, L1-9, unreached)
    #Sig: type SymbolKind = | 'function' | 'method' | 'class' | 'interface' | 'type' | 'enum' | 'variable' | 'route'
  SYMBOL EdgeType (type, L11-19, unreached)
    #Sig: type EdgeType = | 'IMPORTS_RUNTIME' | 'IMPORTS_TYPE' | 'CALLS' | 'REFERENCES' | 'EXTENDS' | 'IMPLEMENTS' | 'TESTS' | 'HANDLES_ROUTE'
  SYMBOL FindingCategory (type, L21-29, unreached)
    #Sig: type FindingCategory = | 'DEAD_CODE' | 'TEST_ONLY_CODE' | 'ABANDONED' | 'CIRCULAR_DEP' | 'ARCH_VIOLATION' | 'ISSUE' | 'MISALIGNMENT' | 'SEMANTIC_CLONE'
  SYMBOL SemanticAnomaly (interface, L31-36, prod)
    #Sig: interface SemanticAnomaly { readonly kind: 'ISSUE' | 'MISALIGNMENT'; readonly type: string; readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'; readonly detail: string }
  SYMBOL SemanticSummary (interface, L38-44, prod)
    #Sig: interface SemanticSummary { readonly intent: string; readonly pseudocode: readonly string[]; readonly sideEffects: readonly string[]; readonly throws: readonly string[]; readonly anomalies?: readonly SemanticAnomaly[] | undefined }
  SYMBOL CodeFile (interface, L45-54, prod)
    #Sig: interface CodeFile { readonly path: string; readonly hash: string; readonly isEntryPoint: boolean; readonly isTestFile: boolean; readonly todoCount: number; readonly lastCommitAt: number | null; readonly commitCount90d: number; readonly abandonmentScore: number }
  SYMBOL CodeSymbol (interface, L56-71, prod)
    #Sig: interface CodeSymbol { readonly id: string; readonly filePath: string; readonly kind: SymbolKind; readonly name: string; readonly qualifiedName: string; readonly signature: string; readonly astHash: string; readonly isExported: boolean; ... }
  SYMBOL CodeEdge (interface, L73-79, prod)
    #Sig: interface CodeEdge { readonly sourceId: string; readonly targetId: string; readonly edgeType: EdgeType; readonly line?: number | undefined; readonly metadata?: Readonly<Record<string, string>> | undefined }
  SYMBOL Finding (interface, L81-89, prod)
    #Sig: interface Finding { readonly id: string; readonly targetId: string; readonly category: FindingCategory; readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'; readonly title: string; readonly detail: string; readonly source: 'STATIC' | 'GIT' | 'LLM' }
  SYMBOL makeFileNodeId (function, L92-92, prod)
    #Sig: makeFileNodeId(relPath: string): string
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline, src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile, src/domain/analysis/abandonment.ts#analyzeAbandonment, src/domain/analysis/reachability.ts#analyzeReachability, src/domain/renderers/codemap-md.ts#renderModuleBlock]
    #Intent: Constructs and returns a unique file node identifier prefixed with 'file:'.
    #Pseudo:
      1. RETURN string formed by prepending 'file:' to relPath.
  SYMBOL makeSymbolId (function, L94-95, prod)
    #Sig: makeSymbolId(relPath: string, qualifiedName: string): string
    #CalledBy: [src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile]
    #Intent: Constructs and returns a unique symbol identifier by combining the relative path and qualified name with a hash sign.
    #Pseudo:
      1. RETURN string formed by combining relPath, '#', and qualifiedName.
  SYMBOL makeRouteNodeId (function, L97-97, prod)
    #Sig: makeRouteNodeId(routeKey: string): string
    #CalledBy: [src/adapters/extractor/framework-rules.ts#nextJsRouterRule, src/adapters/extractor/framework-rules.ts#decoratorControllerRule]
    #Intent: Constructs and returns a unique route node identifier prefixed with 'route:'.
    #Pseudo:
      1. RETURN string formed by prepending 'route:' to routeKey.

## MODULE: src/domain/renderers/audit-report.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts, src/ports/store.port.ts]
  SYMBOL AuditSummary (interface, L4-13, prod)
    #Sig: interface AuditSummary { readonly totals: { readonly files: number; readonly symbols: number; readonly edges: number; readonly findings: number; }; readonly byCategory: Readonly<Record<string, number>>; readonly findings: CodebaseSnapshot['findings'] }
  SYMBOL buildAuditSummary (function, L15-31, prod)
    #Sig: buildAuditSummary(snapshot: CodebaseSnapshot): AuditSummary
    #CalledBy: [src/cli/main.ts#run, src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Builds and returns an audit summary containing entity totals, findings grouped by category, and the list of findings from a codebase snapshot.
    #Pseudo:
      1. MUTATE byCategory map to accumulate finding counts per category.
      2. LOOP through snapshot.findings and increment category counts.
      3. RETURN an AuditSummary object containing entity totals, byCategory map, and findings list.
  SYMBOL formatAuditText (function, L33-65, prod)
    #Sig: formatAuditText(summary: AuditSummary): string
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Formats an audit summary report into a structured text string.
    #Pseudo:
      1. INITIALIZE lines array with header and total counts summary.
      2. DEFINE categories array of finding types.
      3. LOOP through each category, appending count and up to 20 findings to lines.
      4. APPEND truncation notice if findings exceed 20.
      5. RETURN joined lines as a single string.

## MODULE: src/domain/renderers/codemap-md.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/ir.ts]
  IMPORTS_TYPE: [src/ports/store.port.ts]
  SYMBOL formatAge (function, L4-8, prod)
    #Sig: formatAge(lastCommitAt: number | null, nowSec: number): string
    #CalledBy: [src/domain/renderers/codemap-md.ts#renderModuleBlock]
    #Intent: Formats the age of a commit in days relative to the current timestamp.
    #Pseudo:
      1. IF lastCommitAt is null RETURN 'unknown'.
      2. MUTATE days by calculating the difference between nowSec and lastCommitAt converted to days.
      3. RETURN formatted age string.
  SYMBOL groupBy (function, L10-22, prod)
    #Sig: groupBy<T, K>(items: readonly T[], keyFn: (item: T) => K): Map<K, T[]>
    #CalledBy: [src/domain/renderers/codemap-md.ts#renderCodemapMarkdown]
    #Intent: Groups items of an array into a Map using a key generation function.
    #Pseudo:
      1. Initialize an empty Map.
      2. LOOP through each item in items.
      3. CALL keyFn to get the key for the current item.
      4. IF key does not exist in Map, initialize an empty array for it.
      5. MUTATE the list by pushing the current item and RETURN the Map.
  SYMBOL renderCodemapMarkdown (function, L24-46, prod)
    #Sig: renderCodemapMarkdown(snapshot: CodebaseSnapshot, nowEpochSec: number = Math.floor(Date.now() / 1000)): string
    #Edges: [CALLS->src/domain/renderers/codemap-md.ts#groupBy, CALLS->src/domain/renderers/codemap-md.ts#renderModuleBlock]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Generates a structured Markdown codemap representation from a codebase snapshot.
    #Pseudo:
      MUTATE: group symbols, findings, and edges by their respective file or target identifiers into maps.
      MUTATE: initialize markdown header lines with codebase statistics.
      LOOP: sort files alphabetically by path and append rendered module blocks.
      RETURN: joined markdown string.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/renderers/codemap-md.ts#renderCodemapMarkdown and src/domain/renderers/codemap-md.ts#renderModuleBlock share 92.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
    #Flag [SEMANTIC_CLONE:MEDIUM] src/domain/renderers/codemap-md.ts#renderCodemapMarkdown and src/domain/renderers/mermaid.ts#renderArchitectureMermaid share 91.2% semantic similarity in intent/pseudocode. Candidate for consolidation.
  SYMBOL renderModuleBlock (function, L48-131, prod)
    #Sig: renderModuleBlock(file: CodeFile, symbolsByFile: Map<string, CodeSymbol[]>, findingsByTarget: Map<string, Finding[]>, outEdges: Map<string, CodeEdge[]>, inEdges: Map<string, CodeEdge[]>, nowEpochSec: number): string
    #Edges: [CALLS->src/domain/ir.ts#makeFileNodeId, CALLS->src/domain/renderers/codemap-md.ts#formatAge]
    #CalledBy: [src/domain/renderers/codemap-md.ts#renderCodemapMarkdown]
    #Intent: Renders a Markdown block containing module metadata, imports, symbols, and semantic documentation for a code file.
    #Pseudo:
      1. MUTATE fileNodeId by calling makeFileNodeId with file path.
      2. MUTATE role and status based on file properties.
      3. MUTATE out array with the main module header string.
      4. LOOP through outEdges to extract runtime and type imports.
      5. LOOP through findingsByTarget for the file and append formatted flags.
      6. LOOP through sorted symbols by location, appending symbol details, edges, callers, and semantic metadata.
      7. LOOP through findingsByTarget for each symbol and append symbol-level flags.
      8. RETURN joined string of the out array.

## MODULE: src/domain/renderers/mermaid.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/ports/store.port.ts]
  SYMBOL toMermaidId (function, L3-4, prod)
    #Sig: toMermaidId(raw: string): string
    #CalledBy: [src/domain/renderers/mermaid.ts#renderArchitectureMermaid]
    #Intent: Sanitizes a raw string to make it a valid Mermaid identifier.
    #Pseudo:
      1. Replace all non-alphanumeric characters in raw string with underscores.
      2. Prepend 'n_' to the sanitized string and RETURN.
  SYMBOL folderOf (function, L6-10, prod)
    #Sig: folderOf(relPath: string): string
    #CalledBy: [src/domain/renderers/mermaid.ts#renderArchitectureMermaid]
    #Intent: Extracts the top-level folder path up to two levels from a relative file path.
    #Pseudo:
      1. Split relPath by '/' into parts array.
      2. IF parts length is 1 or less RETURN '.'.
      3. RETURN joined path slice of up to 2 parts.
  SYMBOL renderArchitectureMermaid (function, L12-47, prod)
    #Sig: renderArchitectureMermaid(snapshot: CodebaseSnapshot): string
    #Edges: [CALLS->src/domain/renderers/mermaid.ts#folderOf, CALLS->src/domain/renderers/mermaid.ts#toMermaidId]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Generates a Mermaid architecture flowchart representing folder-level runtime dependencies from a codebase snapshot.
    #Pseudo:
      1. LOOP through snapshot files, adding non-test file folder paths to the folders set.
      2. LOOP through snapshot edges, filtering for runtime imports, and add cross-folder relationships to folderEdges.
      3. LOOP through sorted folders to add node declarations to the mermaid lines array.
      4. LOOP through sorted folderEdges to add directed edge declarations to the lines array.
      5. RETURN the joined mermaid diagram string.

## MODULE: src/pipeline/distill-semantics.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/domain/analysis/cycles.ts, src/adapters/llm/rate-limiter.ts]
  IMPORTS_TYPE: [src/domain/ir.ts, src/ports/distiller.port.ts, src/adapters/extractor/source-reader.ts, src/pipeline/runner.ts]
  SYMBOL DistillStepDeps (interface, L13-25, prod)
    #Sig: interface DistillStepDeps { readonly distill?: DistillSymbol | undefined; readonly distillBatch?: DistillSymbolBatch | undefined; readonly batchSize?: number | undefined; readonly maxBatchTokens?: number | undefined; readonly readSlice: (symbol: CodeSymbol) => SourceSlice; readonly loadCachedSemantics: ( astHashes: readonly string[] ) => ReadonlyMap<string, SemanticSummary>; readonly forceRefresh?: boolean | undefined; readonly includeTestFiles?: boolean | undefined; ... }
    #CalledBy: [src/pipeline/distill-semantics.ts#createDistillSemanticsStep]
  SYMBOL extractFindingsFromSemantic (function, L32-44, prod)
    #Sig: extractFindingsFromSemantic(symbolId: string, semantic: SemanticSummary): Finding[]
    #CalledBy: [src/pipeline/distill-semantics.ts#createDistillSemanticsStep]
    #Intent: Extracts and formats finding objects from semantic anomalies.
    #Pseudo:
      1. Map over semantic anomalies or empty array if undefined.
      2. Construct and return finding objects with unique identifiers and metadata.
  SYMBOL chunkInputsBySizeAndTokens (function, L46-70, prod)
    #Sig: chunkInputsBySizeAndTokens(inputs: readonly DistillSymbolInput[], maxItems: number, maxTokens: number): DistillSymbolInput[][]
    #Edges: [CALLS->src/adapters/llm/rate-limiter.ts#estimateInputTokens]
    #CalledBy: [src/pipeline/distill-semantics.ts#createDistillSemanticsStep]
    #Intent: Splits an array of distillation inputs into token and size-limited batches.
    #Pseudo:
      1. MUTATE batches array, current batch array, and currentTokens initialization.
      2. LOOP through each input in the inputs collection.
      3. CALL estimateInputTokens to calculate token estimation for the current input.
      4. IF current batch exceeds maxItems or currentTokens plus estimated tokens exceeds maxTokens, push current batch to batches and reset current state.
      5. MUTATE current batch by pushing the current input and updating currentTokens.
      6. IF current batch is not empty, push it to batches.
      7. RETURN batches.
  SYMBOL createDistillSemanticsStep (function, L72-207, prod)
    #Sig: createDistillSemanticsStep(deps: DistillStepDeps): PipelineStep
    #Edges: [CALLS->src/domain/analysis/cycles.ts#computeTopologicalWaves, CALLS->src/pipeline/distill-semantics.ts#DistillStepDeps, CALLS->src/pipeline/distill-semantics.ts#extractFindingsFromSemantic, CALLS->src/pipeline/distill-semantics.ts#chunkInputsBySizeAndTokens]
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Creates a pipeline step that distills semantics for applicable symbols using topological waves and batch or individual LLM processing.
    #SideEffects: [IO:FS, IO:Network]
    #Pseudo:
      1. IF distill and distillBatch are both disabled, RETURN state.
      2. FILTER symbols to get distillation targets based on kind and test file inclusion rules.
      3. COMPUTE topological waves for target symbols based on dependency edges.
      4. LOAD cached semantics if not forcing refresh.
      5. LOOP through each topological wave and process each symbol using cache or pending distillation inputs.
      6. IF batch distillation is enabled, chunk pending inputs and execute distillBatch.
      7. ELSE IF single distillation is enabled, execute distill for each pending input individually.
      8. UPDATE symbols with distilled semantics and append generated findings to state, then RETURN updated state.

## MODULE: src/pipeline/index-codebase.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_RUNTIME: [src/adapters/extractor/source-reader.ts, src/domain/analysis/abandonment.ts, src/domain/analysis/cycles.ts, src/domain/analysis/reachability.ts, src/domain/ir.ts, src/domain/renderers/audit-report.ts, src/domain/renderers/codemap-md.ts, src/domain/renderers/mermaid.ts, src/pipeline/distill-semantics.ts, src/pipeline/runner.ts, src/domain/analysis/boundaries.ts, src/domain/analysis/clones.ts]
  IMPORTS_TYPE: [src/domain/config.ts, src/ports/extractor.port.ts, src/ports/git.port.ts, src/ports/store.port.ts, src/ports/distiller.port.ts, src/ports/embedder.port.ts, src/ports/spec-auditor.port.ts]
  SYMBOL IndexDeps (interface, L30-48, prod)
    #Sig: interface IndexDeps { readonly extractor: ExtractCodebase; readonly collectGit: CollectGitMetrics; readonly createStore: (dbPath: string) => GraphStore; readonly distiller?: DistillSymbol | undefined; readonly distillBatch?: DistillSymbolBatch | undefined; readonly batchSize?: number | undefined; readonly maxBatchTokens?: number | undefined; readonly forceRefreshLlm?: boolean | undefined; ... }
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
  SYMBOL createIndexPipeline (function, L50-326, prod)
    #Sig: createIndexPipeline(deps: IndexDeps): (config: CodemapConfig) => Promise<PipelineState>
    #Edges: [CALLS->src/pipeline/index-codebase.ts#IndexDeps, CALLS->src/domain/analysis/reachability.ts#analyzeReachability, CALLS->src/domain/ir.ts#makeFileNodeId, CALLS->src/domain/analysis/cycles.ts#detectCircularDependencies, CALLS->src/domain/analysis/abandonment.ts#analyzeAbandonment, CALLS->src/pipeline/distill-semantics.ts#createDistillSemanticsStep, CALLS->src/adapters/extractor/source-reader.ts#createSourceSliceReader, CALLS->src/ports/store.port.ts#GraphStore, CALLS->src/domain/analysis/boundaries.ts#checkBoundaryRules, CALLS->src/domain/analysis/clones.ts#buildSymbolEmbeddingText, CALLS->src/domain/analysis/clones.ts#detectSemanticClones, CALLS->src/domain/renderers/codemap-md.ts#renderCodemapMarkdown, CALLS->src/domain/renderers/mermaid.ts#renderArchitectureMermaid, CALLS->src/domain/renderers/audit-report.ts#buildAuditSummary, CALLS->src/pipeline/runner.ts#composePipeline]
    #CalledBy: [src/cli/main.ts#run]
    #Intent: Creates a codebase indexing pipeline composed of multiple modular analysis and processing steps.
    #SideEffects: [IO:FS, IO:Network]
    #Pseudo:
      1. DEFINE extractStep to read files, symbols, and edges via extractor dependency.
      2. DEFINE gitStep to collect git metadata and update files.
      3. DEFINE reachabilityStep, cyclesStep, and abandonmentStep to analyze reachability, circular dependencies, and file abandonment.
      4. DEFINE distillStep to perform semantic distillation if distillers are configured.
      5. DEFINE boundariesStep to evaluate architectural boundaries.
      6. DEFINE clonesStep to generate embeddings and detect semantic clones.
      7. DEFINE specAuditStep to audit specification alignment against rendered codemap.

## MODULE: src/pipeline/runner.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts, src/domain/config.ts]
  SYMBOL PipelineState (interface, L4-10, prod)
    #Sig: interface PipelineState { readonly config: CodemapConfig; readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[]; readonly findings: readonly Finding[] }
  SYMBOL PipelineStep (type, L12-14, unreached)
    #Sig: type PipelineStep = ( state: PipelineState ) => Promise<PipelineState> | PipelineState
  SYMBOL composePipeline (function, L16-24, prod)
    #Sig: composePipeline(steps: readonly PipelineStep[]): (initial: PipelineState) => Promise<PipelineState>
    #CalledBy: [src/pipeline/index-codebase.ts#createIndexPipeline]
    #Intent: Composes an array of asynchronous pipeline steps into a single executable pipeline function.
    #Pseudo:
      1. Initialize current state with initial argument.
      2. LOOP through each step in steps.
      3. AWAIT and execute step with current state, updating current.
      4. RETURN final current state.

## MODULE: src/ports/distiller.port.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL CalleeContext (interface, L3-8, prod)
    #Sig: interface CalleeContext { readonly id: string; readonly qualifiedName: string; readonly intent: string; readonly sideEffects: readonly string[] }
  SYMBOL DistillSymbolInput (interface, L10-15, prod)
    #Sig: interface DistillSymbolInput { readonly symbol: CodeSymbol; readonly sourceCode: string; readonly jsDoc: string; readonly callees: readonly CalleeContext[] }
  SYMBOL DistillSymbolOutput (interface, L17-19, prod)
    #Sig: interface DistillSymbolOutput { readonly semantic: SemanticSummary }
  SYMBOL DistillSymbol (type, L21-23, unreached)
    #Sig: type DistillSymbol = ( input: DistillSymbolInput ) => Promise<DistillSymbolOutput>
  SYMBOL DistillSymbolBatch (type, L25-27, unreached)
    #Sig: type DistillSymbolBatch = ( inputs: readonly DistillSymbolInput[] ) => Promise<ReadonlyMap<string, SemanticSummary>>

## MODULE: src/ports/embedder.port.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL EmbedInput (interface, L1-4, prod)
    #Sig: interface EmbedInput { readonly key: string; readonly text: string }
  SYMBOL EmbedBatch (type, L6-8, unreached)
    #Sig: type EmbedBatch = ( items: readonly EmbedInput[] ) => Promise<ReadonlyMap<string, readonly number[]>>

## MODULE: src/ports/extractor.port.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL ExtractedFile (type, L3-6, unreached)
    #Sig: type ExtractedFile = Omit< CodeFile, 'lastCommitAt' | 'commitCount90d' | 'abandonmentScore' >
  SYMBOL ExtractionOptions (interface, L8-12, prod)
    #Sig: interface ExtractionOptions { readonly tsConfigPath?: string | undefined; readonly entryGlobs?: readonly string[] | undefined; readonly ignoreGlobs?: readonly string[] | undefined }
  SYMBOL ExtractionResult (interface, L14-18, prod)
    #Sig: interface ExtractionResult { readonly files: readonly ExtractedFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[] }
  SYMBOL ExtractCodebase (type, L20-23, unreached)
    #Sig: type ExtractCodebase = ( repoRoot: string, options?: ExtractionOptions ) => ExtractionResult

## MODULE: src/ports/git.port.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL GitFileMetrics (interface, L1-4, prod)
    #Sig: interface GitFileMetrics { readonly lastCommitAt: number | null; readonly commitCount90d: number }
  SYMBOL CollectGitMetrics (type, L6-9, unreached)
    #Sig: type CollectGitMetrics = ( repoRoot: string, filePaths: readonly string[] ) => Promise<ReadonlyMap<string, GitFileMetrics>>

## MODULE: src/ports/spec-auditor.port.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  SYMBOL SpecMisalignment (interface, L1-7, prod)
    #Sig: interface SpecMisalignment { readonly kind: 'DOC_DRIFT' | 'MISSING_IMPLEMENTATION' | 'UNDOCUMENTED_FEATURE' | 'ARCH_MISMATCH'; readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'; readonly targetId: string; readonly title: string; readonly detail: string }
  SYMBOL SpecAuditInput (interface, L9-13, prod)
    #Sig: interface SpecAuditInput { readonly specName: string; readonly specContent: string; readonly codemapMarkdown: string }
  SYMBOL AuditSpecAlignment (type, L15-17, unreached)
    #Sig: type AuditSpecAlignment = ( input: SpecAuditInput ) => Promise<readonly SpecMisalignment[]>

## MODULE: src/ports/store.port.ts [role:module, status:active, abandon:0, edit:unknown, todos:0]
  IMPORTS_TYPE: [src/domain/ir.ts]
  SYMBOL CodebaseSnapshot (interface, L9-14, prod)
    #Sig: interface CodebaseSnapshot { readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[]; readonly findings: readonly Finding[] }
  SYMBOL GraphStore (interface, L16-31, prod)
    #Sig: interface GraphStore { readonly saveSnapshot: (snapshot: CodebaseSnapshot) => void; readonly loadSnapshot: () => CodebaseSnapshot; readonly getCachedSemantics: ( astHashes: readonly string[] ) => ReadonlyMap<string, SemanticSummary>; readonly getCachedEmbeddings: ( model: string, astHashes: readonly string[] ) => ReadonlyMap<string, readonly number[]>; readonly saveEmbeddings: ( model: string, vectors: ReadonlyMap<string, readonly number[]> ) => void; readonly close: () => void }
    #CalledBy: [src/cli/main.ts#run, src/pipeline/index-codebase.ts#createIndexPipeline]
