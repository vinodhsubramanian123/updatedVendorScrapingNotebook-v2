# Architecture & Design

## 1. Hybrid Dual-Brain Architecture
The application employs a **Hybrid Dual-Brain Architecture** designed for maximum resilience, auditability, and execution speed:

```mermaid
graph TD
    subgraph "Phase 1: Ingestion & Pre-flight"
        A[Input Customer BOQ - Excel/CSV/Image] --> B[Multimodal OCR Extraction / Excel Ingestion]
        B --> C[CTO Normalization & 5-Stage Cleansing]
    end
    subgraph "Infrastructure: Gemini Key Rotator (FIFO Pool)"
        KR[Smart Key Rotator: FIFO Queue + Daily Quota Demotion] -->|Active Key| B
        KR -->|Active Key| E[Agentic Guardrail Loop via MCP]
        KR -->|Active Key| G[Local Catalog DB Search]
    end
    subgraph "Phase 2: Local Rule Engine (Deterministic Brain)"
        C --> D[7-Aspect Math: Thermal, Power, Memory, PCIe, Storage, Network, Support]
        D --> CG[Conflict Graph & Capacity Bounds]
    end
    subgraph "Phase 3: Agentic Guardrail (Intent & Verification Brain)"
        CG -->|If Confidence < 1.0 or Unresolved| E
        E <--> F[NotebookLM RAG Grounding QuickSpecs]
        E <--> G
        E -->|Simulate Build| D
    end
    subgraph "Phase 4: Synthesis & Output"
        H[5-Tier Strategic Resolution Matrix] --> I[Dashboard Real-Time SSE Stream]
        H --> J[Corrected Excel BOM Export]
        H --> K[Telemetry & Action Ledger]
    end
```

## 1.1 Closed-Loop Autonomous Feedback & Knowledge Learning Lifecycle
The system operates as a **closed-loop continuous learning engine**:

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Human / HITL User
    participant Dashboard as React Dashboard
    participant Engine as BOQ Evaluator Engine
    participant Guardrail as Agentic MCP Guardrail
    participant Portal as HPE Partner Portal (CDP)
    participant Registry as Master Knowledge Registry
    participant NLM as Gemini NotebookLM RAG

    Customer->>Dashboard: Uploads Customer BOQ
    Dashboard->>Engine: POST /api/evaluate-boq
    Engine->>Engine: Run 7-Aspect Math & Conflict Graph
    alt Low Confidence / Missing Dependency
        Engine->>Guardrail: Invoke Agentic Guardrail Loop (MCP)
        Guardrail->>NLM: Query QuickSpecs & Delta Corpus
        Guardrail->>Engine: simulate_build(candidateFix)
    end
    Engine-->>Dashboard: Return 5-Tier Strategy Matrix
    Dashboard->>Customer: Render Resolution Matrix (Rank 1 to 5)

    opt Human-in-the-Loop Trial / Portal Reconciliation
        Customer->>Portal: Test Quote Submission in OCA
        alt Portal Rejection / Auto-Inserted SKU
            Customer->>Dashboard: Confirm Portal Difference (Added SKU / Rule)
            Dashboard->>Registry: POST /api/feedback (KnowledgeDelta)
            Registry->>Registry: safeWriteJsonAtomic(catalog_deltas.json)
            Registry->>NLM: nlm source add (notebook_sync_payload.md)
            Note over Engine,Registry: Local Rule Engine immediately learns delta for 100% confidence on next run
        end
    end
```

## 1.2 5-Tier Strategic Resolution Matrix Pipeline
The multi-tiered resolution engine synthesizes buildable options tailored to customer constraints:

```mermaid
graph LR
    Input[Evaluated BOQ & Violations] --> CG[Conflict Graph]
    CG --> R1[Rank 1: Intent Preserved]
    CG --> R2[Rank 2: Standard Baseline]
    CG --> R3[Rank 3: High-IOPS Performance]
    CG --> R4[Rank 4: Maximum Density]
    CG --> R5[Rank 5: Budget Minimized]

    R1 -->|Auto-inject missing required fan/battery/lug| Out[1-Click TSV / Corrected XLSX]
    R2 -->|Standardize to certified HPE CTO base| Out
    R3 -->|Upgrade to NVMe / High-Frequency CPUs| Out
    R4 -->|Maximize 2DPC memory / 24-drive cages| Out
    R5 -->|Value-optimized alternate SKUs| Out
```

## 1.3 Deterministic FIFO Gemini Key Rotator & Quota State Machine
Manages high-concurrency LLM requests across multi-key pools with zero downtime:

```mermaid
stateDiagram-v2
    [*] --> ActiveHead: Initialize Pool from .env

    state ActiveHead {
        [*] --> Executing: Dispatch LLM Request
        Executing --> Success: HTTP 200 OK
        Success --> Executing: Next Request (Head Retained)
    }

    ActiveHead --> DemotedToBottom: HTTP 429 / Quota Exhaustion
    
    state DemotedToBottom {
        [*] --> LockCooldown: Cooldown Until Next UTC Day
        LockCooldown --> PromoteNextHead: Pop Next Active Key to Top
        LockCooldown --> AllKeysExhausted: Zero Active Keys Left in Pool
    }

    state AllKeysExhausted {
        [*] --> WaitUTCMidnight: Raise ApiQuotaExhaustedError & Fallback to Local RAG
        WaitUTCMidnight --> RestoreAllKeys: UTC 00:00:00 Rollover
    }

    PromoteNextHead --> ActiveHead: Immediate Retry on New Head
    RestoreAllKeys --> ActiveHead: Auto-Restore All Configured Keys
    DemotedToBottom --> ActiveHead: UTC Midnight Rollover (Auto-Restore All Keys)
