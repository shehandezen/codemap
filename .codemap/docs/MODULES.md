# Module Reference

## `src/adapters/extractor/barrel-resolver.ts`
### `resolveTrueSymbol` (function)
```ts
resolveTrueSymbol(symbol: TsMorphSymbol | undefined, checker: TypeChecker): TsMorphSymbol | undefined
```
**Intent:** Unwraps symbol alias chains to locate the true defining symbol.

**Algorithm:**
- 1. IF symbol is falsy RETURN undefined
- 2. MUTATE current = symbol and initialize visited Set
- 3. LOOP up to 12 hops
- 4. IF visited contains current BREAK loop
- 5. MUTATE add current to visited
- 6. IF current is not alias RETURN current
- 7. TRY get aliased symbol via checker, handle errors by returning current

### `isTypeOnlySymbol` (function)
```ts
isTypeOnlySymbol(symbol: TsMorphSymbol): boolean
```
**Intent:** Determines if a symbol exists purely at the TypeScript type level without runtime emit.

**Algorithm:**
- 1. MUTATE flags = symbol.getFlags()
- 2. MUTATE hasType = flags & TYPE_ONLY_FLAGS non-zero
- 3. MUTATE hasRuntime = flags & RUNTIME_VALUE_FLAGS non-zero
- 4. RETURN hasType AND NOT hasRuntime

## `src/adapters/extractor/edge-extractor.ts`
### `EdgeExtractionContext` (interface)
```ts
interface EdgeExtractionContext { readonly repoRoot: string; readonly sourceFile: SourceFile; readonly relPath: string; readonly isTestFile: boolean; readonly checker: TypeChecker; readonly nodeToSymbolId: ReadonlyMap<Node, string>; readonly declarationToSymbolId: ReadonlyMap<Node, string> }
```

### `findEnclosingSymbolId` (function)
```ts
findEnclosingSymbolId(node: Node, nodeToSymbolId: ReadonlyMap<Node, string>): string | undefined
```
**Intent:** Traverses parent nodes to find the enclosing symbol ID from a map.

**Algorithm:**
- 1. MUTATE current = node
- 2. LOOP while current is truthy
- 3. MUTATE id = nodeToSymbolId.get(current)
- 4. IF id is truthy RETURN id
- 5. MUTATE current = current.getParent()
- 6. RETURN undefined

### `resolveDeclarationSymbolId` (function)
```ts
resolveDeclarationSymbolId(decl: Node, repoRoot: string, declarationToSymbolId: ReadonlyMap<Node, string>): string | undefined
```
**Intent:** Resolves the symbol identifier for a declaration node if present within the map or its parent.

**Algorithm:**
- 1. MUTATE direct = lookup decl in declarationToSymbolId map.
- 2. IF direct exists, RETURN direct.
- 3. MUTATE parent = get parent of decl.
- 4. IF parent exists, lookup parent in declarationToSymbolId and RETURN if found.
- 5. MUTATE abs = get file path from decl source file.
- 6. IF abs is not inside repoRoot, RETURN undefined.
- 7. MUTATE rel = convert abs to repo-relative path.
- 8. IF rel is an ignored file, RETURN undefined.
- 9. RETURN undefined.

### `extractEdgesFromFile` (function)
```ts
extractEdgesFromFile(ctx: EdgeExtractionContext): readonly CodeEdge[]
```
**Intent:** Extracts code edges representing imports, calls, class inheritance, and interface extensions from a source file.

**Algorithm:**
- 1. MUTATE edges: initialize as an empty array and construct sourceFileId from relative path.
- 2. LOOP through import declarations in the source file, unwrapping targets and determining runtime versus type-only status.
- 3. LOOP through call and new expressions in the source file, mapping callers and declaration targets to create CALLS and TESTS edges.
- 4. LOOP through class declarations to find extends and implements relationships, creating EXTENDS and IMPLEMENTS edges.
- 5. LOOP through interface declarations to find extends relationships, creating EXTENDS edges.

### `isTestFilePathFromId` (function)
```ts
isTestFilePathFromId(symbolId: string): boolean
```
**Intent:** Checks if a symbol ID originates from a test file path.

**Algorithm:**
- 1. MUTATE filePart = symbolId split by hash or empty string
- 2. RETURN test file regex test on filePart OR filePart includes __tests__/

## `src/adapters/extractor/framework-rules.ts`
### `FrameworkRuleContext` (interface)
```ts
interface FrameworkRuleContext { readonly sourceFile: SourceFile; readonly relPath: string; readonly declarationToSymbolId: ReadonlyMap<Node, string> }
```

### `FrameworkRule` (type)
```ts
type FrameworkRule = (ctx: FrameworkRuleContext) => readonly CodeEdge[]
```

### `nextJsRouterRule` (function)
```ts
nextJsRouterRule({ sourceFile, relPath, declarationToSymbolId, }): CodeEdge[]
```
**Intent:** Detects Next.js App Router route handlers and returns route mapping code edges.

**Algorithm:**
- 1. MUTATE edges to an empty array.
- 2. MATCH relPath against Next.js route file regex.
- 3. IF matched, LOOP through exported declarations matching HTTP verbs.
- 4. CALL makeRouteNodeId and construct CodeEdge for each matching declaration, pushing to edges.
- 5. RETURN edges.

### `decoratorControllerRule` (function)
```ts
decoratorControllerRule({ sourceFile, declarationToSymbolId, }): CodeEdge[]
```
**Intent:** Detects NestJS or routing-controllers decorator endpoints and generates corresponding route code edges.

**Algorithm:**
- 1. MUTATE edges to an empty array.
- 2. LOOP through each class in sourceFile.
- 3. IF class lacks Controller decorator, continue.
- 4. LOOP through each method and its decorators, filtering for route decorators.
- 5. CALL makeRouteNodeId and construct CodeEdge, pushing to edges.
- 6. RETURN edges.

### `DEFAULT_FRAMEWORK_RULES` (variable)
```ts
const DEFAULT_FRAMEWORK_RULES: readonly FrameworkRule[]
```

## `src/adapters/extractor/path-utils.ts`
### `toPosixPath` (function)
```ts
toPosixPath(p: string): string
```
**Intent:** Converts file path separators to POSIX forward slashes.

**Algorithm:**
- 1. MUTATE parts = p split by path.sep
- 2. RETURN parts joined by /

### `toRepoRelative` (function)
```ts
toRepoRelative(repoRoot: string, absPath: string): string
```
**Intent:** Converts an absolute path to a POSIX repository-relative path.

**Algorithm:**
- 1. RESOLVE repoRoot and absPath.
- 2. COMPUTE relative path between repoRoot and absPath.
- 3. CALL toPosixPath on the relative path and RETURN it.

### `isInsideRepo` (function)
```ts
isInsideRepo(repoRoot: string, absPath: string): boolean
```
**Intent:** Determines if an absolute path resides inside the repository root.

**Algorithm:**
- 1. MUTATE rel = relative path from resolved repoRoot to resolved absPath
- 2. RETURN rel is not empty AND does not start with .. AND is not absolute

### `isIgnoredFile` (function)
```ts
isIgnoredFile(relPath: string, extraIgnore: readonly string[] = []): boolean
```
**Intent:** Determines whether a given relative file path should be ignored according to standard exclusions and extra patterns.

**Algorithm:**
- 1. MUTATE normalized path using POSIX path separators.
- 2. IF normalized path contains or starts with node_modules, dist, build, or ends with .d.ts return true.
- 3. RETURN whether any extra ignore pattern matches the normalized path.

### `isTestFilePath` (function)
```ts
isTestFilePath(relPath: string): boolean
```
**Intent:** Determines whether a given relative file path points to a test file or directory.

**Algorithm:**
- 1. CALL toPosixPath with relPath.
- 2. RETURN boolean indicating if path matches test directory or file extension patterns.

### `matchSimpleGlob` (function)
```ts
matchSimpleGlob(target: string, pattern: string): boolean
```
**Intent:** Tests if a target path matches a simple glob pattern.

**Algorithm:**
- 1. CALL toPosixPath with pattern and escape special regex characters.
- 2. REPLACE glob wildcards with corresponding regular expression segments.
- 3. RETURN result of testing target against the generated RegExp.

### `isEntryPointPath` (function)
```ts
isEntryPointPath(relPath: string, entryGlobs: readonly string[] = []): boolean
```
**Intent:** Determines if a given relative file path represents an entry point based on globs and standard naming conventions.

**Algorithm:**
- 1. MUTATE normalized path using POSIX path separators.
- 2. IF normalized path matches any entry glob return true.
- 3. RETURN true if path matches common entry point regex patterns, otherwise false.

## `src/adapters/extractor/signature-printer.ts`
### `computeAstHash` (function)
```ts
computeAstHash(node: Node): string
```
**Intent:** Computes a normalized, comment-insensitive SHA-256 hash of an AST node.

**Algorithm:**
- 1. MUTATE sourceFile = node.getSourceFile()
- 2. MUTATE printed = printer.printNode for compiler node
- 3. MUTATE normalized = printed with whitespace replaced and trimmed
- 4. RETURN sha256 hex digest of normalized

### `computeFileHash` (function)
```ts
computeFileHash(content: string): string
```
**Intent:** Computes the SHA-256 hash of file content string.

**Algorithm:**
- 1. RETURN sha256 hex digest of content

### `formatParams` (function)
```ts
formatParams(params: readonly { getText(): string }[]): string
```
**Intent:** Format a collection of parameters into a single normalized comma-separated string.

