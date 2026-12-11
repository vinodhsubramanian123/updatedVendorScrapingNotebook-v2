# Developer Guide

## 1. Prerequisites & Environment Setup

### System Requirements by OS
- **Linux Mint / Ubuntu**: Node.js ≥ 20.19.0 (`curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs`), Python 3.10+, Google Chrome.
- **Windows 10/11**: Node.js LTS (`winget install OpenJS.NodeJS.LTS`), Python 3.10+ (`winget install Python.Python.3.12`), Google Chrome (`C:\Program Files\Google\Chrome`).
- **macOS Monterey 12.7+ (MacBook Air Intel / Apple Silicon)**:
  - Install Homebrew: `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"`
  - Node.js: `brew install node` (or nvm)
  - Python & uv: `brew install uv` (or `pip3 install uv`)
  - Google Chrome: `brew install --cask google-chrome` (installed in `/Applications/Google Chrome.app`)
  - Playwright & CLI tools: `uv tool install notebooklm-mcp-cli` & `uv tool install "graphifyy[mcp]"`

### Initial Setup
```bash
# 1. Clone and install dependencies
git clone <repo-url>
cd updatedVendorScrapingNotebook-v2
npm install

# 2. Install Playwright Chromium binary (Required for E2E headless tests)
npx playwright install chromium

# 3. Install CLI tools via uv (or pip install notebooklm-mcp-cli graphifyy)
uv tool install notebooklm-mcp-cli
uv tool install graphifyy
```

> 💡 **Why `graphifyy` is installed cleanly as a Python wheel**: On macOS/Windows/Linux, PyPI package `graphifyy` installs both the `graphify` and `graphify-mcp` CLI binaries (using `uv tool install graphifyy`), avoiding OpenSSL compilation issues on older OSes without `libssl-dev`. Always run `npm run update:graph` in this repo after code edits to keep `graphify-out/graph.json` and skill graph links (`link_graphify.js`) synced.

### Cross-Machine Autonomous Migration (`npm run restore:env` & `npm run bundle:env`)
If you are moving this repository across machines (MacBook Air with macOS 12.7 Monterey, Windows 10/11, or Linux Mint):

1. **Before leaving your old machine**:
   ```bash
   npm run bundle:env
   ```
   This generates `~/Downloads/antigravity_migration_bundle.zip`. Upload it to your Google Drive.

2. **On your new machine**:
   Clone the repository, download `antigravity_migration_bundle.zip` into `~/Downloads` (or project root), and run:
   ```bash
   npm run restore:env
   ```
3. The restorer automatically:
   - Detects the host OS (Linux Mint, Windows NT, or macOS Darwin Intel/ARM) and user home directory.
   - Extracts the bundle cross-platform (`tar`, PowerShell `Expand-Archive`, or `unzip`).
   - Ensures `npm install` has been run if `node_modules` is missing.
   - Restores `.env` with Gemini key pools and rotation state, stripping any host-specific `PATH=` variables.
   - Restores Google Cloud ADC (`application_default_credentials.json`, `client_secret.json`) to `~/.config/gcloud/` (macOS/Linux) or `%APPDATA%\gcloud\` (Windows).
   - Restores Google NotebookLM authenticated session cookies to `~/.notebooklm-mcp-cli/auth.json`.
   - Restores persistent brain history to `outputs/history/`.
   - Generates machine-accurate `~/.gemini/config/mcp_config.json` tailored to the local host paths, checking `~/.local/bin`, `/opt/homebrew/bin`, and `/usr/local/bin`.
   - Sets up browser support (Playwright Chromium, falling back seamlessly to system Chrome on macOS Monterey).
   - Ensures Python CLI tools (`nlm`, `graphify`) are installed and ready.
   - Verifies Google Cloud ADC & Drive/Sheets token validity, alerting if refresh is needed.
   - Verifies dashboard production build (`npm run build`) compiles with 0 errors.
   - Runs `npm run guardrail:check` and outputs 8/8 certified status.

> **Chrome & CDP Port 9222**: The scraping engine (`browser_launcher.js`) automatically locates Chrome across standard macOS (`/Applications/Google Chrome.app`, `~/Applications/...`), Linux (`google-chrome`, `chromium`), and Windows (`%PROGRAMFILES%\Google\Chrome` or `%LOCALAPPDATA%\Google\Chrome`) locations and launches with `--remote-debugging-port=9222`.

```bash
# Fallback: Copy environment variables template if NOT using the migration zip bundle
cp .env.example .env
```

### Environment Variables (`.env`)
| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `3000` | Express server port for the dashboard |
| `NODE_ENV` | No | `development` | Node environment (`development` / `production`) |
| `GEMINI_API_KEY` | No | — | Google Gemini API key (or comma-separated pool of keys) for Smart FIFO Rotation, NotebookLM RAG, OCR, and Agentic Guardrail |
| `GEMINI_MODEL_NAME` | No | `gemini-3.6-flash` | Gemini model version for vision and agentic loops |
| `LOCAL_EVAL_ONLY` | No | `0` | Set to `1` to run deterministic local rule engine evaluations without cloud API latency |

> **Note**: The dashboard and evaluators run fully functional without `GEMINI_API_KEY`. The local Rule Engine (deterministic) handles all BOQ physical aspect math evaluations. API keys enable Multimodal OCR, cloud NotebookLM RAG verification, and Agentic Guardrail loops with zero-downtime auto-rotation.

---

## 2. Running the Application

### Dashboard (Recommended for Development)
```bash
# Start the full dashboard (Express backend + Vite dev server + feedback listener)
npm run dashboard