```

## 1.4 Zero-Touch CDP Scraping & Staging Isolation Lifecycle
Ensures live catalog scraping never overwrites master database without 100% verification:

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin User
    participant Runner as Zero-Touch Launcher (/api/launch-browser)
    participant Browser as Chrome (Port 9222, Persistent User Dir)
    participant Scraper as Scraper Engine (CDP)
    participant Staging as Staging Directory (outputs/temp/staging_*)
    participant Audit as verify_excel_tally.js
    participant LiveCatalog as Master Catalog (outputs/{Family}/{Gen}/{Model}/)

    Admin->>Runner: Click "Launch Zero-Touch Scraper"
    Runner->>Browser: Spawn Chromium with --remote-debugging-port=9222
    Admin->>Browser: Complete 1-time SSO / Duo Auth
    Scraper->>Browser: Attach via WebSocket (CDP)
    Scraper->>Browser: Channel 1: Solution Root (Base Chassis & CTO Prices)
    Scraper->>Browser: Channel 2: Overview & Internal Node Menus
    Scraper->>Browser: Channel 3: Solution Services & BOM Tabs
    Scraper->>Staging: Write raw_data, TSVs, and XLSX
    Scraper->>Audit: Execute 100% Tally & Integrity Audit
    alt Audit Passes (100% Compliant)
        Audit->>LiveCatalog: Promote Staging to Live Catalog & JSON Companions
        Audit->>LiveCatalog: Generate MD5 Fingerprint & Update master_knowledge_registry.json
    else Audit Fails
        Audit->>Staging: Preserve Staging for Diagnostics (Live Catalog 100% Untouched)
    end

## 1.5 Dynamic SKU Capability Introspection & 4-Degree Cascading Ripple Engine
When candidate fixes or alternative form factors are evaluated (e.g. pivoting from an OCP storage controller to a PCIe standup controller `MR416i-p` with 8GB cache), the engine executes a multi-degree cascading ripple analysis:

```mermaid
graph TD
    A["Contested Component Pivot (e.g. OCP to PCIe Controller MR416i-p 8GB)"] --> B["Degree 1: Immediate Companion Hardware"]
    A --> C["Degree 2: Form-Factor Slot Unlocking"]
    A --> D["Degree 3: Thermal & Power Recalculation"]
    A --> E["Degree 4: Core & Socket Licensing Multipliers"]

    B --> B1["Auto-inject Controller Cable P48832-B21 & Smart Battery P01366-B21"]
    C --> C1["Frees OCP Slot 1 -> Retains Customer's High-Speed OCP3 NIC P10115-B21"]
    D --> D1["Recalculates System TDP & Enforces High-Perf Fans P48820-B21"]
    E --> E1["Calculates Physical Cores -> Validates Base OS + Core Add-on Packs"]

    B1 --> F["5-Tier Strategy Matrix Rank 3: Storage Performance + OCP Retention"]
    C1 --> F
    D1 --> F
    E1 --> F