**Algorithm:**
- 1. CALL params.map to transform each parameter using getText and normalize whitespace.
- 2. CALL join with ', ' to concatenate the mapped parameters.
- 3. RETURN the resulting string.

### `printFunctionSignature` (function)
```ts
printFunctionSignature(fn: FunctionDeclaration | MethodDeclaration, nameOverride?: string): string
```
**Intent:** Builds and returns a string representation of a function or method signature.

**Algorithm:**
- 1. DETERMINE async prefix and function name.
- 2. COLLECT and format type parameters and parameters.
- 3. RETRIEVE return type text.
- 4. RETURN concatenated signature string.

### `printVariableFunctionSignature` (function)
```ts
printVariableFunctionSignature(varDecl: VariableDeclaration, fn: ArrowFunction | FunctionExpression): string
```
**Intent:** Builds and returns a string representation of a variable-assigned function signature.

**Algorithm:**
- 1. DETERMINE async prefix and variable name.
- 2. COLLECT and format type parameters and parameters from the inner function.
- 3. RETRIEVE return type text.
- 4. RETURN concatenated signature string.

### `printClassSignature` (function)
```ts
printClassSignature(cls: ClassDeclaration): string
```
**Intent:** Generate a string signature representing a class declaration, including generics, heritage clauses, and modifiers.

**Algorithm:**
- 1. MUTATE abstractPrefix with 'abstract ' if the class is abstract, else empty.
- 2. MUTATE name with the class name or 'AnonymousClass'.
- 3. MUTATE generics with type parameters if present.
- 4. BUILD clauses using extends and implements declarations.
- 5. RETURN the combined signature string.

### `printInterfaceSignature` (function)
```ts
printInterfaceSignature(iface: InterfaceDeclaration): string
```
**Intent:** Generate a string signature representing an interface declaration with truncated members if necessary.

**Algorithm:**
- 1. EXTRACT name and type parameters to form generics.
- 2. MAP up to the first 8 interface members, normalizing their text.
- 3. APPEND a truncation suffix if there are more than 8 members.
- 4. RETURN the formatted interface signature.

### `printTypeAliasSignature` (function)
```ts
printTypeAliasSignature(alias: TypeAliasDeclaration): string
```
**Intent:** Generate a string signature representing a type alias declaration with truncation for overly long type definitions.

**Algorithm:**
- 1. EXTRACT name and type parameters to form generics.
- 2. EXTRACT and normalize the raw type node text.
- 3. TRUNCATE the raw type if its length exceeds 160 characters.
- 4. RETURN the formatted type alias signature string.

### `printEnumSignature` (function)
```ts
printEnumSignature(en: EnumDeclaration): string
```
**Intent:** Generate a compact string signature representing an enum declaration and its members.

**Algorithm:**
- 1. MAP enum members to their names and join them with ' | '.
- 2. RETURN the formatted enum signature string with name and members.

### `printVariableValueSignature` (function)
```ts
printVariableValueSignature(varDecl: VariableDeclaration): string
```
**Intent:** Generate a string signature representing a variable declaration and its type with truncation.

**Algorithm:**
- 1. EXTRACT variable name and type text with normalized whitespace.
- 2. TRUNCATE the type text if its length exceeds 140 characters.
- 3. RETURN the formatted constant signature string.

## `src/adapters/extractor/source-reader.ts`
### `SourceSlice` (interface)
```ts
interface SourceSlice { readonly sourceCode: string; readonly jsDoc: string }
```

### `createSourceSliceReader` (function)
```ts
createSourceSliceReader(repoRoot: string): (symbol: CodeSymbol) => SourceSlice
```
**Intent:** Create a function to read source code slices and associated JSDoc comments for given symbols using caching and file system reads.
**Side Effects:** `IO:FS`

**Algorithm:**
- 1. INITIALIZE a fileCache map.
- 2. DEFINE getLines helper to retrieve or read and cache file lines.
- 3. RETURN a closure that takes a CodeSymbol.
- 4. READ target line slice using symbol start and end locations.
- 5. SCAN upward for preceding JSDoc comments and parse them.
- 6. RETURN an object containing sourceCode and jsDoc.

## `src/adapters/extractor/symbol-walker.ts`
### `FileSymbolExtraction` (interface)
```ts
interface FileSymbolExtraction { readonly symbols: readonly CodeSymbol[]; readonly nodeToSymbolId: ReadonlyMap<Node, string>; readonly declarationToSymbolId: ReadonlyMap<Node, string>; readonly todoCount: number }
```

### `hasDeprecatedTag` (function)
```ts
hasDeprecatedTag(node: Node): boolean
```
**Intent:** Determines whether a given AST node has a JSDoc comment with a deprecated tag.

**Algorithm:**
- IF node is not JSDocable, RETURN false.
- CALL node.getJsDocs() and iterate over each doc.
- CHECK if any tag within the JSDoc has a tag name equal to 'deprecated'.
- RETURN true if found, otherwise false.

### `countTodoComments` (function)
```ts
countTodoComments(sourceFile: SourceFile): number
```
**Intent:** Count the total number of TODO, FIXME, or HACK comments in a source file.

**Algorithm:**
- 1. CALL getFullText on the sourceFile.
- 2. MATCH text against regular expression for TODO, FIXME, and HACK comments.
- 3. RETURN the count of matches or zero if none found.

### `extractSymbolsFromFile` (function)
```ts
extractSymbolsFromFile(sourceFile: SourceFile, relPath: string): FileSymbolExtraction
```
**Intent:** Extracts and indexes code symbols from a TypeScript source file AST.

**Algorithm:**
- 1. INITIALIZE empty symbols array and mapping structures.
- 2. LOOP through top-level functions and register valid symbols.
- 3. LOOP through variable statements, registering functions or exported values.
- 4. LOOP through classes and their methods, registering symbols.
- 5. LOOP through interfaces, type aliases, and enums, registering their symbols.
- 6. RETURN extracted symbol lists, mappings, and TODO comment counts.

## `src/adapters/extractor/ts-morph.adapter.ts`
### `dedupeEdges` (function)
```ts
dedupeEdges(edges: readonly CodeEdge[]): readonly CodeEdge[]
```
**Intent:** Deduplicates a collection of code edges using a composite string key.

**Algorithm:**
- INITIALIZE an empty Map 'seen' for unique edges.
- LOOP through each edge in the input array.
- CONSTRUCT a unique key using sourceId, targetId, and edgeType.
- IF 'seen' does not contain the key, STORE the edge in 'seen'.
- RETURN an array containing all values from the 'seen' map.

### `extractFromProject` (function)
```ts
extractFromProject(project: Project, repoRoot: string, options: ExtractionOptions = {}, frameworkRules: readonly FrameworkRule[] = DEFAULT_FRAMEWORK_RULES): ExtractionResult
```
**Intent:** Extracts files, symbols, and code edges from a TypeScript project using a two-pass AST traversal.

**Algorithm:**
- 1. CALL project.getTypeChecker and initialize ignore/entry glob filters.
- 2. LOOP through all project source files, filtering for those inside the repository root and not ignored, collecting valid target files.
- 3. LOOP through target files in Pass 1 to extract file metadata, compute file hashes, accumulate symbols, and map AST nodes and declarations.
- 4. LOOP through file entries in Pass 2 to extract code edges and apply framework-specific synthetic rules.
- 5. CALL dedupeEdges on the accumulated raw edges and RETURN the final ExtractionResult containing files, symbols, and deduplicated edges.

### `extractTsMorph` (function)
```ts
extractTsMorph(repoRoot, options = {}): ExtractionResult
```
**Intent:** Extracts codebase files and symbols using ts-morph by locating a tsconfig or falling back to glob patterns.
**Side Effects:** `IO:FS`

**Algorithm:**
- 1. MUTATE resolvedRoot = path.resolve(repoRoot).
- 2. MUTATE tsConfigCandidate = resolve tsconfig path from options or default location.
- 3. MUTATE hasTsConfig = check if tsConfigCandidate exists using IO:FS.
- 4. MUTATE project = initialize new ts-morph Project with config or fallback options.
- 5. IF hasTsConfig is false, CALL project.addSourceFilesAtPaths with glob patterns for ts and tsx files excluding node_modules.
- 6. RETURN CALL extractFromProject with project, resolvedRoot, and options.

## `src/adapters/git/git-cli.adapter.ts`
### `parseGitLogOutput` (function)
```ts
parseGitLogOutput(stdout: string, nowEpochSec: number = Math.floor(Date.now() / 1000)): ReadonlyMap<string, GitFileMetrics>
```
**Intent:** Parses git log stdout to extract commit timestamps and 90-day commit counts per file.

**Algorithm:**
- INITIALIZE metrics map and compute 90-day cutoff timestamp.
- SPLIT stdout into lines and iterate through each trimmed line.
- IF line represents a commit header, parse and update the current commit timestamp.
- IF no active commit timestamp, skip the line.
- NORMALIZE the file path and retrieve or initialize existing metrics for the file.
- UPDATE the last commit timestamp and increment the 90-day count if within range.
- STORE the updated metrics back into the map and RETURN the final map.

### `collectGitCli` (function)
```ts
async collectGitCli(repoRoot, filePaths): Promise<Map<any, any>>
```
**Intent:** Collects git commit metrics for specified file paths via git CLI execution.
**Side Effects:** `IO:FS`

**Algorithm:**
- 1. TRY executing git log command via execFileAsync.
- 2. CALL parseGitLogOutput with stdout to get all metrics.
- 3. FILTER metrics for requested filePaths into a Map.
- 4. RETURN filtered Map, or empty Map on catch.

