# Dashboard Web Application (`dashboard/`)

## 1. Overview & Architecture
The dashboard is a full-stack React + Vite + Express web application providing real-time BOQ evaluation, live scraper progress visualization, 5-tier strategy comparison matrices, and telemetry ledgers.

```
dashboard/
├── server.cjs                 ← Express + Vite middleware server (port 3000)
├── routes/                    ← Modular Express route handlers (7 modules)
│   ├── agent.cjs              ← 3-tier presales copilot & feedback quarantine analysis
│   ├── catalogs.cjs           ← Portfolio catalog discovery, pricing/lifecycle & QuickSpecs diff
│   ├── evaluation.cjs         ← BOQ evaluation, matrix recompute, query routing & BOM verification
│   ├── intelligence.cjs       ← Multi-notebook fanout & reasoning analytics APIs
│   ├── notebook.cjs           ← NotebookLM health, sync telemetry & quarantined delta promotion
│   ├── sse.cjs                ← Server-Sent Events live task & progress streams
│   └── tasks.cjs              ← Background scraper, onboarding & task cancellation APIs
├── services/                  ← Core backend services (7 modules)
│   ├── catalogCounts.cjs      ← Active portfolio catalog counting utilities
│   ├── errorHandler.cjs       ← Centralized error handler with standard envelopes
│   ├── notebookConfig.cjs     ← Notebook configuration & mapping helpers
│   ├── pathGuard.cjs          ← Path traversal and input sanitization guards
│   ├── policyResolver.cjs     ← Server offline/local-only policy enforcement
│   ├── runState.cjs           ← Saved run persistence and inspection
│   └── taskManager.cjs        ← Mutex-safe background child process execution
├── src/                       ← React frontend
│   ├── components/            ← Modular UI components
│   │   ├── header/            ← Chassis selector, search, nav tabs
│   │   ├── matrix/            ← 5-tier strategy comparison, rank cards, rejection modal
│   │   ├── uploader/          ← Drag-and-drop BOQ zone, pre-flight audit steps
│   │   ├── stepper/           ← Real-time SSE 10-stage scraper progress viewer
│   │   ├── summary/           ← Active model card, portfolio overview
│   │   ├── history/           ← Run history table & detail modal
│   │   ├── reconciliation/    ← Vendor BOM match table & action panel
│   │   └── telemetry/         ← Telemetry graphs, ledgers, and token meters
│   ├── services/              ← Evaluation normalizer & API client
│   └── utils/                 ← Style tokens, log parsers
└── README.md                  ← This file
```

## 2. Running Locally

```bash
# Start backend server & frontend dev server simultaneously
npm run dev

# Or run full dashboard with feedback listener
npm run dashboard
```

## 3. Design Standards
- Strictly adheres to `.agents/skills/design-taste-frontend/SKILL.md`.
- High-contrast Emerald Green / Slate palette, 12px border radiuses, dark mode default.
- Zero mock stubs: all UI metrics derive dynamically from backend JSON artifacts.