```

## 1.6 Multi-Node Cluster Infrastructure Sizing Matrix (INV-29)
For large multi-node tenders (e.g. 22x or 60x server nodes), the engine synthesizes data center facility requirements:
- **Total Rack Units**: `totalNodes * RU` (e.g. $60 \times 2\text{U} = 120\text{ RU}$).
- **Standard 42U Rack Count**: $\lceil 120 / 42 \rceil = 3$ Enterprise 42U Cabinets.
- **Peak Facility Power Envelope**: $\frac{60 \times 1800\text{W}}{1000} = 108.0\text{ kW}$.
- **Utility Power Derating**: Automatic 200V-240V high-line power derating advisories when per-node estimated draw exceeds 800W.
- **Rail Kit & Cable Management Coverage**: 1:1 validation of Easy Install Rail Kits (`P52341-B21`) and CMA arms.

## 1.7 Dual-Brain Grounding & Presales Discrepancy Arbitration
To eliminate silent hallucination or unverified knowledge drift:
- **Deterministic Rule Engine (Ground Truth)**: Enforces physical bus limits, chassis bounds, memory symmetry, and electrical TDP.
- **Gemini NotebookLM RAG (Intent Brain)**: Validates workload feasibility against QuickSpecs documentation.
- **Divergent Opinion Detection (`OPINION_DISCREPANCY_FLAG`)**: When NotebookLM advice diverges from local physical rules, the system flags the discrepancy directly to the presales solution architect in the UI banner rather than silently suppressing constraints.

## 2. Core Architectural Decisions
- **Deterministic Rule Engine Primacy**: The local engine (e.g., `boq_evaluator.js`) executes fast, hardcoded physical hardware math without relying on external LLMs. This ensures a 100% functional fallback if APIs go offline.
- **Smart Key Rotation & Quota Management (FIFO Queue)**: API traffic is governed by `gemini_rotator.js`. Instead of random key selection, it uses a deterministic FIFO queue. When a key encounters a 429 or daily quota exhaustion, it is marked exhausted and pushed to the bottom of the queue while the next active key immediately pops up to complete the call. If all keys are exhausted, the engine cleanly throws `ApiQuotaExhaustedError` and falls back to deterministic local RAG. Keys automatically restore to active status on UTC day rollover.
- **Agentic MCP Guardrail**: Instead of brittle LLM single-pass prompting, the system uses a stateful Model Context Protocol (MCP) tool-calling loop (`agentic_guardrail.js`). The LLM actively hypothesizes fixes, calls the local rule engine via `simulate_build`, and checks NotebookLM (`query_notebooklm`) before committing.
- **Loose Coupling via Barrel Exports**: All backend subsystems (BOQ Engine, RAG, Scraper, Feedback) are strictly decoupled and routed through a master barrel export (`scripts/lib/index.js`). This eliminates "God Nodes" and tight coupling, preventing brittle cross-dependencies.
- **Continuous Structural Auditing (Dynamic Truth)**: While this document provides the *static* conceptual design, the system architecture is actively audited using the `graphify` skill. The resulting semantic graph (`graphify-out/GRAPH_REPORT.md`) is the *dynamic source of truth* for file dependencies and god nodes. Agents MUST query this graph rather than relying solely on static docs.
- **Decoupled Data Architecture**: SKUs are strictly classified (e.g., base chassis vs. options). Atomic JSON writes (`safeWriteJsonAtomic`) ensure database files are never corrupted.
- **Incremental SHA-256 Checksum Diffing & Fingerprinting**: `checksum_diff.js` computes deterministic SHA-256 hashes per SKU and per subcategory table payload. During live rescapes, unchanged SKUs skip LLM re-classification (saving ~150 tokens and ~200ms per SKU), while modified and discontinued SKUs are isolated and logged to `price_history.json` and `discontinued_skus.json`.
- **Commercial Option Suffix (BTO vs FIO) & Factory Rules**: The engine decouples physical feasibility from factory orderability. In Configure-to-Order (CTO) server chassis (e.g. `P73282-B21`), retail Build-to-Order (`-B21`) memory kits and options are flagged with direct SKU replacements to Factory Integrated Option (`-F21` / `FIO`) equivalents.
- **Cross-Chassis & Cross-Gen Boundary Guards**: The physical math engine detects form factor mismatches (e.g. 1U DL360 storage cables on 2U DL380 chassis) and bus generation mismatches (e.g. Gen11 PCIe risers on Gen12 servers) before sending quotes to vendor portals.
- **Configuration-Driven Scraping Profiles**: The scraping pipeline (`scripts/scrapers/scrape_oca_solution.js`) relies on dynamically loaded JSON profiles (`scripts/config/profiles/`) to govern DOM thresholds, required tabs, and generation-specific component rules (e.g., DL380 Gen12 vs Alletra). This ensures zero hardcoding in the core orchestration script, making scaling to new product families highly maintainable.

## 3. Data Dictionary & Key Schemas
- **KnowledgeDelta**: Captures learned physical dependency rules. Used to train the local rule engine.
- **ConflictGraph**: Directed Acyclic Graph tracking SKU dependencies, mutually exclusive items, and capacity bounds.
- **ResolutionMatrix**: 5-Tier layout of hardware builds (Rank 1: Intent Preserving, Rank 5: Budget Minimized). Includes itemized price data.
- **GeminiKeysState**: Dynamic queue state, quota health, success/failure counts, and cooldown timestamps for all configured API keys (`gemini_keys_state.json`).
- **MasterKnowledgeRegistry**: Central registry of all certified product families, SKU tallies, checksum hashes, and NotebookLM sync payload paths (`outputs/history/master_knowledge_registry.json`).

## 4. UI/UX Design System
- **Real-Time Telemetry Dashboard**: Utilizes SSE (Server-Sent Events) to stream evaluation logs.
- **Anti-Slop Aesthetic (Taste Skill)**: The UI actively rejects generic "AI-generated" aesthetics by strictly adhering to the `design-taste-frontend` ruleset. It uses the **Geist** font family and an **Emerald Green (`#01A781`) / Slate** high-contrast palette.
- **Component Design**: Tailwind-based, strict `rounded-xl` (12px) radiuses, and tightly-controlled custom tinted drop-shadows (e.g., `TelemetryCard.jsx`, `ResolutionMatrix.jsx`) for maximum data-density.

## 5. Subsystem Architecture & Master Barrel API
The engine is structured into decoupled domain namespaces exported via [`scripts/lib/index.js`](../scripts/lib/index.js):

