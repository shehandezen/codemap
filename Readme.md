# CodeMap

**Compress any TypeScript codebase 5x–15x into exact signatures, relationship maps, and normalized pseudocode.**

CodeMap combines the **TypeScript Compiler API** (`ts-morph`) with **bottom-up topological small-LLM distillation** to understand every corner of a codebase, catch bugs and misalignments, detect dead/abandoned code, and expose an **MCP server** so AI coding agents navigate repositories with ~90% fewer tokens.

## Why CodeMap?
- **Deterministic First, LLM Second**: Signatures, barrel-unwrapped imports (`index.ts`), runtime-vs-type cycles, and entry-point reachability come 100% from the TypeScript `TypeChecker`—zero LLM hallucinations.
- **Small-LLM Friendly**: Distills leaf functions first and injects 1-line callee summaries upward, so 4B–9B local models (Ollama / `llama.cpp`) or **Gemini Flash-Lite** understand deep call chains cleanly.
- **Incremental `astHash` Caching**: Unchanged functions are skipped via SQLite AST-hash caching.
- **Built-in Rate, Token & Spend Limiter**: Respects Gemini RPM, TPM (with `usageMetadata` reconciliation), Pacific-midnight RPD, and 10-minute spend caps automatically.

## Quickstart

### 1. Static Analysis Only (Zero LLM, <2s)
Detects dead code, test-only orphans, runtime circular imports, abandoned modules, and architectural boundary violations:
```bash
npx ts-codemap index /path/to/repo
```

### 2. Local Small LLM via Ollama (100% Private)
```bash
npx ts-codemap index . --llm --provider ollama --model qwen2.5-coder:7b
```

### 3. Gemini Flash-Lite (Wave-Batched + Rate/Token Limited)
```bash
export GEMINI_API_KEY="your-key"
npx ts-codemap index . --llm --provider gemini --model gemini-3.5-flash-lite --tier free --batch-size 8 --clones --spec README.md
```

### 4. Generate Living Documentation
```bash
npx ts-codemap docs .
# Writes .codemap/docs/ARCHITECTURE.md (Mermaid flowcharts + sequence diagrams) and MODULES.md
```

### 5. Harness with Coding Agents (MCP Server)
Add to your **Claude Code / Cursor / Gemini CLI** MCP config:
```json
{
  "mcpServers": {
    "codemap": {
      "command": "npx",
      "args": ["ts-codemap", "serve", "/absolute/path/to/your-repo"]
    }
  }
}
```
Exposed MCP tools:
- `get_module_codemap` — compressed signatures, pseudocode, callers/callees, and flags for any file
- `trace_flow` — downstream execution narrative + Mermaid `sequenceDiagram`
- `impact_radius` — upstream callers, tests, and HTTP routes affected before a refactor
- `list_findings` — filter `DEAD_CODE`, `ABANDONED`, `CIRCULAR_DEP`, `ARCH_VIOLATION`, `ISSUE`, `MISALIGNMENT`, `SEMANTIC_CLONE`
- `search_codemap` — keyword search across symbols, signatures, intents, and pseudocode

## Architecture Rules (`codemap.rules.json`)
```json
{
  "rules": [
    {
      "name": "Hexagonal Domain Purity",
      "from": "src/domain/**",
      "disallow": ["src/adapters/**", "src/pipeline/**", "src/cli/**"],
      "edgeTypes": ["IMPORTS_RUNTIME", "CALLS", "REFERENCES"],
      "severity": "HIGH"
    }
  ]
}
```

## License
MIT