## `src/adapters/llm/gemini-embedder.adapter.ts`
### `GeminiEmbedConfig` (interface)
```ts
interface GeminiEmbedConfig { readonly apiKey: string; readonly model?: string | undefined; readonly outputDimensionality?: number | undefined; readonly baseUrl?: string | undefined; readonly limiter: GeminiRateLimiter; readonly fetchFn?: typeof fetch | undefined }
```

### `createGeminiEmbedder` (function)
```ts
createGeminiEmbedder(config: GeminiEmbedConfig): EmbedBatch
```
**Intent:** Creates a batch embedding function using the Gemini API with rate limiting and automatic chunking.
**Side Effects:** `IO:Network`

**Algorithm:**
- 1. MUTATE configure fetch, model, dimensions, base URL, and task type support.
- 2. RETURN an async function that accepts items to embed.
- 3. LOOP through items in chunks of 100.
- 4. CALL estimateInputTokens to estimate chunk token usage.
- 5. CALL config.limiter.execute to perform rate-limited HTTP POST to batchEmbedContents endpoint.
- 6. IF response is not ok, THROW RateLimitHttpError or generic Error.
- 7. CALL reconcile with token usage metadata.
- 8. MUTATE result map with valid embedding vectors and return result.

## `src/adapters/llm/gemini.adapter.ts`
### `GeminiConfig` (interface)
```ts
interface GeminiConfig { readonly apiKey: string; readonly model?: string | undefined; readonly baseUrl?: string | undefined; readonly limiter: GeminiRateLimiter; readonly maxOutputTokensPerSymbol?: number | undefined; readonly thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high' | undefined; readonly timeoutMs?: number | undefined; readonly fetchFn?: typeof fetch | undefined }
```

### `GeminiGenerateResponse` (interface)
```ts
interface GeminiGenerateResponse { candidates?: { content?: { parts?: { text?: string }[] }; }[]; usageMetadata?: { promptTokenCount?: number; cachedContentTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; } }
```

### `parseRetryAfterMs` (function)
```ts
parseRetryAfterMs(headerVal: string | null): number | null
```
**Intent:** Parses a retry-after header value into a millisecond duration.

**Algorithm:**
- IF headerVal is null or empty, RETURN null.
- ATTEMPT to parse headerVal as a numeric seconds value and convert to milliseconds if valid.
- ATTEMPT to parse headerVal as a date string and compute remaining milliseconds relative to current time.
- RETURN null if all parsing attempts fail.

### `callGeminiGenerate` (function)
```ts
async callGeminiGenerate(config: GeminiConfig, userPrompt: string, responseJsonSchema: unknown, maxOutputTokens: number): Promise<string>
```
**Intent:** Calls the Gemini content generation API with rate limiting, timeouts, and token usage reconciliation.
**Side Effects:** `IO:Network`

**Algorithm:**
- 1. MUTATE fetchImpl, model, baseUrl, and timeoutMs from config or default values.
- 2. CALL estimateInputTokens to calculate the estimated input token count.
- 3. CALL config.limiter.execute with the estimated tokens and an asynchronous execution callback.
- 4. IO:NETWORK send an HTTP POST request to the Gemini generateContent endpoint using an AbortController signal.
- 5. IF response is not ok, THROW a RateLimitHttpError or standard Error depending on status code.
- 6. PARSE JSON response data and invoke reconcile if usageMetadata is present, then return the trimmed candidate text.

### `createGeminiDistiller` (function)
```ts
createGeminiDistiller(config: GeminiConfig): DistillSymbol
```
**Intent:** Creates and returns an asynchronous symbol distiller function backed by the Gemini API.
**Side Effects:** `IO:Network`

**Algorithm:**
- 1. MUTATE maxOut with config.maxOutputTokensPerSymbol or default to 1024.
- 2. RETURN an async function that accepts an input symbol and executes distillation.
- 3. CALL buildDistillUserPrompt with input to construct the prompt string.
- 4. CALL callGeminiGenerate with configuration, prompt, schema, and max tokens, and await the raw response.
- 5. CALL parseDistillResponse on the raw response and RETURN an object containing the parsed semantic result.

### `buildBatchUserPrompt` (function)
```ts
buildBatchUserPrompt(inputs: readonly DistillSymbolInput[]): string
```
**Intent:** Builds a formatted batch user prompt containing multiple symbol distillation items.

**Algorithm:**
- 1. MAP each input item to a formatted string using index and symbol ID, calling buildDistillUserPrompt.
- 2. JOIN the instruction header and the mapped blocks with double newlines and RETURN.

### `createGeminiBatchDistiller` (function)
```ts
createGeminiBatchDistiller(config: GeminiConfig): DistillSymbolBatch
```
**Intent:** Creates a batch distiller function that processes multiple symbols using the Gemini API, with single-item fallbacks and batch parsing.
**Side Effects:** `IO:Network`

**Algorithm:**
- 1. MUTATE singleDistill = CALL createGeminiDistiller with config.
- 2. MUTATE maxOutPerSymbol = resolve maxOutputTokensPerSymbol or default to 768.
- 3. RETURN async function taking inputs array.
- 4. MUTATE outMap = new Map.
- 5. IF inputs length is 0, RETURN outMap.
- 6. IF inputs length is 1, CALL singleDistill, populate outMap, and RETURN outMap.
- 7. MUTATE raw = CALL callGeminiGenerate with batch prompt, schema, and calculated max tokens (IO:Network).
- 8. MUTATE parsed = parse raw response string using JSON.parse and BatchResponseSchema.
- 9. LOOP through parsed results, populating outMap with semantic summaries.
- 10. LOOP through inputs, and for any missing ID in outMap, CALL singleDistill as fallback and update outMap.
- 11. RETURN outMap.

## `src/adapters/llm/ollama-embedder.adapter.ts`
### `OllamaEmbedConfig` (interface)
```ts
interface OllamaEmbedConfig { readonly baseUrl: string; readonly model?: string | undefined; readonly fetchFn?: typeof fetch | undefined }
```

### `createOllamaEmbedder` (function)
```ts
createOllamaEmbedder(config: OllamaEmbedConfig): EmbedBatch
```
**Intent:** Creates a batch embedding function that interacts with an Ollama endpoint to generate vector representations.
**Side Effects:** `IO:HTTP`

**Algorithm:**
- 1. MUTATE fetchImpl, baseUrl, and model from configuration parameters.
- 2. RETURN an async batch embedding function accepting items.
- 3. IF items array is empty, RETURN an empty Map.
- 4. IO:CALL fetchImpl with POST request containing the model and item texts to the API endpoint.
- 5. IF response is not ok, THROW an Error containing the status and response text.
- 6. PARSE response JSON to extract embeddings and populate the output map using item keys and vector indices.
- 7. RETURN the output map.

## `src/adapters/llm/ollama.adapter.ts`
### `OllamaConfig` (interface)
```ts
interface OllamaConfig { readonly baseUrl: string; readonly model: string; readonly numCtx?: number | undefined; readonly timeoutMs?: number | undefined; readonly fetchFn?: typeof fetch | undefined }
```

### `createOllamaDistiller` (function)
```ts
createOllamaDistiller(config: OllamaConfig): DistillSymbol
```
**Intent:** Creates an asynchronous distillation function that communicates with an Ollama LLM endpoint.
**Side Effects:** `IO:HTTP`

**Algorithm:**
- 1. NORMALIZE base URL, establish fetch implementation, and set up a timeout controller.
- 2. MAKE POST request to Ollama chat API with system prompt and user prompt.
- 3. CHECK response status and THROW error if not ok.
- 4. PARSE response JSON and extract content, throwing error if missing.
- 5. PARSE and RETURN the distill response via parseDistillResponse inside a finally block clearing the timeout.

## `src/adapters/llm/openai-compat.adapter.ts`
### `OpenAiCompatConfig` (interface)
```ts
interface OpenAiCompatConfig { readonly baseUrl: string; readonly model: string; readonly apiKey?: string | undefined; readonly timeoutMs?: number | undefined; readonly fetchFn?: typeof fetch | undefined }
```

### `createOpenAiCompatDistiller` (function)
```ts
createOpenAiCompatDistiller(config: OpenAiCompatConfig): DistillSymbol
```
**Intent:** Creates an asynchronous distillation function that communicates with an OpenAI-compatible LLM endpoint.
**Side Effects:** `IO:HTTP`

**Algorithm:**
- 1. CONFIGURE headers, base URL, and timeout controller.
- 2. MAKE POST request to chat completions API with schema and messages.
- 3. CHECK response status and THROW error if not ok.
- 4. EXTRACT message content from response JSON, throwing if empty.
- 5. RETURN parsed response using parseDistillResponse.

## `src/adapters/llm/rate-limiter.ts`
### `GeminiUsageTier` (type)
```ts
type GeminiUsageTier = 'free' | 'tier1' | 'tier2' | 'tier3'
```

### `GeminiPricingRates` (interface)
```ts
interface GeminiPricingRates { readonly inputPer1MUsd: number; readonly cachedInputPer1MUsd: number; readonly outputPer1MUsd: number }
```

### `RateLimiterConfig` (interface)
```ts
interface RateLimiterConfig { readonly rpm: number; readonly tpm: number; readonly rpd: number | null; readonly maxSpendPer10MinUsd: number | null; readonly maxConcurrent: number; readonly maxRetries: number; readonly baseBackoffMs: number; readonly pricing?: GeminiPricingRates | undefined; ... }
```