| Subsystem | Modules | Core Responsibilities |
|---|---|---|
| **`system`** | `telemetry`, `fsCompat`, `progress`, `logger`, `traceContext`, `profileLoader`, `geminiRotator`, `dataValidator`, `errorEnvelope`, `zodSchemas` | Atomic I/O with rollback (`safeWriteJsonAtomic`), progress streaming, structured logging, `PipelineTraceContext` (AsyncLocalStorage), FIFO Gemini API key rotation, schema validation, standardized error envelopes |
| **`boq`** | `evaluator`, `preprocessor`, `parser`, `conflictGraph`, `budgetOptimizer`, `vendorBomVerifier`, `xlsxExporter` | 7-aspect physical math, N-way configuration diffing, shared SKU line parsing (`boq_parser.js`), 5-tier strategy matrix |
| **`catalog`** | `rules`, `discovery`, `formatter`, `diff`, `productMeta`, `sku`, `registry`, `validator`, `checksumDiff`, `skuVersioning`, `syncRegistry` | 5-level catalog rules, auto-chassis detection, schema validation (`data_validator.js`), SKU regex, price diff audit |
| **`rag` & `notebook`** | `ocrService`, `knowledgeSync`, `notebookQuery`, `localSearch`, `postFlowSync`, `geminiRotator`, `querySanitizer`, `knowledgeExtractor`, `jobManager`, `queryDiagnostics` | Multimodal Gemini Vision OCR (with 25MB limits), bi-directional NotebookLM sync, dual-layer local fallback search, NLP query sanitization, closed-loop KnowledgeDelta extraction, async job management |
| **`preprocessor`** | `boqPreprocessor`, `ctoNormalizer`, `variationClusterer`, `feedbackPersister` | Multi-unit CTO multiplier extraction, variation clustering, and atomic feedback persistence |
| **`scraper` & `feedback`** | `cdp`, `domExtract`, `navigateOca`, `loop`, `queue` | Hands-free CDP automation, zero-touch browser runner, closed-loop `KnowledgeDelta` learning (via CoR Extractor) & HITL queue |

## 6. Visual BOQ Configuration Topology & Mindmap Engine
The frontend incorporates a decoupled, high-density SVG visualizer located in [`dashboard/src/components/topology/`](../dashboard/src/components/topology/) driven by the [`topologyGraphBuilder.js`](../dashboard/src/services/topologyGraphBuilder.js) pure service.

```mermaid
graph LR
    subgraph "Solution Hierarchy & Modular Decomposition"
        Root["Chassis / Frame Root<br/>(e.g., Synergy 12000 / DL380 Gen12)"] --> Modules["Sub-Product Modules<br/>(Compute Blades, VC Interconnects, Storage Trays)"]
        Modules --> Busses["7 Canonical Subsystem Busses"]
    end
    subgraph "7 Subsystems"
        Busses --> Comp["Compute & Sockets (CPUs, Fans, Heatsinks)"]
        Busses --> Mem["Memory Channels (DIMMs, Symmetrical Channels)"]
        Busses --> Stor["Storage & Controllers (Backplane, MR/SR RAID, Batteries)"]
        Busses --> PCIe["PCIe Expansion (Primary, Secondary, Tertiary Risers, GPUs)"]
        Busses --> Net["Networking & OCP (OCP 3.0, NICs, Ports)"]
        Busses --> Pwr["Power & Thermal (Flex Slot PSUs, -48VDC Lugs, PDUs)"]
        Busses --> Svc["Services & Care (Pointnext Tech Care, Installation)"]
    end
    subgraph "Visual Connectors & Status Graph"
        Comp --> VNodes["Valid SKUs (Solid Emerald)"]
        Stor --> GNodes["Missing Dependency Gaps (Pulsing Rose Dashed)"]
        Mem --> FNodes["Strategy Injected Fixes (Cyan Solid)"]
    end
```

- **Product Family Flexibility**: Dynamically renders standard rack servers (ProLiant), composable modular infrastructure (Synergy Frame $\rightarrow$ Compute & VC Modules), controller pairs & expansion enclosures (Alletra), and tape library drawers (StoreEver).
- **Interactive Multi-Level Canvas**: Supports drag-panning, wheel-zooming, reset-view, and subsystem filtering (`Compute`, `Memory`, `Storage`, `PCIe`, `Power`, `Services`, `Only Gaps & Fixes`, `⚠️ Ambiguities`).
- **Telemetry & Self-Healing**: Real-time diagnostic bar tracking render latency, subsystem nodes, mapped SKUs, completeness scores, and product family identification.

## 7. 3-Tier Classification, Contradiction Handling & HITL Learning Protocol

To guarantee zero hallucinations and prevent ungrounded guesswork, the architecture enforces a strict **3-Tier Escalation Protocol** for any SKU, category, or physical relationship:

```mermaid
flowchart TD
    SKU["Input SKU / Unclassified Option / BOQ Line"] --> T1{"Tier 1: Local Deterministic Engine<br/>(Catalog JSON & Aspect Rule Checkers)"}
    
    T1 -- "High Confidence & Verified Match" --> Res1["✅ Direct Subsystem Mapping & Validation"]
    
    T1 -- "Unclassified SKU, Unknown Category, or Ambiguous Rule" --> T2{"Tier 2: NotebookLM RAG Grounding<br/>(HPE QuickSpecs & Technical Source Corpus)"}
    
    T2 -- "RAG Verified & Unambiguous Match" --> Res2["✨ RAG Resolved & Auto-Mapped to Bus"]
    
    T2 -- "Low Confidence, Contradictory Rules, or Unlisted Option" --> T3["🧑‍💻 Tier 3: Human-in-the-Loop (HITL) Escalation<br/>(Ambiguity & Anomaly Resolution Inbox)"]
    
    T3 --> MindmapBadge["⚠️ Mindmap Node Highlighted (Amber/Orange Dashed)<br/>[HITL Review Required Badge]"]
    T3 --> HumanReview["Engineer Reviews Context & Injects Correct Rule/Scope"]
    HumanReview --> Delta["Persistent KnowledgeDelta Stored<br/>(master_knowledge_registry.json)"]
    Delta --> ReEval["🔄 Re-Evaluate with 100% Deterministic Future Match"]
```

