# CodeMind — AI Codebase Intelligence Platform

CodeMind is a desktop-first developer workspace for inspecting software repositories, navigating symbols and file trees, reviewing static analysis reports, and running citation-grounded codebase Q&A.

## Current Phase: Frontend Interface & FastAPI Integration Contract

This build implements the complete React + TypeScript + Tailwind CSS frontend interface using realistic, explicitly labeled **sample repository datasets** (`acme/edge-route-engine`, `acme/async-task-mesh`, and `acme/ledger-settlement-core`).

To avoid misleading results, live GitHub repository cloning, AST indexing, static analysis, and LLM synthesis are **clearly separated** from sample data:

- **Sample Dataset Mode (Default)**: Lets you explore all six views, switch between three realistic sample repositories, jump from citations and issue reports directly to highlighted lines in Code Explorer, and persist editor/API preferences locally. Attempting a live GitHub analysis or custom assistant query explicitly indicates that the Python FastAPI backend is not yet connected.
- **Live FastAPI Backend Mode**: Configurable in **Settings → API configuration** with a real `GET /health` connection tester.

## Project Structure

```text
src/
├── components/
│   ├── layout/
│   │   └── AppShell.tsx              # Sidebar navigation, repo switcher, top breadcrumb bar
│   ├── ui/
│   │   ├── CodeBlock.tsx             # Syntax-highlighted viewer with line range highlights & copy
│   │   └── StateViews.tsx            # SampleDataNotice, ErrorNotice, EmptyState, LoadingSkeleton
│   └── views/
│       ├── DashboardView.tsx         # Welcome overview, quick GitHub URL input, sample repo table
│       ├── RepositoryAnalysisView.tsx# GitHub analyzer form, language bar, file/dir stats, tree
│       ├── AssistantView.tsx         # Conversational Q&A, clickable citations, code snippets
│       ├── CodeExplorerView.tsx      # 3-pane tree, syntax viewer, function/class outline
│       ├── AnalysisReportsView.tsx   # Quality metrics, filterable issues, dependencies, layers
│       └── SettingsView.tsx          # Local preferences, model config, FastAPI endpoint & health check
├── data/
│   └── sampleRepositories.ts         # Realistic TypeScript, Python, and Go sample fixtures
├── services/
│   ├── apiClient.ts                  # Typed FastAPI HTTP client & structured error handling
│   └── settingsStorage.ts            # localStorage persistence for non-secret settings
├── types/
│   └── codemind.ts                   # Shared TypeScript interfaces for frontend & API payloads
└── utils/
    ├── repository.ts                 # GitHub URL validation, tree & issue filtering, normalization
    ├── repository.test.ts            # Unit tests (node:test via tsx)
    ├── syntaxHighlight.ts            # Multi-language syntax tokenizer & range helpers
    └── syntaxHighlight.test.ts       # Tokenizer unit tests
```

## FastAPI Backend Contract

The frontend service layer (`src/services/apiClient.ts`) is structured to connect directly to a separate Python FastAPI service (default `http://localhost:8000`, prefix `/api/v1`):

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Verifies FastAPI reachability and optional service version. |
| `POST` | `/api/v1/repositories/analyze` | Accepts `{ repository_url, branch? }`, clones/indexes repository, returns `RepositoryRecord`. |
| `POST` | `/api/v1/assistant/query` | Accepts `{ repository_id, question, active_file_path?, model_config }`, returns `AssistantMessage` with line citations. |

## Security Model

- **Zero client-side secrets**: LLM provider API keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) and `GITHUB_TOKEN` are never stored in `localStorage`, collected in browser forms, or sent from the client.
- All external model and GitHub API calls are designed to execute strictly inside the Python FastAPI backend using server-side environment variables.

## Development & Verification

```bash
npm install
npm run dev       # Starts Vite development server on port 3000
npm run lint      # Runs TypeScript type-checking (tsc --noEmit)
npm run build     # Produces production bundle in dist/
npx tsx --test src/utils/repository.test.ts src/utils/syntaxHighlight.test.ts
```