### `TokenUsageReport` (interface)
```ts
interface TokenUsageReport { readonly inputTokens: number; readonly cachedInputTokens: number; readonly outputTokens: number }
```

### `DailyQuotaExhaustedError` (class)
```ts
class DailyQuotaExhaustedError extends Error
```

### `RateLimitHttpError` (class)
```ts
class RateLimitHttpError extends Error
```

### `GEMINI_TIER_PRESETS` (variable)
```ts
const GEMINI_TIER_PRESETS: Readonly<Record<GeminiUsageTier, Pick<RateLimiterConfig, "rpm" | "tpm" | "rpd" | "maxSpendPer10MinUsd" | "maxConcurrent">>>
```

### `DEFAULT_FLASH_LITE_PRICING` (variable)
```ts
const DEFAULT_FLASH_LITE_PRICING: GeminiPricingRates
```

### `getPacificDateKey` (function)
```ts
getPacificDateKey(epochMs: number): string
```
**Intent:** Returns the date formatted as YYYY-MM-DD for the Pacific Time zone given an epoch timestamp.

**Algorithm:**
- 1. CALL DateTimeFormat with 'en-CA' locale and 'America/Los_Angeles' time zone on the given epoch timestamp.
- 2. EXTRACT year, month, and day format parts with fallbacks.
- 3. RETURN formatted date string in YYYY-MM-DD format.

### `estimateInputTokens` (function)
```ts
estimateInputTokens(text: string, schemaOverheadTokens = 350): number
```
**Intent:** Estimates the number of input tokens for a given text string with added schema overhead.

**Algorithm:**
- 1. MUTATE compute byte length of input text using utf8 encoding.
- 2. DIVIDE byte length by 3.5 and round up to next integer.
- 3. ADD schemaOverheadTokens and RETURN the result.

### `RequestEntry` (interface)
```ts
interface RequestEntry { ts: number; inputTokens: number }
```

### `SpendEntry` (interface)
```ts
interface SpendEntry { ts: number; usd: number }
```

### `PersistedRpdState` (interface)
```ts
interface PersistedRpdState { pacificDate: string; count: number }
```

### `QuotaReservation` (interface)
```ts
interface QuotaReservation { reconcile: (usage: TokenUsageReport) => void; releaseConcurrency: () => void }
```

### `GeminiRateLimiter` (class)
```ts
class GeminiRateLimiter
```

### `GeminiRateLimiter.loadDailyState` (method)
```ts
GeminiRateLimiter.loadDailyState(): PersistedRpdState
```
**Intent:** Loads and validates the daily rate limiter state from disk, resetting it if corrupt or outdated.
**Side Effects:** `IO:FS`

**Algorithm:**
- 1. GET current Pacific date key.
- 2. CHECK if state path exists; if not, RETURN default state with zero count.
- 3. READ and parse file content as JSON inside try-catch block.
- 4. VERIFY date matches today and count is a number, returning state if valid.
- 5. RETURN default state if parsing fails or validation fails.

### `GeminiRateLimiter.saveDailyState` (method)
```ts
GeminiRateLimiter.saveDailyState(): void
```
**Intent:** Persists the daily rate limiter state to disk as a JSON file if configured.
**Side Effects:** `IO:FS`

**Algorithm:**
- IF rpdStatePath configuration is missing, RETURN early.
- ENSURE the target directory exists recursively using file system operations.
- SERIALIZE dailyState to a JSON string and WRITE it to the configured state path.

### `GeminiRateLimiter.pruneWindows` (method)
```ts
GeminiRateLimiter.pruneWindows(currentMs: number): void
```
**Intent:** Prunes expired request timestamps from sliding minute/spend windows and resets daily counters if the date changed.
**Side Effects:** `MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS`

**Algorithm:**
- 1. REMOVE minute requests older than one minute cutoff.
- 2. REMOVE spend window entries older than ten minutes cutoff.
- 3. CHECK if stored Pacific date differs from today.
- 4. IF date changed, RESET daily state count and SAVE daily state.

### `GeminiRateLimiter.currentMinuteTokens` (method)
```ts
GeminiRateLimiter.currentMinuteTokens(): number
```
**Intent:** Calculates the total input tokens used within the current minute tracking window.

**Algorithm:**
- INITIALIZE sum to zero.
- LOOP through each request entry in minuteRequests.
- ACCUMULATE inputTokens into sum.
- RETURN the final sum.

### `GeminiRateLimiter.currentTenMinSpend` (method)
```ts
GeminiRateLimiter.currentTenMinSpend(): number
```
**Intent:** Calculates the total spend in USD across the ten-minute spend window.

**Algorithm:**
- INITIALIZE sum to zero.
- LOOP through each spend entry in spendWindow.
- ACCUMULATE usd into sum.
- RETURN the final sum.

### `GeminiRateLimiter.computeSpendUsd` (method)
```ts
GeminiRateLimiter.computeSpendUsd(usage: TokenUsageReport): number
```
**Intent:** Computes the total USD spend for a given token usage report based on configured pricing.

**Algorithm:**
- CALCULATE uncached input tokens as max of 0 and inputTokens minus cachedInputTokens.
- COMPUTE spend by multiplying uncached input, cached input, and output tokens by their respective 1M pricing rates.
- RETURN the total sum of costs.

### `GeminiRateLimiter.acquire` (method)
```ts
async GeminiRateLimiter.acquire(estimatedInputTokens: number, estimatedOutputTokens = 600): Promise<QuotaReservation>
```
**Intent:** Acquires rate limit permission for a Gemini LLM request, waiting or throwing if quotas are exceeded.
**Side Effects:** `MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS`

**Algorithm:**
- 1. IF estimated input tokens exceed TPM limit THROW an error.
- 2. ENTER a gate check loop inside an asynchronous queue chain.
- 3. PRUNE sliding windows and check RPD, global cooldown, concurrency, RPM, TPM, and spend limits.
- 4. IF any limit blocks execution, wait and repeat check; otherwise record request/spend entry and update states.
- 5. SAVE daily state and increment in-flight count, returning the quota reservation object.

### `GeminiRateLimiter.execute` (method)
```ts
async GeminiRateLimiter.execute<T>(estimatedInputTokens: number, fn: (reconcile: (usage: TokenUsageReport) => void) => Promise<T>, estimatedOutputTokens = 600): Promise<T>
```
**Intent:** Executes an LLM function call with rate-limiting, retries, exponential backoff, and token usage reconciliation.
**Side Effects:** `MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS`

**Algorithm:**
- 1. LOOP from attempt = 0 up to maxRetries.
- 2. CALL acquire to reserve rate limit slots.
- 3. TRY to execute the passed function with a reconciliation callback.
- 4. CATCH error, reconcile token usage if not already reconciled, and handle specific rate limit or quota errors.
- 5. IF daily quota exhausted or max retries exceeded, THROW error.
- 6. IF rate limit error with 429/503 status, calculate backoff with jitter, sleep, and continue loop.
- 7. FINALLY release concurrency reservation.

### `GeminiRateLimiter.getStats` (method)
```ts
GeminiRateLimiter.getStats(): { readonly dailyRequests: number; readonly pacificDate: string; readonly minuteRequests: number; readonly minuteInputTokens: number; readonly tenMinSpendUsd: number; }
```
**Intent:** Retrieves current usage statistics and sliding window metrics for the rate limiter.
**Side Effects:** `MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState, IO:FS`

**Algorithm:**
- 1. CALL pruneWindows with current timestamp.
- 2. RETURN an object containing daily request counts, Pacific date, minute request count, minute input tokens, and ten-minute spend USD.

## `src/adapters/llm/spec-auditor.adapter.ts`
### `createGeminiSpecAuditor` (function)
```ts
createGeminiSpecAuditor(config: { readonly apiKey: string; readonly model?: string | undefined; readonly limiter: GeminiRateLimiter; readonly fetchFn?: typeof fetch | undefined; }): AuditSpecAlignment
```
**Intent:** Creates a specification auditor function using the Gemini API to analyze spec and code alignment.
**Side Effects:** `IO:Network`

**Algorithm:**
- 1. MUTATE configure fetch implementation and model name.
- 2. RETURN an async function that accepts input for specification auditing.
- 3. CALL buildSpecAuditUserPrompt to generate user prompt text.
- 4. CALL estimateInputTokens to compute input token count.
- 5. CALL config.limiter.execute to perform rate-limited HTTP POST to generateContent endpoint.
- 6. IF response is not ok, THROW RateLimitHttpError or generic Error.
- 7. CALL reconcile with usage metadata if present.
- 8. CALL parseSpecAuditResponse on raw output and return the result.

### `createOllamaSpecAuditor` (function)
```ts
createOllamaSpecAuditor(config: { readonly baseUrl: string; readonly model: string; readonly fetchFn?: typeof fetch | undefined; }): AuditSpecAlignment
```
**Intent:** Creates an Ollama spec auditor function that calls the Ollama API to audit specification alignment and parses the result.
**Side Effects:** `IO:HTTP`

**Algorithm:**
- 1. MUTATE: resolve fetch implementation and normalize base URL.
- 2. RETURN an asynchronous audit function taking input.
- 3. IO: CALL fetchImpl to POST chat request to Ollama API.
- 4. IF response is not ok, THROW Error with status and response text.
- 5. PARSE JSON response data from response stream.
- 6. RETURN parsed spec audit response using parseSpecAuditResponse.

## `src/adapters/storage/sqlite.adapter.ts`
### `FileRow` (interface)
```ts
interface FileRow { path: string; hash: string; is_entry_point: number; is_test_file: number; todo_count: number; last_commit_at: number | null; commit_count_90d: number; abandonment_score: number }
```