1. **Tier 1 (Deterministic Local Rule Engine)**: Checks the local catalog (`catalog.json`, `chassis_map.json`, `aspects/`). If the SKU is cataloged and satisfies physical rules (memory symmetry, TDP fans, storage batteries), it is mapped with solid Emerald status.
2. **Tier 2 (NotebookLM RAG Grounding)**: If an SKU is unclassified, an option is ambiguous, or a companion relationship is unknown, the system automatically queries NotebookLM MCP against grounded HPE QuickSpecs. If NotebookLM clarifies the rule with high confidence, the system maps the node.
3. **Tier 3 (Human-in-the-Loop Escalation)**: If NotebookLM cannot clarify, if confidence is low ($<0.85$), or if contradictory technical statements are found:
   - The SKU is flagged as **`NEEDS_HUMAN_CLARIFICATION`**.
   - In the **Visual Topology Mindmap**, it renders with a pulsing Amber/Orange dashed border and `[HITL]` badge.
   - In the **Ambiguity Inbox**, the user is shown the exact contradiction or anomaly and can assign the category, affected SKU, and companion dependency.
   - Submission first creates or updates a product-scoped quarantined **`KnowledgeDelta`**. Promotion occurs only after a named reviewer supplies independent reasoning and traceable official evidence; conflicts also require explicit supersession metadata. Only promoted records enter active catalogs or the master registry.

---

## 8. Multi-Cluster Decomposition & Data Center Sizing Matrix (`INV-39` & `INV-29`)

Large enterprise tenders (e.g. 60-node RFQs) often combine distinct processor tiers and contradictory form-factor choices into a single aggregated line item. The **Multi-Cluster Splitter Engine** (`scripts/lib/boq/multi_cluster_splitter.js`) resolves these via:

```mermaid
flowchart TD
    Tender["60-Node Aggregated Tender BOQ<br/>(Mixed Platinum & Gold CPUs, OCP Controller + Dual OCP NICs)"] --> Splitter["multi_cluster_splitter.js<br/>(Diophantine CPU Allocation)"]
    
    Splitter --> ClusterA["Cluster A: 20x Nodes (Compute Tier)<br/>• 2x Intel Xeon Platinum 8580 (60C / 350W TDP)<br/>• Dual 1800W Titanium PSUs (P44712-B21)<br/>• High-Perf Heatsinks (P74792-B21 Gen12 / P48818-B21 Gen11)"]
    
    Splitter --> ClusterB["Cluster B: 40x Nodes (Workload Tier)<br/>• 2x Intel Xeon Gold 6530 (32C / 270W TDP)<br/>• Dual 1600W Platinum PSUs (P38997-B21)<br/>• High-Perf Heatsinks (P74792-B21 Gen12 / P48818-B21 Gen11)"]
    
    ClusterA --> Pivot["Form-Factor Storage Pivot (MR416i-p PCIe)<br/>• Frees OCP Slot 1<br/>• Enables 10/25Gb OCP3 (P10115) + 1Gb OCP3 (P51181)"]
    ClusterB --> Pivot
    
    Pivot --> Sizing["Data Center Infrastructure Sizing Matrix<br/>• 120 Total Rack Units (3x 42U Standard Racks)<br/>• 60x Easy Install Rail Kits (P52341-B21)<br/>• 200V-240V High-Line Utility Power Derating Protection"]
```

---

## 9. Continuous Milestone Auto-Sync & Dual-Brain Lifecycle (`INV-40` & `INV-41`)

The dual-brain architecture maintains real-time synchronization between the local deterministic rule engine and cloud Gemini NotebookLM through automated lifecycle hooks:

| Milestone Event | Trigger Handler | Synchronized State |
|---|---|---|
| **Scrape Completion (Step 9/10)** | `promoteStagingDirectory()` | After staging certification, updates the product's canonical four-tab Google Sheet, records semantic fingerprints and scrape deltas, refreshes its stable NotebookLM Drive source, and passes a restricted canary before any old source retirement. |
| **BOQ Evaluation** | `eval_boq.js` | Emits `KnowledgeDelta` records into `catalog_deltas.json` and updates `master_knowledge_registry.json`. |
| **Partner Quote Reconciliation** | `POST /api/verify-vendor-bom` | Auto-syncs discovered vendor quote discrepancies and CLIC rule updates. |
| **Generic Feedback Submission** | `POST /api/feedback-submit` | Queues an observation only; it never changes active knowledge or cloud sources. |
| **Evidence-Backed HITL Resolution** | `POST /api/resolve-ambiguity` | Validates exact product scope, reviewer reasoning, and evidence before active sync; unresolved records remain quarantined. |

---

## 10. Static Circular Dependency DAG & Complexity Governance (`INV-46`)

