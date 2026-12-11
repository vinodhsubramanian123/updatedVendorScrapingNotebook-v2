# Canonical Repository Directory Structure

This document provides the complete, authoritative mapping of the `updatedVendorScrapingNotebook-v2` workspace.

```
updatedVendorScrapingNotebook-v2/
├── .agents/                               ← Agent rules, schemas, and specialized workflow skills
│   ├── AGENTS.md                          ← Customizations root reference (INV-0 to INV-295)
│   ├── DATA_DICTIONARY.md                 ← JSON schemas & pipeline contracts
│   ├── PORTFOLIO_STATUS.md                ← Live portfolio intelligence state of health (17 active + 2 quarantined legacy stubs)
│   └── skills/                            ← 40 Specialized workflow skills
│       ├── adversarial-validation-skill/  ← Enterprise chaos red-teaming & 11 failure mode checks
│       ├── bom-reconciliation-skill/      ← Customer tender vs partner quote reconciler
│       ├── boq-eval-skill/                ← 7-aspect physical math & pre-flight BOQ validation
│       ├── boq-remarks-reconciliation-skill/ ← Commercial remarks annotation & quantity bridging
│       ├── catalog-intelligence-skill/    ← Pricing trends & lifecycle state tracking
│       ├── clic-portal-validation-skill/  ← Scoped portal conditions & final acceptance verification
│       ├── code-quality-gate-skill/       ← Whole-repository code quality, complexity ceiling & epistemic gate
│       ├── codex-peer-review-skill/       ← Independent Codex peer review & static gap audit
│       ├── conditional-sku-discovery-skill/ ← Hidden & selector-dependent SKU discovery
│       ├── continuous-learning-skill/     ← Closed-loop continuous learning & reachability
│       ├── cross-vendor-transformation-skill/ ← Cisco/Dell/Lenovo tender to HPE translation
│       ├── degraded-mode-skill/           ← Stale catalog & degraded NotebookLM recovery
│       ├── design-taste-frontend/         ← Anti-slop UI design system
│       ├── epistemic-verification-skill/  ← Popperian falsification & terminal evidence verification
│       ├── execution-trace-skill/         ← Auditable execution trace ledger & delta report
│       ├── heterogeneous-tender-modernizer/ ← Mixed-domain tender planning & carrier allocation
│       ├── jules-autonomous-protocol/     ← Google Jules multi-agent protocol & task manager
│       ├── knowledge-sync-skill/          ← Bi-directional RAG knowledge sync skill
│       ├── least-delta-combinator-skill/  ← Troublesome SKU pruning & minimal-mutation (Rank 1L/1M)
│       ├── multi-cluster-tender-skill/    ← Multi-node tender decomposition & 42U rack/power sizing
│       ├── nlm-skill/                     ← Gemini NotebookLM RAG integration & Strict SKU Gate
│       ├── oca-catalog-scraper/           ← CDP remote scraping skill
│       ├── oca-portal-navigator/          ← Partner portal auto-navigator
│       ├── ocr-quote-ingestion-skill/     ← Multimodal Gemini Vision OCR for quotes
│       ├── orchestrator-workflow-skill/   ← Macro continuous learning lifecycle
│       ├── output-validation-skill/       ← Pre-presentation 18-point + B19–B25 acceptance criteria gate (U1–U6, B1–B25)
│       ├── presales-clearance-strategy-skill/ ← Dual-track 90-day clearance vs active production baseline strategy
│       ├── presales-query-router/         ← Presales intent query classifier with dynamic dispatch
│       ├── rfp-sizing-synthesizer/        ← Unstructured sizing specs to starting BOM
│       ├── self-correction-counterfactual-skill/ ← Autonomous counterfactual backtracking & Phase 9 narratives
│       ├── turnkey-racking-cabling-skill/ ← Turnkey physical racking, rail kits, transceivers & DL380a factory RAID transpilation
│       ├── value-engineering-skill/       ← Post-buildability CapEx/OpEx deal optimizer
│       ├── workbook-generator-skill/      ← Standardized 7-column upload sheets & workbooks
│       └── workload-dna-skill/            ← Enterprise app workload matching & slot arbitration
│
├── scripts/                               ← Primary operational scripts & CLI tools (20 MCP tools in mcp_server.js)
│   ├── scrapers/                          ← 10-stage solution & storage CDP scrapers
│   ├── evaluators/                        ← 7-aspect BOQ math evaluators, route_query.js & strategy synthesizers
│   ├── catalogs/                          ← Catalog compiler, reconcile_quickspecs_oca.js, diff engine & Excel generators
│   ├── maintenance/                       ← Portfolio lifecycle, certification & sync
│   ├── services/                          ← MCP server, Jules orchestrator & feedback listeners
│   ├── demos/                             ← Live CDP visual demos & topology screen capture
│   ├── config/                            ← Chassis maps, JSON profiles, category configs, catalog_coverage_profiles.json
│   ├── lib/                               ← Domain library subsystems
│   │   ├── aspects/                       ← 7 Physical hardware aspect math checkers
│   │   ├── boq/                           ← Preprocessor, parser, math engine, bom_verifier.js, quantity_conservation.js, vendor_bom_verifier.js & Excel exporter
│   │   ├── catalog/                       ← Rules extractor, discovery, diffing, catalog_coverage.js & versioning
│   │   ├── conflict/                      ← Conflict graph, least_delta_combinator.js, decision_trace.js & strategy synthesis
│   │   ├── contracts/                     ← Typed workflow schemas, delivery authorization & signing secrets
│   │   ├── feedback/                      ← HITL feedback capture & learning queue
│   │   ├── notebook/                      ← NotebookLM RAG, knowledge extractor & sanitizer
│   │   ├── lifecycle/                     ← Declarative lifecycle engine & dynamic DAG phase execution
│   │   ├── ocr/                           ← Gemini Vision OCR service & table parser
│   │   ├── orchestrator/                  ← Unified canonical evaluation pipeline orchestrator
│   │   ├── preprocessor/                  ← CTO normalizer, variation clusterer & feedback persister
│   │   ├── prompts/                       ← Guardrail prompt templates for agentic LLM loops
│   │   ├── rag/                           ← Dual-brain local RAG & agentic guardrails
│   │   ├── scraper/                       ← CDP connection kernel, DOM extractors & multi-vendor adapters
│   │   ├── sync/                          ← Knowledge payload builder, NLM sync client & Google Sheets writer
│   │   ├── system/                        ← Telemetry, atomic FS, workflow leases, Zod schemas & error envelope
│   │   ├── taxonomy/                      ← Vendor-agnostic hardware schema, domain classifier & parameterized equations
│   │   └── index.js                       ← Master barrel re-export
│   └── README.md                          ← Scripts directory guide
│
├── tests/                                 ← 350 isolated test suites across 4 tiers (Unit, Chaos, Integration, E2E)
│   ├── unit/                              ← 179 suites: aspect registry, schemas, sku resolver, lifecycle engine, boundary review, failure recovery
│   ├── chaos/                             ← 41 suites: chaos failure modes, memory fuzz, mutex tests, offline pipeline resilience
│   ├── integration/                       ← 26 suites: multi-chassis BOM audits, portfolio Excel, 15-scenario BOQ benchmarks
│   ├── e2e/                               ← 3 suites: headless browser UI automation, downloads & live CLIC flows
│   ├── fixtures/                          ← 15 Benchmark CSVs (BENCH-01 to BENCH-15), sample quotes & raw DOM snapshots
│   └── README.md                          ← Test execution & benchmark index
│
├── dashboard/                             ← Full-stack React + Vite + Express UI
│   ├── server.cjs                         ← Express backend coordinator
│   ├── routes/                            ← Modular Express route handlers (evaluation, catalogs, notebook)
│   ├── services/                          ← taskManager, pathGuard, errorHandler, presalesCheckpoint, runState
│   ├── src/                               ← Modular React frontend application
│   │   ├── App.jsx                        ← Main app shell with custom hooks
│   │   ├── main.jsx                       ← Vite entry point
│   │   ├── assets/                        ← Static images & SVG icons
│   │   ├── config/                        ← Workflow stage definitions
│   │   ├── hooks/                         ← Custom React hooks (useCatalogs, useRagPoller, useSSEStream)
│   │   ├── services/                      ← evalNormalizer, topologyGraphBuilder
│   │   ├── styles/                        ← Supplementary component CSS
│   │   ├── utils/                         ← categoryStyles, logParser, nlpSearch
│   │   └── components/                    ← Modular UI components
│   │       ├── index.js                   ← Master component barrel
│   │       ├── QuarantineManagementDrawer.jsx ← Quarantined deltas review drawer
│   │       ├── header/                    ← ChassisSelector, NavigationTabs, SmartSearchInput
│   │       ├── history/                   ← RunDetailModal, RunHistoryTable
│   │       ├── matrix/                    ← RankCard, ValueEngineeringPanel, MatrixComparisonTable
│   │       ├── reconciliation/            ← ReconciliationActionPanel, VendorMatchTable
│   │       ├── stepper/                   ← StepLogViewer, StepStageCard, WorkflowHeader
│   │       ├── summary/                   ← ChassisActiveModelCard, ChassisHeaderSummary, ChassisPortfolioTable
│   │       ├── telemetry/                 ← Telemetry hooks, modals & sections
│   │       ├── topology/                  ← BoqTopologyCanvas, BoqTopologyModal, BoqTopologyNodeInspector
│   │       ├── uploader/                  ← BoqInputZone, EvaluationProgressSteps, MultiConfigSplitModal
│   │       └── __tests__/                 ← Component unit tests (Vitest)
│   └── README.md                          ← Dashboard architecture & run instructions
│
├── outputs/                               ← All scrape outputs, catalogs & telemetry
│   ├── SCRAPED_CATALOGS.md                ← Master markdown registry of certified catalogs
│   ├── {Family}/{Gen}/{Model}/            ← Promoted catalog artifacts (.xlsx, .json, PDF, all form factor variants)
│   ├── history/                           ← Persistent telemetry, state, sync payloads & reports
│   ├── test_boqs/                         ← Standard test BOQ combinations (combos 1 to 6)
│   ├── temp/                              ← Ephemeral uploads, exports & test sinks (git-ignored)
│   └── README.md                          ← Outputs lifecycle guide
│
├── docs/                                  ← Consolidated project documentation
│   ├── INVARIANTS.md                      ← Canonical catalog of all Technical Invariants (INV-0 to INV-295)
│   ├── ARCHITECTURE_AND_DESIGN.md         ← Core architecture, Dual-Brain paradigm & diagrams
│   ├── WORKFLOWS_AND_LEARNINGS.md         ← E2E pipelines, agentic guardrails & 80 comprehensive learnings
│   ├── DEVELOPER_GUIDE.md                 ← Local dev, testing tiers, debugging playbook, and API guide
│   ├── DIRECTORY_STRUCTURE.md             ← This canonical directory map
│   ├── CONTINUATION_CHECKPOINT.md         ← Engineering milestones and phase certification record
│   ├── GAP_ANALYSIS_REVIEW.md             ← Comprehensive gap analysis & verification scorecard
│   ├── COMPREHENSIVE_ARCHITECTURE_REVIEW.md
│   ├── NOTEBOOKLM_SOURCE_RETIREMENT_MANIFEST.md
│   └── synergy_analysis.md                ← Synergy 12000 & DL380 hybrid infrastructure case study
│
├── graphify-out/                          ← Semantic dependency graph (auto-generated by graphify)
├── .github/workflows/                     ← CI workflow definitions
├── AGENTS.md                              ← Root agent directives & operational invariants
├── GEMINI.md                              ← Gemini LLM & MCP integration guidelines
├── metadata.json                          ← Project metadata descriptor
├── package.json                           ← NPM scripts, workspaces & dependencies
└── README.md                              ← Project overview & quickstart
```