### `SymbolRow` (interface)
```ts
interface SymbolRow { id: string; file_path: string; kind: CodeSymbol['kind']; name: string; qualified_name: string; signature: string; ast_hash: string; is_exported: number; ... }
```

### `EdgeRow` (interface)
```ts
interface EdgeRow { source_id: string; target_id: string; edge_type: CodeEdge['edgeType']; line: number | null; metadata_json: string | null }
```

### `FindingRow` (interface)
```ts
interface FindingRow { id: string; target_id: string; category: Finding['category']; severity: Finding['severity']; title: string; detail: string; source: Finding['source'] }
```

### `createSqliteStore` (function)
```ts
createSqliteStore(dbPath: string): GraphStore
```
**Intent:** Initializes a SQLite database store and returns graph persistence and retrieval handlers.
**Side Effects:** `IO:FS, IO:DB, MUTATE:param`

**Algorithm:**
- 1. IO:FS create directory path for the sqlite database.
- 2. MUTATE db connection and execute schema creation SQL.
- 3. PREPARE SQL statements for insertion and updates.
- 4. DEFINE transactions for saving snapshots and embedding vectors.
- 5. RETURN object exposing saveSnapshot, loadSnapshot, getCachedSemantics, and getCachedEmbeddings.

## `src/adapters/storage/sqlite.schema.ts`
### `SCHEMA_SQL` (variable)
```ts
const SCHEMA_SQL: "\nPRAGMA journal_mode = WAL;\nPRAGMA foreign_keys = ON;\n\nCREATE TABLE IF NOT EXISTS files (\n path TEXT PRIMARY KEY,\n hash TEXT NOT N...
```

## `src/cli/main.ts`
### `parseArgs` (function)
```ts
parseArgs(argv: readonly string[]): { command: string; targetArg: string | undefined; flags: Map<string, string[]>; }
```
**Intent:** Parses command line arguments into command, target argument, and flags.

**Algorithm:**
- 1. DESTRUCTURE argv into command, optional targetArg, and tail rest tokens.
- 2. INITIALIZE flags Map.
- 3. LOOP through rest tokens, identifying flag keys and values, and store them in the flags map.
- 4. RETURN an object containing command, targetArg, and flags.

### `createGeminiLimiterFromFlags` (function)
```ts
createGeminiLimiterFromFlags(flags: Map<string, string[]>, outAbs: string): GeminiRateLimiter
```
**Intent:** Creates and returns a GeminiRateLimiter instance configured from CLI flags and tier presets.

**Algorithm:**
- 1. Extract tier argument from flags with default fallback to 'free'.
- 2. Validate tier against presets, falling back to 'free' if invalid.
- 3. Parse rpm, tpm, and rpd from flags using preset values as defaults.
- 4. Construct and return a new GeminiRateLimiter using the resolved configuration and state path.

### `createAiAdaptersFromFlags` (function)
```ts
createAiAdaptersFromFlags(flags: Map<string, string[]>, outAbs: string): { distiller?: DistillSymbol | undefined; distillBatch?: DistillSymbolBatch | undefined; batchSize?: number | undefined; embedder?: EmbedBatch | undefined; embedModelName?: string | undefined; specAuditor?: AuditSpecAlignment | undefined; limiter?: GeminiRateLimiter | undefined; }
```
**Intent:** Creates and returns various AI adapter functions and configurations based on CLI flags and environment variables.
**Side Effects:** `IO:Network`

**Algorithm:**
- 1. MUTATE check feature flags for distillation, clones, and spec auditing.
- 2. IF no feature flags are active, RETURN empty object.
- 3. RESOLVE LLM provider from flags, environment, or default to ollama.
- 4. IF provider is gemini, VALIDATE api-key and CREATE gemini adapters and limiter.
- 5. IF provider is openai, CREATE openai-compatible distillation adapter.
- 6. ELSE CREATE ollama distillation, embedding, and spec auditing adapters.

### `run` (function)
```ts
async run(): Promise<void>
```
**Intent:** Parses command line arguments to execute either an indexing or auditing workflow for a repository.
**Side Effects:** `IO:FS, IO:Network, IO:DB, MUTATE:this.minuteRequests, MUTATE:this.spendWindow, MUTATE:this.dailyState`

**Algorithm:**
- 1. CALL parseArgs with process arguments to extract command, target argument, and flags.
- 2. RESOLVE repository root and output directories.
- 3. IF command equals 'index', THEN initialize configuration, AI adapters, and index pipeline, run the indexing process, build and output an audit summary, print rate limiter stats if present, and output completion message.
- 4. ELSE IF command equals 'audit', THEN initialize SQLite store, load snapshot, build and print audit summary in JSON or text format, and ensure store is closed in a finally block.
- 5. ELSE print usage instructions to the console.

## `src/domain/analysis/abandonment.ts`
### `AbandonmentInput` (interface)
```ts
interface AbandonmentInput { readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly nowEpochSec?: number; readonly threshold?: number }
```

### `AbandonmentResult` (interface)
```ts
interface AbandonmentResult { readonly files: readonly CodeFile[]; readonly findings: readonly Finding[] }
```

### `computeFileAbandonmentScore` (function)
```ts
computeFileAbandonmentScore(file: CodeFile, fileSymbols: readonly CodeSymbol[], nowEpochSec: number): number
```
**Intent:** Computes an abandonment score for a file based on age, unreachable symbols, and code rot indicators.

**Algorithm:**
- 1. IF file is a test file, RETURN 0.
- 2. CALCULATE ageScore based on time elapsed since last commit up to 40 points.
- 3. CALCULATE deadScore based on the ratio of unreachable runtime symbols up to 40 points.
- 4. CALCULATE rotScore based on TODO counts and deprecated symbol counts up to 20 points.
- 5. RETURN the rounded sum of ageScore, deadScore, and rotScore.

### `analyzeAbandonment` (function)
```ts
analyzeAbandonment(input: AbandonmentInput): AbandonmentResult
```
**Intent:** Analyzes files and symbols to compute code abandonment scores and generate findings.

**Algorithm:**
- 1. GROUP symbols by their file path into a map.
- 2. ITERATE over each file, compute abandonment score using file metadata and symbols.
- 3. IF file is not a test file and score meets or exceeds threshold, CREATE an abandonment finding.
- 4. UPDATE file with the computed abandonment score.
- 5. RETURN updated files and accumulated findings.

## `src/domain/analysis/boundaries.ts`
### `BoundaryRuleSchema` (variable)
```ts
const BoundaryRuleSchema: z.ZodObject<{ name: z.ZodString; from: z.ZodString; disallow: z.ZodArray<z.ZodString>; edgeTypes: z.ZodDefault<z.ZodArray<z.ZodEnum<{ IMP...
```

### `BoundaryRulesFileSchema` (variable)
```ts
const BoundaryRulesFileSchema: z.ZodObject<{ rules: z.ZodArray<z.ZodObject<{ name: z.ZodString; from: z.ZodString; disallow: z.ZodArray<z.ZodString>; edgeTypes: z.ZodDe...
```

### `BoundaryRule` (type)
```ts
type BoundaryRule = z.infer<typeof BoundaryRuleSchema>
```

### `extractFilePath` (function)
```ts
extractFilePath(nodeId: string): string | null
```
**Intent:** Extracts and returns a file path from a given node identifier string.

**Algorithm:**
- 1. IF nodeId starts with 'file:', RETURN the substring after 'file:'.
- 2. FIND the index of '#' in nodeId.
- 3. IF '#' index is greater than 0, RETURN the substring up to that index.
- 4. RETURN null.

### `checkBoundaryRules` (function)
```ts
checkBoundaryRules(edges: readonly CodeEdge[], rules: readonly BoundaryRule[]): readonly Finding[]
```
**Intent:** Analyzes code edges against architectural boundary rules and returns deduplicated findings for any violations.

**Algorithm:**
- 1. IF rules array is empty, RETURN an empty array.
- 2. Initialize findings array and seen Set for deduplication.
- 3. LOOP through each edge in edges, extracting source and target file paths.
- 4. LOOP through each rule, checking if edge type matches, source path matches 'from', and target path matches any 'disallow' pattern.
- 5. MUTATE seen Set and push a new architectural violation Finding if the violation is unique.
- 6. RETURN the accumulated findings array.

## `src/domain/analysis/clones.ts`
### `CloneDetectionInput` (interface)
```ts
interface CloneDetectionInput { readonly symbols: readonly CodeSymbol[]; readonly vectorsByAstHash: ReadonlyMap<string, readonly number[]>; readonly threshold?: number | undefined; readonly minPseudocodeSteps?: number | undefined }
```

### `cosineSimilarity` (function)
```ts
cosineSimilarity(a: readonly number[], b: readonly number[]): number
```
**Intent:** Calculates the cosine similarity between two numeric vectors.

**Algorithm:**
- 1. IF vector a is empty or lengths of a and b do not match, RETURN 0.
- 2. LOOP through each index to calculate dot product, normA, and normB.
- 3. COMPUTE denominator as the product of square roots of normA and normB.
- 4. IF denominator is 0, RETURN 0, otherwise RETURN dot divided by denominator.

### `buildSymbolEmbeddingText` (function)
```ts
buildSymbolEmbeddingText(sym: CodeSymbol): string
```
**Intent:** Builds a text representation of a symbol combining its signature, intent, and pseudocode if semantic data is available.

