# System Architecture

Generated from CodeMap IR — **41 files**, **179 symbols**, **393 edges**, **51 findings**.

## Module Dependency Graph
```mermaid
flowchart TD
  n_src_adapters["src/adapters"]
  n_src_cli["src/cli"]
  n_src_domain["src/domain"]
  n_src_pipeline["src/pipeline"]
  n_src_ports["src/ports"]
  n_src_adapters --> n_src_domain
  n_src_cli --> n_src_adapters
  n_src_cli --> n_src_domain
  n_src_cli --> n_src_pipeline
  n_src_domain --> n_src_adapters
  n_src_pipeline --> n_src_adapters
  n_src_pipeline --> n_src_domain
```

## Entry Points & Routes
- Entry file: `src/cli/main.ts`

## Health & Findings Overview

- **DEAD_CODE**: 2
- **ISSUE**: 1
- **SEMANTIC_CLONE**: 48

- **[DEAD_CODE:MEDIUM]** Unreachable function: topologicalOrderLeavesFirst — src/domain/analysis/cycles.ts#topologicalOrderLeavesFirst is not reachable from any production entry point, route handler, or test.
- **[DEAD_CODE:MEDIUM]** Unreachable function: getInNeighbors — src/domain/analysis/graph-builder.ts#getInNeighbors is not reachable from any production entry point, route handler, or test.
- **[ISSUE:LOW]** SilentCatch: src/adapters/git/git-cli.adapter.ts#collectGitCli — Catch block swallows all errors silently and returns an empty map, hiding potential git execution failures.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (91.1%): createGeminiLimiterFromFlags <-> createAiAdaptersFromFlags — src/cli/main.ts#createGeminiLimiterFromFlags and src/cli/main.ts#createAiAdaptersFromFlags share 91.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (92.3%): findEnclosingSymbolId <-> resolveDeclarationSymbolId — src/adapters/extractor/edge-extractor.ts#findEnclosingSymbolId and src/adapters/extractor/edge-extractor.ts#resolveDeclarationSymbolId share 92.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.7%): extractEdgesFromFile <-> nextJsRouterRule — src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile and src/adapters/extractor/framework-rules.ts#nextJsRouterRule share 90.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (91.1%): extractEdgesFromFile <-> decoratorControllerRule — src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile and src/adapters/extractor/framework-rules.ts#decoratorControllerRule share 91.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.8%): extractEdgesFromFile <-> extractSymbolsFromFile — src/adapters/extractor/edge-extractor.ts#extractEdgesFromFile and src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile share 90.8% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.4%): isTestFilePathFromId <-> isTestFilePath — src/adapters/extractor/edge-extractor.ts#isTestFilePathFromId and src/adapters/extractor/path-utils.ts#isTestFilePath share 90.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (94.1%): nextJsRouterRule <-> decoratorControllerRule — src/adapters/extractor/framework-rules.ts#nextJsRouterRule and src/adapters/extractor/framework-rules.ts#decoratorControllerRule share 94.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.7%): isIgnoredFile <-> isTestFilePath — src/adapters/extractor/path-utils.ts#isIgnoredFile and src/adapters/extractor/path-utils.ts#isTestFilePath share 90.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (91.5%): isIgnoredFile <-> isEntryPointPath — src/adapters/extractor/path-utils.ts#isIgnoredFile and src/adapters/extractor/path-utils.ts#isEntryPointPath share 91.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (92.6%): isTestFilePath <-> isEntryPointPath — src/adapters/extractor/path-utils.ts#isTestFilePath and src/adapters/extractor/path-utils.ts#isEntryPointPath share 92.6% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:HIGH]** Semantic clone (96.3%): printFunctionSignature <-> printVariableFunctionSignature — src/adapters/extractor/signature-printer.ts#printFunctionSignature and src/adapters/extractor/signature-printer.ts#printVariableFunctionSignature share 96.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.1%): printFunctionSignature <-> printClassSignature — src/adapters/extractor/signature-printer.ts#printFunctionSignature and src/adapters/extractor/signature-printer.ts#printClassSignature share 90.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (91.4%): printInterfaceSignature <-> printTypeAliasSignature — src/adapters/extractor/signature-printer.ts#printInterfaceSignature and src/adapters/extractor/signature-printer.ts#printTypeAliasSignature share 91.4% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.5%): printInterfaceSignature <-> printVariableValueSignature — src/adapters/extractor/signature-printer.ts#printInterfaceSignature and src/adapters/extractor/signature-printer.ts#printVariableValueSignature share 90.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (93.7%): printTypeAliasSignature <-> printVariableValueSignature — src/adapters/extractor/signature-printer.ts#printTypeAliasSignature and src/adapters/extractor/signature-printer.ts#printVariableValueSignature share 93.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (92.1%): extractSymbolsFromFile <-> extractFromProject — src/adapters/extractor/symbol-walker.ts#extractSymbolsFromFile and src/adapters/extractor/ts-morph.adapter.ts#extractFromProject share 92.1% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (92.7%): extractFromProject <-> extractTsMorph — src/adapters/extractor/ts-morph.adapter.ts#extractFromProject and src/adapters/extractor/ts-morph.adapter.ts#extractTsMorph share 92.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.5%): createGeminiEmbedder <-> createGeminiDistiller — src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/gemini.adapter.ts#createGeminiDistiller share 90.5% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (92.7%): createGeminiEmbedder <-> createGeminiBatchDistiller — src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/gemini.adapter.ts#createGeminiBatchDistiller share 92.7% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (94.8%): createGeminiEmbedder <-> createOllamaEmbedder — src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/ollama-embedder.adapter.ts#createOllamaEmbedder share 94.8% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (91.3%): createGeminiEmbedder <-> createGeminiSpecAuditor — src/adapters/llm/gemini-embedder.adapter.ts#createGeminiEmbedder and src/adapters/llm/spec-auditor.adapter.ts#createGeminiSpecAuditor share 91.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
- **[SEMANTIC_CLONE:MEDIUM]** Semantic clone (90.3%): callGeminiGenerate <-> createGeminiDistiller — src/adapters/llm/gemini.adapter.ts#callGeminiGenerate and src/adapters/llm/gemini.adapter.ts#createGeminiDistiller share 90.3% semantic similarity in intent/pseudocode. Candidate for consolidation.