The software architecture maintains modularity, testability, and zero cognitive bloat through static DAG validation and McCabe cyclomatic complexity governance:

```mermaid
graph TD
    subgraph "Pure Directed Acyclic Graph (DAG) — 0 Cycles"
        A[index.js Barrel] --> B[scripts/lib/aspects/*]
        A --> C[scripts/lib/boq/*]
        A --> D[scripts/lib/catalog/*]
        A --> E[scripts/lib/conflict/*]
        A --> F[scripts/lib/system/*]
        B --> F
        C --> B
        C --> D
        C --> E
        D --> F
        E --> D
        E --> F
    end

    subgraph "Modular Decomposition Pattern (CC <= 20)"
        G[Incoming Raw Component List] --> H[tallyXItems / buildSkuMap (O(N) Amortized Pass)]
        H --> I[calculateX / validateX (Isolated Aspect Math & Rules)]
        I --> J[Clean Physical Aspect Assessment Result]
    end
```

- **0-Cycle DAG Guarantee**: Verified via `npm run test:circular` across all 890+ project files.
- **Complexity Ratchet (`INV-287`)**: New and edited functions enforce the 3D maintainability ratchet (`CC <= 20`, `LOC <= 80`, `nesting <= 4`; frozen legacy ceiling `<= 30`), with declarative lookup tables replacing monolithic nested branches.

---

## 11. Least-Delta Synthesis, Decision Ledger & Presales Routing (`INV-74` to `INV-78`)

```mermaid
flowchart TD
    UserQuery["Customer Presales Input / BOQ / RFQ / Question"] --> Router["Presales Query Router<br/>(scripts/evaluators/route_query.js)"]
    
    Router -->|FREEFORM_QA| QAPath["Gemini / NotebookLM Grounded Q&A"]
    Router -->|RFP_SIZING_TO_BOM| SizingPath["RFP Sizing Synthesizer<br/>(Cores, RAM, Storage Sizing to BOM)"]
    Router -->|BOQ_EVALUATION| EvalPath["Canonical BOQ Evaluator<br/>(eval_boq.js & 7 Aspect Checkers)"]
    Router -->|BOM_RECONCILIATION| ReconPath["BOM Reconciler<br/>(Partner Quote Discrepancy Matching)"]
    Router -->|CATALOG_INTELLIGENCE| CatPath["Catalog Intelligence Explorer<br/>(Price Trends, Lifecycle Tracking)"]

    EvalPath --> Combinator["Least-Delta Combinator<br/>(least_delta_combinator.js)"]
    Combinator --> Troublesome{"Troublesome SKU with Cascading Bloat?"}
    Troublesome -- "Yes" --> Prune["Evaluate Pruning or Sibling Alternative<br/>(findBestAlternativeInCatalog)"]
    Prune --> LeastDeltaRank["Synthesize Rank 1L / 1M (Least-Delta Variants)"]
    Troublesome -- "No" --> StandardRanks["Synthesize Standard Strategy Matrix (Ranks 1A-1C, 2-5)"]

    LeastDeltaRank --> DecisionLedger["Decision Trace Ledger<br/>(outputs/history/decision_traces.json)"]
    StandardRanks --> DecisionLedger
    
    DecisionLedger --> DealOpt["Value Engineering & Deal Optimizer<br/>(scripts/lib/boq/deal_optimizer.js)"]
    DealOpt --> AdvisorySavings["Advisory CapEx / OpEx Savings<br/>(CPU Tier, NIC Bandwidth, PSU Efficiency)"]
```

1. **Deterministic Presales Intent Router**: Classifies all inputs into 5 distinct execution tracks with keyword and heuristic confidence scoring ($\ge 0.95$). Single-user environment consolidates reviewer/admin roles to eliminate unnecessary approval friction.
2. **Least-Delta Combinator**: Automatically detects troublesome SKUs that cause massive enablement cascades or physical conflicts. Identifies viable sibling alternatives dynamically from live catalog indexes or computes a clean pruning option.
3. **Auditable Decision Trace Ledger**: Records every mutation, addition, deletion, and rule trigger with source brain attribution (`DETERMINISTIC_PHYSICAL_MATH`, `RAG_AGENTIC_GUARDRAIL`, `VALUE_ENGINEERING`, `HITL_FEEDBACK`) to ensure complete transparency.
4. **Value Engineering & Deal Optimizer**: Advisory post-buildability optimizer evaluating potential cost savings (e.g. Xeon Gold 6530 right-sizing for balanced storage workloads, 25GbE right-sizing for standard enterprise tiers).

---

## 12. Universal Multi-Domain Presales Architecture, Container Trees & Backplane Protocols (`INV-79` to `INV-89`)