**Algorithm:**
- 1. IF symbol contains semantic data, RETURN a formatted string containing signature, intent, and joined pseudocode lines.
- 2. OTHERWISE, RETURN a string containing only the signature.

### `detectSemanticClones` (function)
```ts
detectSemanticClones(input: CloneDetectionInput): readonly Finding[]
```
**Intent:** Detects semantic clone pairs among function and method symbols based on vector cosine similarity.

**Algorithm:**
- 1. MUTATE: set default threshold and minSteps from input.
- 2. FILTER symbols to get valid candidates based on kind, pseudocode length, and vector presence.
- 3. LOOP through each pair of candidates and compute their cosine similarity.
- 4. IF similarity meets or exceeds threshold, create and push a semantic clone finding.
- 5. RETURN the list of findings.

## `src/domain/analysis/cycles.ts`
### `findStronglyConnectedComponents` (function)
```ts
findStronglyConnectedComponents(graph: AdjacencyGraph): readonly (readonly string[])[]
```
**Intent:** Finds strongly connected components in an adjacency graph using Tarjan's algorithm.

**Algorithm:**
- 1. SORT graph nodes deterministically.
- 2. DEFINE recursive strongConnect function tracking indices, lowlink, and stack.
- 3. ITERATE through sorted nodes and invoke strongConnect on unvisited nodes.
- 4. COLLECT and return all strongly connected components.

### `formatFileLabel` (function)
```ts
formatFileLabel(nodeId: string): string
```
**Intent:** Strips the 'file:' prefix from a node identifier if present.

**Algorithm:**
- 1. IF nodeId starts with 'file:', RETURN slice starting from index 5.
- 2. ELSE, RETURN nodeId unmodified.

### `detectCircularDependencies` (function)
```ts
detectCircularDependencies(fileNodeIds: readonly string[], edges: readonly CodeEdge[]): readonly Finding[]
```
**Intent:** Detects runtime circular dependencies among files using runtime import graphs.

**Algorithm:**
- 1. CALL buildGraph for runtime import types.
- 2. CALL findStronglyConnectedComponents to identify import cycles.
- 3. LOOP through SCCs with more than one member, format file labels, and build circular dependency findings.
- 4. RETURN the array of findings.

### `topologicalOrderLeavesFirst` (function)
```ts
topologicalOrderLeavesFirst(symbolIds: readonly string[], edges: readonly CodeEdge[]): readonly string[]
```
**Intent:** Returns symbol IDs ordered leaves-first using strongly connected components of the call graph.

**Algorithm:**
- 1. CALL buildGraph to create a call adjacency graph.
- 2. CALL findStronglyConnectedComponents on the graph.
- 3. FLATMAP and sort SCC members deterministically, then return the resulting symbol IDs.

### `computeTopologicalWaves` (function)
```ts
computeTopologicalWaves(symbolIds: readonly string[], edges: readonly CodeEdge[]): readonly (readonly string[])[]
```
**Intent:** Computes topological waves of strongly connected components in a call graph for phased execution.

**Algorithm:**
- 1. CALL buildGraph with symbol IDs and edges for call types.
- 2. CALL findStronglyConnectedComponents to obtain graph components.
- 3. MAP nodes to SCC indices and compute maximum child wave for each SCC.
- 4. GROUP SCCs into waves and return sorted, non-empty wave arrays.

## `src/domain/analysis/graph-builder.ts`
### `AdjacencyGraph` (interface)
```ts
interface AdjacencyGraph { readonly nodes: ReadonlySet<string>; readonly out: ReadonlyMap<string, ReadonlySet<string>>; readonly in: ReadonlyMap<string, ReadonlySet<string>> }
```

### `getOutNeighbors` (function)
```ts
getOutNeighbors(graph: AdjacencyGraph, nodeId: string): ReadonlySet<string>
```
**Intent:** Returns the set of out-neighbors for a given node in an adjacency graph, or an empty set if not found.

**Algorithm:**
- 1. CALL graph.out.get with nodeId.
- 2. RETURN the retrieved set if present, otherwise return EMPTY_SET.

### `getInNeighbors` (function)
```ts
getInNeighbors(graph: AdjacencyGraph, nodeId: string): ReadonlySet<string>
```
**Intent:** Retrieves the incoming neighbor nodes for a given node from the adjacency graph.

**Algorithm:**
- 1. RETRIEVE the incoming neighbor set for nodeId from graph.in map.
- 2. RETURN the neighbor set if found, or an empty set fallback.

### `buildGraph` (function)
```ts
buildGraph(nodeIds: Iterable<string>, edges: readonly CodeEdge[], allowedTypes?: ReadonlySet<EdgeType>): AdjacencyGraph
```
**Intent:** Builds an adjacency graph from node IDs and edges with optional type filtering.

**Algorithm:**
- 1. INITIALIZE nodes set, out map, and incoming map.
- 2. LOOP through each edge and check if it matches allowedTypes if provided.
- 3. ENSURE source and target nodes exist in the nodes set.
- 4. ADD target to out neighbors of source and source to in neighbors of target.
- 5. RETURN AdjacencyGraph containing nodes, out, and in maps.

## `src/domain/analysis/reachability.ts`
### `ReachabilityInput` (interface)
```ts
interface ReachabilityInput { readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[]; readonly includeExportedInEntryFiles?: boolean }
```

### `ReachabilityResult` (interface)
```ts
interface ReachabilityResult { readonly symbols: readonly CodeSymbol[]; readonly findings: readonly Finding[] }
```

### `runBfs` (function)
```ts
runBfs(roots: readonly string[], graph: ReturnType<typeof buildGraph>): ReadonlySet<string>
```
**Intent:** Performs a breadth-first search traversal starting from root nodes through an adjacency graph.

**Algorithm:**
- 1. INITIALIZE visited set and queue with unique root nodes.
- 2. LOOP through the queue while head is less than queue length.
- 3. FETCH out-neighbors for current node.
- 4. ADD unvisited neighbors to visited set and queue.
- 5. RETURN the set of visited nodes.

### `analyzeReachability` (function)
```ts
analyzeReachability(input: ReachabilityInput): ReachabilityResult
```
**Intent:** Analyzes symbol and file reachability to identify dead code or test-only code using a two-pass BFS graph traversal.

**Algorithm:**
- MUTATE: map files by path and collect all node IDs.
- LOOP: collect production roots from entry files, exported symbols, and route handler edges.
- LOOP: collect test roots from test files and associated symbols.
- CALL: build production and test graphs, then run BFS on both sets of roots.
- LOOP: inspect runtime symbol reachability to generate dead code or test-only findings and update symbol states.
- RETURN: updated symbols and generated findings.

## `src/domain/config.ts`
### `CodemapConfig` (interface)
```ts
interface CodemapConfig { readonly repoRoot: string; readonly outDir: string; readonly tsConfigPath?: string | undefined; readonly entryGlobs: readonly string[]; readonly ignoreGlobs: readonly string[]; readonly abandonmentThreshold: number }
```

### `defaultConfig` (function)
```ts
defaultConfig(repoRoot: string): CodemapConfig
```
**Intent:** Generates and returns a default CodemapConfig object using the provided repository root path.

**Algorithm:**
- 1. RETURN an object containing the repoRoot, default outDir, empty entry and ignore globs, and abandonmentThreshold.

## `src/domain/distill/prompt.ts`
### `SemanticOutputSchema` (variable)
```ts
const SemanticOutputSchema: z.ZodObject<{ intent: z.ZodString; pseudocode: z.ZodArray<z.ZodString>; side_effects: z.ZodDefault<z.ZodArray<z.ZodString>>; throws: z.Zo...
```

### `RawSemanticOutput` (type)
```ts
type RawSemanticOutput = z.infer<typeof SemanticOutputSchema>
```

### `DISTILL_JSON_SCHEMA` (variable)
```ts
const DISTILL_JSON_SCHEMA: { readonly type: "object"; readonly additionalProperties: false; readonly required: readonly ["intent", "pseudocode", "side_effects", "th...
```

### `DISTILL_SYSTEM_PROMPT` (variable)
```ts
const DISTILL_SYSTEM_PROMPT: "You are a TypeScript static-to-pseudocode compiler.\nRespond ONLY with valid JSON matching the required schema.\n\nRules:\n1. \"intent\"...
```

### `buildDistillUserPrompt` (function)
```ts
buildDistillUserPrompt(input: DistillSymbolInput): string
```
**Intent:** Constructs and returns a formatted user prompt string for symbol distillation containing symbol details, JSDoc, callees, and source code.

**Algorithm:**
- 1. MUTATE callees list into a formatted string block or 'None'.
- 2. MUTATE sourceCode by truncating it if its length exceeds 6000 characters.
- 3. RETURN joined sections containing symbol metadata, JSDoc, callees, and source code.

### `parseDistillResponse` (function)
```ts
parseDistillResponse(rawText: string): SemanticSummary
```
**Intent:** Cleans a raw LLM response by removing thinking blocks and markdown fences, then parses and validates it against the semantic output schema.

**Algorithm:**
- 1. MUTATE rawText by removing think tags and trimming whitespace.
- 2. MUTATE text further by removing markdown code fences.
- 3. EXTRACT JSON substring using first and last curly braces.
- 4. PARSE JSON candidate and validate against SemanticOutputSchema.
- 5. RETURN formatted SemanticSummary object containing intent, pseudocode, side effects, throws, and optional anomalies.