# OR start just the Express backend (serves pre-built frontend)
npm run dev
```

### Key npm Scripts
| Command | Description |
|---|---|
| `npm run dev` | Start Express backend server on configured PORT |
| `npm run dashboard` | Start Express backend, Vite frontend dev server, and feedback listener concurrently |
| `npm run build` | Build production dashboard assets via Vite |
| `npm run lint` | Run `oxlint` on dashboard source files (0-warning, 0-error gate) |
| `npm run lint:core` | Run `oxlint` across scripts and tests with 95 rules (0-warning gate) |
| `npm run lint:all` | Run `oxlint` across `scripts/`, `tests/`, and `dashboard/` (0-warning, 0-error gate) |
| `npm run lint:complexity` | Verify 3D maintainability ratchet (`CC <= 20`, `LOC <= 80`, `maxNesting <= 4`; frozen baseline, `INV-287`) |
| `npm run test:skills` | Validate all 40 skill manifests, links, npm scripts, file refs, SKUs, and normative language |
| `npm --workspace dashboard test -- --run` | Run frontend component & service Vitest suites |
| `OFFLINE_MODE=1 LOCAL_EVAL_ONLY=1 node scripts/maintenance/test_dashboard_browser_e2e.js` | Run isolated headless Playwright release gate (Orders 1–5) & write `dashboard_release_evidence.json` |
| `OFFLINE_MODE=1 LOCAL_EVAL_ONLY=1 node tests/e2e/test_dashboard_full_portfolio_e2e.js` | Run isolated offline Playwright portfolio & DL385 Gen11 topology E2E check |
| `npm test` | Run complete isolated test matrix (350 suites across Unit, Chaos, Integration, and E2E tiers, grouped into functional domains plus `--domain unclassified`) |
| `npm run test:portfolio` | Run portfolio verification audit (`verify_all.js`) across 17 active live-scraped product lines + 2 quarantined legacy stubs |
| `npm run status` | Display unified observability dashboard overview (`observability_status.js`) |
| `npm run status:sync` | Re-sync live portfolio state and generate `.agents/PORTFOLIO_STATUS.md` |
| `npm run inspect:session` | Inspect open CDP port `9222` OCA session, visible `Config Status`, and CLIC state |
| `npm run inspect:clic` | Run visual DOM/modal CLIC inspector against active WebLogic OCA tab |
| `npm run onboard:product` | Infer or update product capability manifests under `scripts/config/products/*.json` (`INV-285`, `INV-290`) |
| `npm run test:benchmarks` | Run 15-scenario BOQ evaluation benchmarks (100% recall/precision) |
| `npm run test:aspect_units` | Run 7 modular physical hardware aspect unit checkers |
| `npm run test:preprocessor` | Run BOQ preprocessor, CTO normalizer, and boundary fuzzing suites |
| `npm run test:guardrail_prompts` | Run guardrail system prompt factory and query sanitizer tests |
| `npm run test:notebook_job_diagnostics` | Run async query job manager, failure diagnosis, and drift tests |
| `npm run test:schemas` | Run Zod runtime schema validators for data contracts |
| `npm run test:knowledge_extractor` | Run RAG closed-loop knowledge extraction and deduplication tests |
| `npm run test:dl380_combinations` | Run 8 comprehensive DL380 Gen12 combination and workflow tests |
| `npm run update:graph` | Rebuild dynamic semantic dependency graph (`graphify`) |
| `npm run verify:graph` | Verify 40/40 skills connected in `graphify-out/graph.json`, 0 isolated skills, and 0 ad-hoc scripts |
| `npm run jules:prs` | Inspect open pull requests on GitHub via native REST API |
| `npm run jules:prune` | Prune merged remote feature branches from GitHub |
| `npm run jules:archive` | Audit and archive completed Jules sessions |

### Dynamic Semantic Knowledge Graph (`graphify`)
To conserve LLM tokens and eliminate brute-force file crawling, the repository maintains an automated AST dependency graph (`graphify-out/graph.json`) tracking 5,200+ nodes, 8,300+ edges, and 340+ modular communities.

#### CLI Commands
```bash
# Update the semantic graph after structural changes
npm run update:graph

# Query God nodes (highest degree centrality hotspots)
graphify god-nodes

# Display graph stats
graphify stats

# Semantic BFS query with token budget
graphify query "How does BOQ evaluation resolve power envelope conflicts?" --budget 1500
```

#### Graphify Native MCP Tools (Auto-Approved)
The MCP server `graphify-mcp` exposes 10 tools registered in `~/.gemini/antigravity-ide/mcp/graphify/`:
- `query_graph`: Natural language AST semantic search over code dependencies.
- `get_node`: Query details, docstrings, and signatures for a specific module or function.
- `get_neighbors`: Retrieve incoming and outgoing dependencies for a node.
- `get_community`: Inspect architectural modules clustered in a community.
- `god_nodes`: Identify high-risk God nodes and architectural hotspots.
- `graph_stats`: Return total node, edge, and community statistics.
- `shortest_path`: Trace dependency paths between two disparate files or classes.
- `list_prs`, `get_pr_impact`, `triage_prs`: Pull request impact and blast radius assessment.

---

## 3. Live CDP Scraping & SSO Workflow

The dashboard features an automated CDP browser launcher (`browser_launcher.js`) with saved-credential SSO (`navigate_oca.js` per `INV-89`). Initial first-time SSO / Duo setup or expired Okta sessions require interactive sign-in once into `.chrome_sso_profile`.

**The Workflow:**
1. **Launch Browser:** Click the "Launch Scraper Browser" button in the UI (or run `npm.cmd run oca:session -- "<Product>"`). The backend (`/api/launch-browser`) spawns Google Chrome bound to port `9222` using the persistent profile (`.chrome_sso_profile`).
2. **SSO & Portal Navigation:** For initial setup or expired MFA, complete Okta/Duo SSO once on `partner.hpe.com`. Subsequent runs automatically click `#oktaSignInBtn`, enter OCA via Quick Links, and recover stale WebLogic tabs via Tab 1 (`INV-89`, `INV-173` — NEVER navigate directly to `oca.ext.hpe.com` or reload active OCA tabs).
3. **Scrape:** Click "Start Scrape" (or run `npm run scrape -- "<Product>"`) once on the target OCA chassis tab.

*Note for AI Agents:* Follow `INV-89` / `INV-253` strictly: NEVER delete `.chrome_sso_profile`, NEVER `kill -9` port `9222`, and NEVER fabricate or bypass live enterprise Okta/MFA prompts.

---

## 4. Configuration Profiles
The OCA scraping engine relies on dynamic JSON profiles to dictate product-specific DOM rules without polluting core Node.js scripts.
- **Location**: `scripts/config/profiles/`
- **Fallback**: `default_profile.json` is used for any unknown product line.
- **Overrides**: Create a new profile (e.g., `proliant_gen12.json`) to adjust `scrollHeightThreshold` or map generation-specific components (e.g., `sr932i` controllers).

---

## 5. UI/UX & Coding Standards
- **Styling (Taste Skill)**: Enforce the `design-taste-frontend` rules. Use strictly Tailwind utility classes with Geist font and Emerald Green (`#01A781`) / Slate high-contrast palettes. No generic "AI slop" gradients or heavy pure-black drop shadows.
- **Accessibility**: Ensure high contrast, proper modal closures (Escape key/backdrop clicks), and no orphaned click handlers.
- **Agent Knowledge Policy (Token Optimization)**: Before attempting to read or parse codebases, AI Agents MUST consult the dynamic semantic graph by running `/graphify query "<question>"`. To dynamically explore file paths and trace dependencies, use the `graphify` skill rather than brute-force `grep` or `ls -R`.
- **React Hooks**: All hooks must be called unconditionally before any early returns. Use `useRef` for values needed inside closures without triggering re-renders.

---

## 6. Testing & Benchmarking

### Test Suite Overview
| Suite | Command | Assertions / Coverage | Description |
|---|---|---|---|
| Aspect Math | `npm run test:aspect_units` | 34 | 7 physical hardware math checkers (compute, memory, storage, pcie, power, chassis, support) |
| BOQ Benchmarks | `npm run test:benchmarks` | 15 scenarios | Comprehensive BOQ evaluation with 100% recall/precision across all real-world edge cases |
| Full Test Matrix | `npm test` | 340+ suites | Full automated regression across Unit, Chaos, Integration, and E2E tiers |
| Portfolio Audit | `npm run test:portfolio` | 17 active + 2 quarantined | Validates all active catalog outputs across families on disk against guardrails |
| Least-Delta Combinator | `node tests/unit/test_least_delta_combinator.js` | 10 tests | Validates troublesome SKU identification, cascade pruning, and dynamic catalog alternatives |
| Decision Trace Ledger | `node tests/unit/test_decision_trace_ledger.js` | 10 tests | Validates structured reasoning chain, persistence, and 4-brain attribution |
| Value Engineering | `node tests/unit/test_deal_optimizer.js` | 13 tests | Validates advisory deal optimizations (CPU, NIC, PSU, warranty) |
| QuickSpecs Reconciliation | `node tests/unit/test_quickspecs_oca_reconciliation.js` | 8 tests | Validates cross-check against live OCA and auto-generated expansion guidance |
| Presales Query Router | `node tests/unit/test_query_router.js` | 7 tests | Validates 5-track intent classification and confidence scoring |
| Conflict Graph | `node tests/integration/test_conflict_graph.js` | Per-rule DAG | Conflict graph DAG and resolution matrix validation |
| Offline Mode | `node tests/chaos/test_offline_pipeline.js` | Full fallback | Verifies graceful degradation without external APIs |
| Edge Cases | `node tests/chaos/test_edge_cases.js` | Boundary | Boundary condition, high TDP, and malformed BOM coverage |

### Adversarial Red-Teaming
Run `node scripts/evaluators/adversarial_agent.js` to execute an adversarial red-team pass. This stress-tests the evaluator with intentionally malformed or conflicting BOQs and logs results to `pipeline_telemetry.json`.

---

## 7. Project Architecture & Consolidated References

For detailed architecture documentation, see:
- [DIRECTORY_STRUCTURE.md](DIRECTORY_STRUCTURE.md) — Comprehensive canonical directory and subsystem layout
- [ARCHITECTURE_AND_DESIGN.md](ARCHITECTURE_AND_DESIGN.md) — Core architecture, Dual-Brain paradigm, Mermaid diagrams
- [WORKFLOWS_AND_LEARNINGS.md](WORKFLOWS_AND_LEARNINGS.md) — E2E pipelines, Agentic Guardrail loops, 28 comprehensive learnings
- [DATA_DICTIONARY.md](../.agents/DATA_DICTIONARY.md) — JSON schemas and data contracts

---

## 7.1 Core Backend REST API Endpoints

The Express backend (`dashboard/server.cjs`) modularly routes requests through `dashboard/routes/`:

| Method | Endpoint | Handler | Description |
|---|---|---|---|
| `POST` | `/api/evaluate-boq` | `routes/evaluation.cjs` | Canonical BOQ evaluation against 7 physical aspects and strategy matrix |
| `POST` | `/api/recompute-matrix` | `routes/evaluation.cjs` | Re-evaluates strategy matrix dynamically with RAG findings |
| `GET` | `/api/decision-traces` | `routes/evaluation.cjs` | Retrieves persisted decision traces and reasoning chains |
| `POST` | `/api/query/route` | `routes/evaluation.cjs` | Programmatically routes presales input across 5 canonical tracks |
| `POST` | `/api/query/classify` | `routes/evaluation.cjs` | Classifies query intent with confidence scoring without executing pipeline |
| `GET` | `/api/catalogs` | `routes/catalogs.cjs` | Lists all discovered catalog products and generation hierarchies |
| `POST` | `/api/reconcile-quickspecs` | `routes/catalogs.cjs` | Reconciles QuickSpecs options against live OCA catalogs and emits guidance |
| `GET` | `/api/reconcile-quickspecs/latest` | `routes/catalogs.cjs` | Retrieves latest reconciliation report and missing SKU counts |
| `POST` | `/api/verify-vendor-bom` | `routes/evaluation.cjs` | Reconciles customer tender BOMs with vendor quotes (`vendor_bom_verifier.js`) |
| `GET` | `/api/notebook/quarantined-deltas` | `routes/notebook.cjs` | Lists quarantined feedback observations awaiting review |
| `POST` | `/api/notebook/quarantined-deltas/:id/promote` | `routes/notebook.cjs` | Frictionless 1-click promotion of validated rules to catalog deltas and NLM |
| `POST` | `/api/agent/query` | `routes/agent.cjs` | 3-tier presales copilot (`DETERMINISTIC` -> `GEMINI_AGENT` -> `AGY_DEEP`) with `OFFLINE_MODE` lock & recovery SSE |
| `POST` | `/api/feedback/analyze-with-agent` | `routes/agent.cjs` | Studio feedback quarantine analysis (`quarantined_deltas.js`) separate from portal observations |
| `POST` | `/api/multi-notebook-query` | `routes/intelligence.cjs` | Cross-notebook QuickSpecs fan-out (`multi_notebook_coordinator.js`) with `MULTI_NOTEBOOK_FANOUT` telemetry |
| `POST` | `/api/scrape-e2e` | `routes/tasks.cjs` | End-to-end OCA scrape pipeline (`dashboard_scrape_pipeline.js`) with manifest & catalog cache invalidation |
| `POST` | `/api/onboard-product` | `routes/tasks.cjs` | Product capability manifest scaffolding/update preserving curated hardware bounds (`onboard_product.js`) |

---

## 8. Debugging Playbook — Known Gotchas & Diagnostic Commands


The following are the 7 invariants most likely to be accidentally broken by future changes. Use these commands to quickly verify the system is healthy after any modification to the scraping pipeline.

### DX-1: Verify Price Trail Has No Same-Day Duplicates
```bash
node -e "
const h = require('./outputs/ProLiant/Gen12/DL380_Gen12/history/price_history.json');
let bad = 0;
for (const [k, trail] of Object.entries(h)) {
  const seen = {};
  for (const t of trail) { seen[t.date] = (seen[t.date] || 0) + 1; }
  if (Object.values(seen).some(v => v > 1)) { console.log('DUPLICATE:', k, seen); bad++; }
}
console.log(bad === 0 ? '✅ No same-day duplicates' : '❌ ' + bad + ' SKUs have same-day duplicates');
"
```
**Expected**: `✅ No same-day duplicates`. If any SKU shows two entries for the same date, `appendTrailEvent` in `scripts/lib/catalog/diff_catalog.js` is deduplicating by `(date AND status)` instead of `date` only — that's INV-1 regression.

### DX-2: Verify SKU Count in Registry is Real (Not DOM Table Count)
```bash
node -e "
const fs = require('fs');
const cat = JSON.parse(fs.readFileSync('./outputs/ProLiant/Gen12/DL380_Gen12/DL380_Gen12_Catalog.json'));
console.log('catalog.json totalUniqueSKUs:', cat.metadata.totalUniqueSKUs);
const md = fs.readFileSync('./outputs/SCRAPED_CATALOGS.md', 'utf-8');
const match = md.match(/DL380_Gen12.*?\|(\d+)/);
console.log('SCRAPED_CATALOGS.md SKU count:', match ? match[1] : 'Not found');
console.log(parseInt(match?.[1]) > 200 ? '✅ Count looks real' : '❌ Count looks like DOM table count (~124)');
"
```
**Expected**: `totalUniqueSKUs` > 200. If SCRAPED_CATALOGS.md shows ~124, Step 9 of `scripts/scrapers/scrape_oca_solution.js` is passing `tables.length` instead of reading `liveCatalogJson.metadata.totalUniqueSKUs` — that's INV-2 regression.

### DX-3: Verify Stage Stepper Has minPercent/maxPercent
```bash
grep -c "minPercent" dashboard/src/components/stepper/StepStageCard.jsx
grep -c "currentStageId" dashboard/src/components/stepper/StepStageCard.jsx
```
**Expected**: Both > 0. If 0, the stage stepper has been reverted to `idx * 16` bucket math — that's INV-3 regression.

### DX-4: Verify master_knowledge_registry.json has generatedAt
```bash
node -e "
const r = require('./outputs/history/master_knowledge_registry.json');
console.log('generatedAt:', r.generatedAt);
console.log('schemaVersion:', r.schemaVersion);
console.log('productFamiliesSynced:', r.productFamiliesSynced);
console.log(r.generatedAt ? '✅ OK' : '❌ generatedAt missing — INV-4 regression');
"
```

### DX-5: Verify Step 10 Failure Propagates (Not Silent Warn)
```bash
grep -n "console.warn" scripts/scrapers/scrape_oca_solution.js | grep -i "sync_all"
grep -n "throw new Error" scripts/scrapers/scrape_oca_solution.js | grep -i "sync_all"
```
**Expected**: First grep returns 0 lines; second grep returns 1 line. If the second is 0, that's INV-5 regression.

### DX-6: Verify scrapeDate is YYYY-MM-DD (Not Full ISO)
```bash
node -e "
const fs = require('fs');
const cat = JSON.parse(fs.readFileSync('./outputs/ProLiant/Gen12/DL380_Gen12/DL380_Gen12_Catalog.json'));
const d = cat.metadata.scrapeDate;
console.log('scrapeDate:', d);
console.log(/^\d{4}-\d{2}-\d{2}$/.test(d) ? '✅ YYYY-MM-DD format' : '❌ Not YYYY-MM-DD — INV-6 regression');
const h = require('fs').readdirSync('./outputs/ProLiant/Gen12/DL380_Gen12/history');
const bad = h.filter(f => /^catalog_\d{4}-\d{2}-\d{2}T/.test(f));
console.log(bad.length === 0 ? '✅ No ISO-timestamp snapshots' : '❌ ' + bad.length + ' ISO-timestamp snapshots found (INV-6 regression)');
"
```

### DX-7: Verify outputs/history/ Has No Test Payloads
```bash
ls outputs/history/notebook_sync_payload_edge-test-* 2>/dev/null | wc -l
ls outputs/history/notebook_sync_payload_hpe-chaos-test-* 2>/dev/null | wc -l
# Both should output: 0
# If not, run cleanup:
node -e "require('./scripts/lib/sync/post_flow_sync.js').cleanTestPayloads()"
```

### Quick Full Health Check
Run all diagnostics and test suites in sequence:
```bash
npm test && npm run test:all && npm run status
```
**Expected**: All 3 pass cleanly with 100% compliance and zero warnings.