```mermaid
flowchart TD
    InboundReq["Customer RFQ / Sizing Request"] --> PresalesArch["Universal Multi-Domain Presales Engine (INV-85)"]
    
    subgraph "Presales Dynamic Discovery & Sizing (INV-80, INV-81, INV-84, INV-85)"
        PresalesArch --> Qualify["4-Dimension Qualification (Workload, Facility, Fabric, Tiering)"]
        Qualify --> Modes["Branching Multi-Mode Sizing (Rank 1A vs Rank 1B)"]
        Modes --> DisklessCheck{"Diskless SAN/PXE Compute Node? (INV-81)"}
        DisklessCheck -- "Yes" --> InjectNoDrive["Inject 873763-B21 (No Local Drive FIO Kit)"]
        DisklessCheck -- "No" --> DriveCables["Storage Backplane & Controller Cabling (INV-87)"]
        Modes --> MemCheck["Hierarchical Memory Population Check (INV-80)"]
    end

    subgraph "Hierarchical Container Tree & Spatial Placement (INV-86)"
        InjectNoDrive --> Tree["4-Tier Physical Containment Tree"]
        DriveCables --> Tree
        MemCheck --> Tree
        Tree --> L0["Level 0: Parent Frame / Enclosure"]
        Tree --> L1["Level 1: Sub-Product Modules (Compute / Storage / Fabric Blades)"]
        Tree --> L2["Level 2: Subcomponents & Enablement (Risers, Cages, Switchboards)"]
        Tree --> L3["Level 3: Leaf SKUs (CPUs, DIMMs, Drives, PSUs, FIO Tags)"]
    end

    subgraph "Isolation & Sync Protocol (INV-79, INV-82, INV-83, INV-88, INV-89)"
        Tree --> Firewall["Product Family Firewalling & Strict Scoping (INV-79)"]
        Firewall --> DynamicExpand["Dynamic Sub-Choice & AJAX Expansion (INV-82, INV-88)"]
        DynamicExpand --> SyncStrat["Full Replace (Master SKUs) vs Delta Append (Audit Trails) (INV-83)"]
        SyncStrat --> SelfHealing["Tab 1 Stale-Session Self-Healing Recovery (INV-89)"]
    end
```

1. **Product Line Firewalls (`INV-79`)**: Strict boundaries isolate DL380a Gen12 (4U GPU accelerator node) from DL380 Gen12 (2U compute), Alletra Storage, StoreEver Tape, and Synergy blades. Zero cross-bleeding of form factors, drive cages, or power envelopes.
2. **Hierarchical Memory Sizing (`INV-80`)**: Validates entry configurations against valid DIMM population steps (`[1, 2, 4, 6, 8, 12, 16]` DIMMs/CPU) without raising fatal errors on partially populated channels, emitting interleaving advisories instead.
3. **Diskless Compute Kit Injection (`INV-81`)**: Automatically injects `873763-B21` (No Local Drive FIO Kit) to satisfy factory rules for stateless compute and SAN-boot nodes.
4. **Sub-Path Branching (`INV-84`)**: Simultaneously synthesizes **Rank 1A** (Interconnect-Optimized) and **Rank 1B** (Density-Optimized) when hardware platforms support multiple valid physical topologies.
5. **Universal Multi-Domain Process Architecture (`INV-85`)**: A domain-agnostic presales methodology covering Compute, Storage, and Networking fabrics with a mandatory 4-dimension qualification engine.
6. **4-Tier Container Trees (`INV-86`)**: Formal spatial hierarchy from Level 0 Frame to Level 3 Leaf SKUs with bi-directional constraint propagation.
7. **Storage Backplane Cabling & Thermal Escalation (`INV-87`)**: Internal storage controllers require physical drive cages/backplanes and escalate thermal envelopes (fans/heatsinks/cables).
8. **Dynamic Discovery & Sub-Choice Expansion (`INV-88`)**: Zero-hardcoding DOM expansion via jQuery triggers for all deferred AJAX subchoice panels.
9. **Zero-Touch Auto-Launch & Tab 1 Stale-Session Self-Healing Recovery (`INV-89`)**: Automated Chrome launch on port 9222 with `.chrome_sso_profile` and Okta auto-sign-in. Eliminates in-place OCA page reloads (`location.reload()`) which destroy WebLogic session state. Recovers from silent freezes and timeouts by closing the stale OCA tab, returning to Tab 1 (`partner.hpe.com/group/prp`), reloading the portal page to refresh SAML links, clicking "One Config Advanced" in Quick links, and navigating the fresh session seamlessly.

## 13. Grounding, Ephemeral Isolation & Evidence Ledger Architecture (`INV-90` to `INV-124`)
- **Dual-Brain Epistemic Discipline (`INV-104` to `INV-106`)**: Truth is anchored strictly on disk verified by SHA-256 fingerprints, never in transient memory flags. Ephemeral candidate BOMs attached to NotebookLM are strictly isolated query inputs; self-citations evaluate to `UNKNOWN`. Loose truthiness (`!== false ? 'PASS' : 'FAIL'`) is strictly banned; missing checks evaluate to `UNKNOWN` or `ACTION_REQUIRED`.
- **9-Phase Terminal Evidence Ledger & Gates `B1–B25` (`INV-104`, `INV-131`, `INV-278`)**: Every presales pipeline execution advances all 9 canonical phases (`CANONICAL_EXECUTION_PHASES`) of the `EvidenceLedger` to a clean terminal status (`PASSED`, `FAILED`, `ACTION_REQUIRED`, `SKIPPED`, `NOT_REACHED`, `CANCELLED`). Phase 8 seals deliverables through the 18-point + `B19–B25` acceptance gates across 40 skills, 17 active + 2 quarantined products, and 20 MCP tools (`mcp_server.js`), and Phase 9 records reflection and feedback absorption.