## `src/domain/distill/spec-audit.ts`
### `SpecAuditOutputSchema` (variable)
```ts
const SpecAuditOutputSchema: z.ZodObject<{ misalignments: z.ZodArray<z.ZodObject<{ kind: z.ZodEnum<{ DOC_DRIFT: "DOC_DRIFT"; MISSING_IMPLEMENTATION: "MISSING_IMPLEMEN...
```

### `SPEC_AUDIT_JSON_SCHEMA` (variable)
```ts
const SPEC_AUDIT_JSON_SCHEMA: { readonly type: "object"; readonly additionalProperties: false; readonly required: readonly ["misalignments"]; readonly properties: { re...
```

### `SPEC_AUDIT_SYSTEM_PROMPT` (variable)
```ts
const SPEC_AUDIT_SYSTEM_PROMPT: "You are a Principal Software Architect auditing alignment between a specification/README and an implemented codebase map.\nRespond ONLY ...
```

### `buildSpecAuditUserPrompt` (function)
```ts
buildSpecAuditUserPrompt(input: SpecAuditInput): string
```
**Intent:** Constructs a user prompt containing the specification document and a truncated codemap for auditing.

**Algorithm:**
- 1. DEFINE maxCodemap limit to 120000 characters.
- 2. CONDITIONAL truncate codemapMarkdown if it exceeds maxCodemap.
- 3. RETURN formatted string combining the specification document and the compressed codebase map.

### `parseSpecAuditResponse` (function)
```ts
parseSpecAuditResponse(rawText: string): readonly SpecMisalignment[]
```
**Intent:** Cleans raw LLM response text, extracts JSON content, and parses it into a list of specification misalignments.

**Algorithm:**
- 1. MUTATE rawText by stripping out think tags and markdown code blocks.
- 2. EXTRACT substring between the first opening brace and last closing brace.
- 3. PARSE the extracted JSON using SpecAuditOutputSchema.
- 4. MAP parsed misalignments to return an array of simplified misalignment objects.

## `src/domain/ir.ts`
### `SymbolKind` (type)
```ts
type SymbolKind = | 'function' | 'method' | 'class' | 'interface' | 'type' | 'enum' | 'variable' | 'route'
```

### `EdgeType` (type)
```ts
type EdgeType = | 'IMPORTS_RUNTIME' | 'IMPORTS_TYPE' | 'CALLS' | 'REFERENCES' | 'EXTENDS' | 'IMPLEMENTS' | 'TESTS' | 'HANDLES_ROUTE'
```

### `FindingCategory` (type)
```ts
type FindingCategory = | 'DEAD_CODE' | 'TEST_ONLY_CODE' | 'ABANDONED' | 'CIRCULAR_DEP' | 'ARCH_VIOLATION' | 'ISSUE' | 'MISALIGNMENT' | 'SEMANTIC_CLONE'
```

### `SemanticAnomaly` (interface)
```ts
interface SemanticAnomaly { readonly kind: 'ISSUE' | 'MISALIGNMENT'; readonly type: string; readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'; readonly detail: string }
```

### `SemanticSummary` (interface)
```ts
interface SemanticSummary { readonly intent: string; readonly pseudocode: readonly string[]; readonly sideEffects: readonly string[]; readonly throws: readonly string[]; readonly anomalies?: readonly SemanticAnomaly[] | undefined }
```

### `CodeFile` (interface)
```ts
interface CodeFile { readonly path: string; readonly hash: string; readonly isEntryPoint: boolean; readonly isTestFile: boolean; readonly todoCount: number; readonly lastCommitAt: number | null; readonly commitCount90d: number; readonly abandonmentScore: number }
```

### `CodeSymbol` (interface)
```ts
interface CodeSymbol { readonly id: string; readonly filePath: string; readonly kind: SymbolKind; readonly name: string; readonly qualifiedName: string; readonly signature: string; readonly astHash: string; readonly isExported: boolean; ... }
```

### `CodeEdge` (interface)
```ts
interface CodeEdge { readonly sourceId: string; readonly targetId: string; readonly edgeType: EdgeType; readonly line?: number | undefined; readonly metadata?: Readonly<Record<string, string>> | undefined }
```

### `Finding` (interface)
```ts
interface Finding { readonly id: string; readonly targetId: string; readonly category: FindingCategory; readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'; readonly title: string; readonly detail: string; readonly source: 'STATIC' | 'GIT' | 'LLM' }
```

### `makeFileNodeId` (function)
```ts
makeFileNodeId(relPath: string): string
```
**Intent:** Constructs and returns a unique file node identifier prefixed with 'file:'.

**Algorithm:**
- 1. RETURN string formed by prepending 'file:' to relPath.

### `makeSymbolId` (function)
```ts
makeSymbolId(relPath: string, qualifiedName: string): string
```
**Intent:** Constructs and returns a unique symbol identifier by combining the relative path and qualified name with a hash sign.

**Algorithm:**
- 1. RETURN string formed by combining relPath, '#', and qualifiedName.

### `makeRouteNodeId` (function)
```ts
makeRouteNodeId(routeKey: string): string
```
**Intent:** Constructs and returns a unique route node identifier prefixed with 'route:'.

**Algorithm:**
- 1. RETURN string formed by prepending 'route:' to routeKey.

## `src/domain/renderers/audit-report.ts`
### `AuditSummary` (interface)
```ts
interface AuditSummary { readonly totals: { readonly files: number; readonly symbols: number; readonly edges: number; readonly findings: number; }; readonly byCategory: Readonly<Record<string, number>>; readonly findings: CodebaseSnapshot['findings'] }
```

### `buildAuditSummary` (function)
```ts
buildAuditSummary(snapshot: CodebaseSnapshot): AuditSummary
```
**Intent:** Builds and returns an audit summary containing entity totals, findings grouped by category, and the list of findings from a codebase snapshot.

**Algorithm:**
- 1. MUTATE byCategory map to accumulate finding counts per category.
- 2. LOOP through snapshot.findings and increment category counts.
- 3. RETURN an AuditSummary object containing entity totals, byCategory map, and findings list.

### `formatAuditText` (function)
```ts
formatAuditText(summary: AuditSummary): string
```
**Intent:** Formats an audit summary report into a structured text string.

**Algorithm:**
- 1. INITIALIZE lines array with header and total counts summary.
- 2. DEFINE categories array of finding types.
- 3. LOOP through each category, appending count and up to 20 findings to lines.
- 4. APPEND truncation notice if findings exceed 20.
- 5. RETURN joined lines as a single string.

## `src/domain/renderers/codemap-md.ts`
### `formatAge` (function)
```ts
formatAge(lastCommitAt: number | null, nowSec: number): string
```
**Intent:** Formats the age of a commit in days relative to the current timestamp.

**Algorithm:**
- 1. IF lastCommitAt is null RETURN 'unknown'.
- 2. MUTATE days by calculating the difference between nowSec and lastCommitAt converted to days.
- 3. RETURN formatted age string.

### `groupBy` (function)
```ts
groupBy<T, K>(items: readonly T[], keyFn: (item: T) => K): Map<K, T[]>
```
**Intent:** Groups items of an array into a Map using a key generation function.

**Algorithm:**
- 1. Initialize an empty Map.
- 2. LOOP through each item in items.
- 3. CALL keyFn to get the key for the current item.
- 4. IF key does not exist in Map, initialize an empty array for it.
- 5. MUTATE the list by pushing the current item and RETURN the Map.

### `renderCodemapMarkdown` (function)
```ts
renderCodemapMarkdown(snapshot: CodebaseSnapshot, nowEpochSec: number = Math.floor(Date.now() / 1000)): string
```
**Intent:** Generates a structured Markdown codemap representation from a codebase snapshot.

**Algorithm:**
- MUTATE: group symbols, findings, and edges by their respective file or target identifiers into maps.
- MUTATE: initialize markdown header lines with codebase statistics.
- LOOP: sort files alphabetically by path and append rendered module blocks.
- RETURN: joined markdown string.

### `renderModuleBlock` (function)
```ts
renderModuleBlock(file: CodeFile, symbolsByFile: Map<string, CodeSymbol[]>, findingsByTarget: Map<string, Finding[]>, outEdges: Map<string, CodeEdge[]>, inEdges: Map<string, CodeEdge[]>, nowEpochSec: number): string
```
**Intent:** Renders a Markdown block containing module metadata, imports, symbols, and semantic documentation for a code file.

**Algorithm:**
- 1. MUTATE fileNodeId by calling makeFileNodeId with file path.
- 2. MUTATE role and status based on file properties.
- 3. MUTATE out array with the main module header string.
- 4. LOOP through outEdges to extract runtime and type imports.
- 5. LOOP through findingsByTarget for the file and append formatted flags.
- 6. LOOP through sorted symbols by location, appending symbol details, edges, callers, and semantic metadata.
- 7. LOOP through findingsByTarget for each symbol and append symbol-level flags.
- 8. RETURN joined string of the out array.

## `src/domain/renderers/mermaid.ts`
### `toMermaidId` (function)
```ts
toMermaidId(raw: string): string
```
**Intent:** Sanitizes a raw string to make it a valid Mermaid identifier.

**Algorithm:**
- 1. Replace all non-alphanumeric characters in raw string with underscores.
- 2. Prepend 'n_' to the sanitized string and RETURN.

### `folderOf` (function)
```ts
folderOf(relPath: string): string
```
**Intent:** Extracts the top-level folder path up to two levels from a relative file path.

**Algorithm:**
- 1. Split relPath by '/' into parts array.
- 2. IF parts length is 1 or less RETURN '.'.
- 3. RETURN joined path slice of up to 2 parts.