## 14. Dual-Brain Grounding & Cryptographic Pre-Presentation Gate (`INV-125` to `INV-175`)
- **Two-Tier Architecture (`INV-132` to `INV-134`)**: Scraping and knowledge pipelines produce two distinct, complementary tiers: (1) Deterministic physical core (26-sheet master `.xlsx`, `.csv`, `Catalog.json`, `Catalog_Rules.json`) for humans and presales engineers; (2) Semantic AI grounding payload (`notebook_sync_payload_*.md`) curated with architectural rules and inventory tables for Gemini RAG citations.
- **Pre-Presentation Cryptographic Delivery Gate (`INV-128`)**: Customer deliverables require an issued `DeliveryAuthorization` certificate. If any blocker criterion fails in `bom_verifier.js`, export is strictly halted with `customerDisposition = 'DELIVERY_BLOCKED_UNBUILDABLE'`.

## 15. Universal Quantity Conservation, Exact Aspect Identity & Deterministic Architecture (`INV-176` to `INV-199`)
- **Universal Tender Quantity Conservation (`INV-192`, `INV-196`)**: Implemented via `quantity_conservation.js`. Reconciles source tender line items against allocated cluster and candidate parts line by line with safe integer validation. Discrepancies and deficits ($\Delta < 0$) trigger hard failure on Gate **B18**, preventing unbuildable order exports. Enablement kits are tracked as `MANDATORY_POLICY_ADDITION`.
- **Configuration-Aware Architectural Ranking (`INV-193`)**: Component-tier weighted penalties (chassis $10\times$, CPU $8\times$, memory $5\times$, storage $4\times$, network $3\times$, power $2\times$, cables $0.2\times$) prevent scalar parity substitutions. Candidate scoring operates on immutable catalog categories with match ratio strictly bounded in $[0, 1]$ via unique SKU set intersection, ensuring deterministic permutations.
- **Exact Domain Aspect Identity Verification (`INV-194`, `INV-199`)**: Gate B1 resolves canonical aspect IDs registered in `aspect_registry.js` across 7 platform domains (`server`, `san_switch`, `synergy_compute`, `archive_tape`, `storage`, `networking`, `ai_cluster`). First-word and loose prefix matches are strictly eliminated.
- **Cross-Process Mutexes & Revocation Governance (`INV-197`, `INV-198`)**: Learning ledger mutations are protected by `withFileLock` exclusive leases. `active_knowledge_router.js` filters out revoked deltas recorded in `knowledge_decisions.json`, and `notebook_query_utils.js` provides targeted RAG cache eviction (`evictCachedRagResult`, `invalidateRagCache`).

---

## 16. Capability Bounds, Constraint-Graph Closure & Extensible Architecture (INV-281 to INV-286)

- **Physical Min/Max Envelope Solver (`INV-281`)**: `scripts/lib/rules/hardware_envelope_solver.js` computes exact category `min`/`max` envelopes (OCP/PCIe ports across riser trees, CPUs, GPUs, Flex Slot `N+1` PSU bays capped via `_resolveMaxPsuBaysPerNode`, DIMMs, drive bays) from `platform_profiles.js` and declarative manifests; `compute_thermal.js` permits homogeneous cluster CPU splits only on integer socket multiples (`qty % socketsPerNode === 0`).
- **5-Level Catalog Rule IR & Buildable Constraint Graph (`INV-282`, `INV-283`)**: `catalog_rule_evaluator.js` evaluates structured IR rules (`min_max_select`, `requires`, `mutually_exclusive`, `dependency_gate`, `portal_conditional`), and `buildable_graph_solver.js` (`solveBuildableConfiguration`) enforces constraint closure across `solution_comparator.js` and `cross_vendor_transformer.js` without emitting silent `PASS` fallbacks.
- **Tiered Gemini Routing & Negation-Guarded RAG (`INV-284`)**: `scripts/config/model_routing.json` + `resolveModelForTask` route LLM calls by task complexity (`ocr_vision`, `guardrail_fast`, `reasoning_deep`, `synthesis_structured`, `adversarial_audit`); Prompt `v4` (`guardrail_prompt.js`), `extractRagClaimsWithNegationGuard` (`eval_boq_rag_stage.js`), deterministic `trusted_query_v3` cache keys, and `multi_notebook_coordinator.js` harden cloud RAG grounding.
- **Declarative Manifests, Adapter Registry & Facade Decomposition (`INV-285`, `INV-286`)**: `product_manifest_loader.js` deep-merges 17 schema-verified `scripts/config/products/*.json` manifests via `_mergeSubSection` (manifests winning over static JS, `INV-291`), `adapter_registry.js` dispatches `hpe`/`dell`/`huawei`/`cisco`/`lenovo` adapters (`isValidVendorSku`, `INV-292`), `onboard_product.js` automates catalog onboarding, and four decomposed `< 800` LOC facades (`solution_comparator.js`, `conflict_graph.js`, `resource_arbitrator.js`, `least_delta_combinator.js`) enforce `0` cycles, `0` orphans, and the 3D maintainability ratchet (`CC <= 20`, `LOC <= 80`, `Nest <= 4`; legacy ceiling `<= 30`, `INV-287`).