### `renderArchitectureMermaid` (function)
```ts
renderArchitectureMermaid(snapshot: CodebaseSnapshot): string
```
**Intent:** Generates a Mermaid architecture flowchart representing folder-level runtime dependencies from a codebase snapshot.

**Algorithm:**
- 1. LOOP through snapshot files, adding non-test file folder paths to the folders set.
- 2. LOOP through snapshot edges, filtering for runtime imports, and add cross-folder relationships to folderEdges.
- 3. LOOP through sorted folders to add node declarations to the mermaid lines array.
- 4. LOOP through sorted folderEdges to add directed edge declarations to the lines array.
- 5. RETURN the joined mermaid diagram string.

## `src/pipeline/distill-semantics.ts`
### `DistillStepDeps` (interface)
```ts
interface DistillStepDeps { readonly distill?: DistillSymbol | undefined; readonly distillBatch?: DistillSymbolBatch | undefined; readonly batchSize?: number | undefined; readonly maxBatchTokens?: number | undefined; readonly readSlice: (symbol: CodeSymbol) => SourceSlice; readonly loadCachedSemantics: ( astHashes: readonly string[] ) => ReadonlyMap<string, SemanticSummary>; readonly forceRefresh?: boolean | undefined; readonly includeTestFiles?: boolean | undefined; ... }
```

### `extractFindingsFromSemantic` (function)
```ts
extractFindingsFromSemantic(symbolId: string, semantic: SemanticSummary): Finding[]
```
**Intent:** Extracts and formats finding objects from semantic anomalies.

**Algorithm:**
- 1. Map over semantic anomalies or empty array if undefined.
- 2. Construct and return finding objects with unique identifiers and metadata.

### `chunkInputsBySizeAndTokens` (function)
```ts
chunkInputsBySizeAndTokens(inputs: readonly DistillSymbolInput[], maxItems: number, maxTokens: number): DistillSymbolInput[][]
```
**Intent:** Splits an array of distillation inputs into token and size-limited batches.

**Algorithm:**
- 1. MUTATE batches array, current batch array, and currentTokens initialization.
- 2. LOOP through each input in the inputs collection.
- 3. CALL estimateInputTokens to calculate token estimation for the current input.
- 4. IF current batch exceeds maxItems or currentTokens plus estimated tokens exceeds maxTokens, push current batch to batches and reset current state.
- 5. MUTATE current batch by pushing the current input and updating currentTokens.
- 6. IF current batch is not empty, push it to batches.
- 7. RETURN batches.

### `createDistillSemanticsStep` (function)
```ts
createDistillSemanticsStep(deps: DistillStepDeps): PipelineStep
```
**Intent:** Creates a pipeline step that distills semantics for applicable symbols using topological waves and batch or individual LLM processing.
**Side Effects:** `IO:FS, IO:Network`

**Algorithm:**
- 1. IF distill and distillBatch are both disabled, RETURN state.
- 2. FILTER symbols to get distillation targets based on kind and test file inclusion rules.
- 3. COMPUTE topological waves for target symbols based on dependency edges.
- 4. LOAD cached semantics if not forcing refresh.
- 5. LOOP through each topological wave and process each symbol using cache or pending distillation inputs.
- 6. IF batch distillation is enabled, chunk pending inputs and execute distillBatch.
- 7. ELSE IF single distillation is enabled, execute distill for each pending input individually.
- 8. UPDATE symbols with distilled semantics and append generated findings to state, then RETURN updated state.

## `src/pipeline/index-codebase.ts`
### `IndexDeps` (interface)
```ts
interface IndexDeps { readonly extractor: ExtractCodebase; readonly collectGit: CollectGitMetrics; readonly createStore: (dbPath: string) => GraphStore; readonly distiller?: DistillSymbol | undefined; readonly distillBatch?: DistillSymbolBatch | undefined; readonly batchSize?: number | undefined; readonly maxBatchTokens?: number | undefined; readonly forceRefreshLlm?: boolean | undefined; ... }
```

### `createIndexPipeline` (function)
```ts
createIndexPipeline(deps: IndexDeps): (config: CodemapConfig) => Promise<PipelineState>
```
**Intent:** Creates a codebase indexing pipeline composed of multiple modular analysis and processing steps.
**Side Effects:** `IO:FS, IO:Network`

**Algorithm:**
- 1. DEFINE extractStep to read files, symbols, and edges via extractor dependency.
- 2. DEFINE gitStep to collect git metadata and update files.
- 3. DEFINE reachabilityStep, cyclesStep, and abandonmentStep to analyze reachability, circular dependencies, and file abandonment.
- 4. DEFINE distillStep to perform semantic distillation if distillers are configured.
- 5. DEFINE boundariesStep to evaluate architectural boundaries.
- 6. DEFINE clonesStep to generate embeddings and detect semantic clones.
- 7. DEFINE specAuditStep to audit specification alignment against rendered codemap.

## `src/pipeline/runner.ts`
### `PipelineState` (interface)
```ts
interface PipelineState { readonly config: CodemapConfig; readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[]; readonly findings: readonly Finding[] }
```

### `PipelineStep` (type)
```ts
type PipelineStep = ( state: PipelineState ) => Promise<PipelineState> | PipelineState
```

### `composePipeline` (function)
```ts
composePipeline(steps: readonly PipelineStep[]): (initial: PipelineState) => Promise<PipelineState>
```
**Intent:** Composes an array of asynchronous pipeline steps into a single executable pipeline function.

**Algorithm:**
- 1. Initialize current state with initial argument.
- 2. LOOP through each step in steps.
- 3. AWAIT and execute step with current state, updating current.
- 4. RETURN final current state.

## `src/ports/distiller.port.ts`
### `CalleeContext` (interface)
```ts
interface CalleeContext { readonly id: string; readonly qualifiedName: string; readonly intent: string; readonly sideEffects: readonly string[] }
```

### `DistillSymbolInput` (interface)
```ts
interface DistillSymbolInput { readonly symbol: CodeSymbol; readonly sourceCode: string; readonly jsDoc: string; readonly callees: readonly CalleeContext[] }
```

### `DistillSymbolOutput` (interface)
```ts
interface DistillSymbolOutput { readonly semantic: SemanticSummary }
```

### `DistillSymbol` (type)
```ts
type DistillSymbol = ( input: DistillSymbolInput ) => Promise<DistillSymbolOutput>
```

### `DistillSymbolBatch` (type)
```ts
type DistillSymbolBatch = ( inputs: readonly DistillSymbolInput[] ) => Promise<ReadonlyMap<string, SemanticSummary>>
```

## `src/ports/embedder.port.ts`
### `EmbedInput` (interface)
```ts
interface EmbedInput { readonly key: string; readonly text: string }
```

### `EmbedBatch` (type)
```ts
type EmbedBatch = ( items: readonly EmbedInput[] ) => Promise<ReadonlyMap<string, readonly number[]>>
```

## `src/ports/extractor.port.ts`
### `ExtractedFile` (type)
```ts
type ExtractedFile = Omit< CodeFile, 'lastCommitAt' | 'commitCount90d' | 'abandonmentScore' >
```

### `ExtractionOptions` (interface)
```ts
interface ExtractionOptions { readonly tsConfigPath?: string | undefined; readonly entryGlobs?: readonly string[] | undefined; readonly ignoreGlobs?: readonly string[] | undefined }
```

### `ExtractionResult` (interface)
```ts
interface ExtractionResult { readonly files: readonly ExtractedFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[] }
```

### `ExtractCodebase` (type)
```ts
type ExtractCodebase = ( repoRoot: string, options?: ExtractionOptions ) => ExtractionResult
```

## `src/ports/git.port.ts`
### `GitFileMetrics` (interface)
```ts
interface GitFileMetrics { readonly lastCommitAt: number | null; readonly commitCount90d: number }
```

### `CollectGitMetrics` (type)
```ts
type CollectGitMetrics = ( repoRoot: string, filePaths: readonly string[] ) => Promise<ReadonlyMap<string, GitFileMetrics>>
```

## `src/ports/spec-auditor.port.ts`
### `SpecMisalignment` (interface)
```ts
interface SpecMisalignment { readonly kind: 'DOC_DRIFT' | 'MISSING_IMPLEMENTATION' | 'UNDOCUMENTED_FEATURE' | 'ARCH_MISMATCH'; readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'; readonly targetId: string; readonly title: string; readonly detail: string }
```

### `SpecAuditInput` (interface)
```ts
interface SpecAuditInput { readonly specName: string; readonly specContent: string; readonly codemapMarkdown: string }
```

### `AuditSpecAlignment` (type)
```ts
type AuditSpecAlignment = ( input: SpecAuditInput ) => Promise<readonly SpecMisalignment[]>
```

## `src/ports/store.port.ts`
### `CodebaseSnapshot` (interface)
```ts
interface CodebaseSnapshot { readonly files: readonly CodeFile[]; readonly symbols: readonly CodeSymbol[]; readonly edges: readonly CodeEdge[]; readonly findings: readonly Finding[] }
```

### `GraphStore` (interface)
```ts
interface GraphStore { readonly saveSnapshot: (snapshot: CodebaseSnapshot) => void; readonly loadSnapshot: () => CodebaseSnapshot; readonly getCachedSemantics: ( astHashes: readonly string[] ) => ReadonlyMap<string, SemanticSummary>; readonly getCachedEmbeddings: ( model: string, astHashes: readonly string[] ) => ReadonlyMap<string, readonly number[]>; readonly saveEmbeddings: ( model: string, vectors: ReadonlyMap<string, readonly number[]> ) => void; readonly close: () => void }
```

