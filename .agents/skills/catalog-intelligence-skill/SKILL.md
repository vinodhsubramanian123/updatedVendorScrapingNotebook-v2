---
name: catalog-intelligence-skill
description: >-
  Explore catalog pricing history, price trends, SKU lifecycle state changes (Obsolete,
  Direct Ship, 90-Day Warning, EOL), and newly added hardware options across product generations.
  **DO call for**: Standalone SKU pricing history, price trends, obsolescence notifications (OB/EOL),
  90-day clearance discovery (audit 2026-10-20), and generational option diffs.
  **DO NOT call for**: Full BOQ evaluations (use boq-eval-skill), or competitive RFP sizing (use rfp-sizing-synthesizer).
---

# Catalog Intelligence, Price Trails & Lifecycle State Skill (`catalog-intelligence-skill`)

## 1. Scope & Lifecycle Authority
This skill guides the agent in querying, analyzing, and explaining catalog updates, pricing drift, obsolescence notifications, and generational option differences across HPE ProLiant, Synergy, Alletra, StoreEver, and Cray platforms.

- **Dual-track clearance strategy**: When a SKU is in a 90-Day EOL or Clearance state, hand off to [`presales-clearance-strategy-skill`](../presales-clearance-strategy-skill/SKILL.md) (intent `PRESALES_CLEARANCE_STRATEGY`; source: [`2026-10-20-sku-lifecycle-and-presales-clearance-strategy.md`](../../../docs/audits/2026-10-20-sku-lifecycle-and-presales-clearance-strategy.md)). This skill reports lifecycle facts only.
- **Normative Directives**: Comply with [Normative Language Standard](../../rules/normative_language.md).

---

## ⛔ HALT Conditions

```
HALT-CAT1: If target directory or `*_Catalog.json` does not exist for the queried chassis:
  emit [ERR_CATALOG_NOT_FOUND] and HALT. Scrape target catalog first.

HALT-CAT2: If queried SKU is not found across any certified catalog:
  emit [ERR_SKU_NOT_IN_CATALOG] and query NotebookLM or Local RAG. Do NOT fabricate price.
```

---

## 📈 Price Trails & Anomaly Detection

### 1. Certified Price History & Trail Deduplication (`INV-1`, `INV-33`)
- Historical prices are stored in `outputs/{Family}/{Gen}/{Model}/history/price_history.json`.
- Each SKU maintains a timestamped trail of price observations:
  - `BASELINE`: First scraped Global List Price (GPL).
  - `UNCHANGED`: Confirmed identical price on subsequent scrape date.
  - `PRICE_CHANGED`: Price increased or decreased.
  - `ANOMALY`: Isolated $\ge 10\times$ spikes quarantined to protect baseline integrity.
- **Deduplication Invariant (`INV-1`)**: Same-day reruns deduplicate by `date` only using a priority table; ghost duplicate entries are forbidden.

### 2. Resolving SKU Prices
- Always query prices via `getHistoricalSkuPrice(sku, targetDir)` from [`scripts/lib/catalog/sku_versioning.js`](../../../scripts/lib/catalog/sku_versioning.js).
- Never use hardcoded price dictionaries or fabricated mock numbers (`INV-33`).
- If a price is unavailable, flag as `(INCOMPLETE — N SKU(s) unresolved)` rather than fabricating a $0.00 total.

### 3. Price Sanity & Portfolio Backfill Protocol (`INV-94`, `INV-95`)
- **Price Sanity Guardrail (`INV-94`)**: Never accept loose regex captures or table index counters (`1`, `2`, `4`) as SKU prices. Every extracted price must derive from an explicit price/cost column header (`Price (USD)`, `Price`, `Cost (USD)`, `Cost`) or pass strict bounds checks.
- **Portfolio Price Backfill Protocol (`INV-95`)**: When a live scrape has missing prices due to localized WebLogic OCA session withholding (<50% pricing coverage), `build_catalog.js` invokes `loadPortfolioPriceBackfill()`, backfilling prices from same-generation sibling server catalogs on disk (`outputs/ProLiant/Gen11/`) for matching shared hardware (DIMMs, NICs, SSDs, controllers) while preserving all raw scraped prices.
- **Chassis Base Price Grounding**: All CTO chassis SKUs must be maintained in `scripts/config/chassis_map.json` with valid base list prices (e.g. $5,045 for DL360 Gen11 CTO chassis `P52499-B21`, `P52500-B21`, `P52501-B21`) to prevent server base prices from collapsing to $0.

### 4. Standalone Single-SKU Query Handling (Bypassing Whole-Chassis Sizing)
- When a customer inquiry references a single SKU (e.g., "Check P74700-B21", "What is the price of P83526-B21?", "Is P69727-F21 obsolete?"), this skill provides isolated catalog intelligence directly via `_handleCatalogIntelligence` in `route_query.js`.
- **Zero Full-Chassis Math**: Standalone option inquiries must never be evaluated through the 7-aspect server math engine. Inspect `price_history.json` and `*_Catalog.json` to extract current list price, historical price trail, lifecycle status (`Active`, `90-Day Warning`, `Obsolete`), category, and availability.

---


## 🛑 Lifecycle Status & Obsolete SKU Management

### 1. Delimited Lifecycle Badges (`INV-21`, `INV-62`)
- SKUs carry structured lifecycle indicators:
  - `OB`: Obsolete — component discontinued and no longer orderable.
  - `DS`: Direct Ship / Discontinued — limited factory fulfillment only.
  - `90`: 90-Day Warning — impending retirement within one fiscal quarter.
  - `EOL`: End of Life — platform or option fully retired.
- Delimiters prevent false positives: SKUs starting with "90" (e.g. `900000-B21`) are never misclassified as 90-day warnings.

### 2. Discontinued SKU Registry
- Discontinued parts are archived into `outputs/{Family}/{Gen}/{Model}/history/discontinued_skus.json`.
- The catalog diff engine (`diff_catalog.js`) reconciles hardware and services before declaring a SKU removed (`CATEGORY_MIGRATED`).

### 3. Presales Lifecycle Reasoning & Deal Lead-Time Guardrails
- **The 90-Day Obsolescence Trap**: Enterprise server deals take 60 to 180 days from RFP specification and approval to purchase order, fulfillment, and deployment.
- **Proactive Generational Upgrade**: If an option carries a 90-Day Warning (`90`) or is from an older generation nearing discontinuation (e.g. 4th Gen Intel Sapphire Rapids transitioning to 5th Gen Emerald Rapids or Xeon 6), selecting the older part poses severe deal risk. The agent MUST:
  1. Flag the impending obsolescence in the configuration analysis.
  2. Synthesize an active current-generation equivalent (e.g. Xeon 6500 series / Gen 5) in a recommended rank.
  3. Provide transparent comparative rationale (cores, frequency, wattage, list price delta).
- **Runtime Supply Issues & Dynamic Validation**: If OCA runtime validation indicates supply holds or component constraints, record the dynamic constraint into `catalog_deltas.json` and provide the next buildable alternative tier.

### 4. Dynamic WebLogic AJAX Panels & Deferred SKU Resolution (`INV-20`, `INV-82`)
- **The Deferred DOM Phenomenon**:
  - In WebLogic OCA portals, complex configuration choices (such as GPU accelerators, high-count drive cages, and captive risers) are NOT rendered in the initial page HTML.
  - WebLogic relies on server-side event dispatchers: selecting a top-level parent radio button or checkbox (e.g. *"8DW Accelerator Choice"* or *"Show More Options"*) triggers an AJAX postback that dynamically renders dependent subchoice tables (e.g., `S3U30C` NVIDIA H200 NVL, `P74700-B21` GPU power cables, `P75008-B21` 8DW enablement kit, and `P74714-B21` switchboards).
- **SKU Regex vs. DOM Absence**:
  - When an expected SKU fails to appear in a newly scraped catalog, verify whether it passed `isValidVendorSku()` / `isValidHpeSKU()`.
  - For example, `S3U30C` matches `/^[A-Z0-9]{3,8}-[A-Z0-9]{3,4}$/` or `/^[A-Z0-9]{6}$/` and is a 100% valid HPE part number. Its absence from initial scrape logs is an extraction trigger issue (un-rendered AJAX panel), NOT a regex rejection.
- **Remediation & Master Workbook Reconciliation**:
  - When dynamic options are discovered via customer tenders, partner quotes, or QuickSpecs citations, the agent MUST:
    1. Reconcile the SKU, description, category, and list price into the master 22-sheet Excel companion (`DL380a_Gen12_Master_Catalog.xlsx`) and master TSV.
    2. Add the dynamic trigger pattern to `cdp.js` / `navigate_oca.js` to ensure subsequent headless scrapes fire the necessary parent choice triggers (`jQuery(el).prop('checked', true).trigger('change')`).
    3. Update the target product generation's Google Sheet and Cloud NotebookLM RAG source.

---

## 📊 Google Sheets & NotebookLM Update Architecture: Replace vs. Delta

When synchronizing catalog data with Google Sheets for Gemini NotebookLM RAG ingestion:

| Scenario | Recommended Strategy | Technical Rationale |
| :--- | :--- | :--- |
| **Certified Master Catalog** (`All SKUs` ground truth) | **REPLACE IN PLACE** (Full Overwrite) | NotebookLM indexes document embeddings semantically. Appending duplicate SKUs from past scrapes creates conflicting rows, confusing the RAG retriever with outdated prices, obsolete part numbers, or conflicting specifications. The master catalog tab must remain a single, authoritative source of truth. |
| **Audit Trail & Change Log** (`Price Trails`, `catalog_deltas.json`) | **DELTA APPEND** (Timestamped Ledger) | Tracking pricing drift, lifecycle transitions (`Active` $\rightarrow$ `90` $\rightarrow$ `OB`), and newly learned rules requires an unbroken historical timeline. Appending timestamped records (with date-based deduplication per `INV-1` and `INV-13`) preserves complete audibility. |


## 🔄 Multi-Generation Component Mapping (Gen11 $\longleftrightarrow$ Gen12)

When migrating customer infrastructure from DL380 Gen11 to DL380 Gen12:

| Component Role | DL380 Gen11 (Intel 4th/5th Gen) | DL380 Gen12 (Intel 5th/6th Gen) | Architectural Note |
| :--- | :--- | :--- | :--- |
| **2nd CPU Heatsink** | `P48818-B21` | `P74792-B21` | Gen-specific heatsink mounting (`INV-61`) |
| **High-Perf Fan Kit**| `P48820-B21` | `P48820-B21` | Cross-generation fan form-factor |
| **Tri-Mode Controller**| `MR416i-p Gen11` (`P47777-B21`) | `MR416i-p Gen11` (`P47777-B21`) | PCIe Gen4 x16 controller |
| **Controller Cable** | `P48918-B21` / `P48832-B21` | `P76453-B21` / `P76456-B21` | Gen12 UMB x1 (`P76453-B21`) vs. 2-to-4 Y-cable (`P76456-B21`); Gen11 riser cables are `P56073-B21`/`P56074-B21` |
| **Memory DIMMs** | DDR5-4800 / DDR5-5600 | DDR5-5600 / DDR5-6400 | Gen12 supports higher transfer MT/s |
| **Power Supplies** | 800W / 1600W Flex Slot | 1000W / 1800W / 2200W Titanium | Higher TDP headroom for 350W CPUs |

---

## 💻 CLI Tools & Verification Queries

```bash
# Query historical price of a SKU
node -e "
  const { getHistoricalSkuPrice } = require('./scripts/lib/catalog/sku_versioning.js');
  console.log(getHistoricalSkuPrice('P74571-B21', 'outputs/ProLiant/Gen12/DL380_Gen12'));
"

# Run catalog diff against previous snapshot to view additions & price changes
node scripts/lib/catalog/diff_catalog.js outputs/ProLiant/Gen12/DL380_Gen12

# Sync Master Scraped Catalog Registry
npm run registry:sync
```

---

## 🌐 5. Cross-Solution Pricing, Portfolio Blind-Spot Auditing & Canonical Attribute Vectors

- **Portfolio price drifts:** Run `node scripts/evaluators/route_query.js "Last 3 price drifts for memory, CPU and GPU across catalogs" --offline --json` or use the Catalog Price Drifts preset in Presales Request. The limit applies to each requested category. Named models or generations narrow the portfolio. In the dashboard, “last 3 price drifts of above” reuses the prior pricing run’s component and catalog scope.
- [Dated snapshot comparison](../../../scripts/lib/catalog/catalog_price_drifts.js) uses exact SKU and two priced captures within a catalog to establish a change. Matching before/after prices with overlapping observation windows combine their catalog evidence. Dates mark when prices were observed. Each result retains snapshot paths and hashes. Conflicting records in the legacy price trail make the result partial and require source review.
- **Cross-Solution SKU Comparison & Variance Detection:** Use `compareSkuAcrossSolutions()`, `findCrossSolutionPriceVariances()`, and `backfillMissingPricesAndLeadTimes()` in [`scripts/lib/catalog/cross_solution_pricing.js`](../../../scripts/lib/catalog/cross_solution_pricing.js) (also exposed via `/api/cross-solution-sku-compare` and MCP `compare_sku_across_solutions`) to compare shared SKU list prices, shifted-column price rejections, lead times, and lifecycle states across all scraped solutions while preserving nullable price honesty.
- **Portfolio Blind-Spot Auditing:** Run `npm run audit:blindspots` ([`scripts/maintenance/audit_portfolio_blindspots.js`](../../../scripts/maintenance/audit_portfolio_blindspots.js)) or call `auditPortfolioBlindspots()` in [`scripts/lib/catalog/portfolio_blindspots.js`](../../../scripts/lib/catalog/portfolio_blindspots.js) to detect `$0` base variants, fragmented lifecycle strings, negative `maxQty` sentinels, shifted SKU/price rows, and lead-time coverage deficits across `classification_diagnostics.json`.
- **Canonical Attribute Vectors:** Use `extractCanonicalAttributes()` and `getCanonicalCategorySchema()` in [`scripts/lib/catalog/attribute_vectors.js`](../../../scripts/lib/catalog/attribute_vectors.js) to normalize vendor-neutral physical, software, and support attributes prior to cross-vendor BOM-to-BOM equivalence scoring.

### Evidence and replay contract

Follow [the catalog evidence contract](../../../docs/CATALOG_EVIDENCE_AND_LEARNING.md). Review both hardware and service snapshot archives and their respective price trails. Keep exact SKU suffixes (`R7R97A#AC3` distinct from `R7R97A`, `INV-265`), dated provenance, and same-day conflicts visible. Use staged and portfolio replays (`19/19` catalogs, `INV-268`) for customer query rules. Materialized `canonicalSpecs` (`INV-267`) support `Alletra 10k`, `Alletra MP B10000` (`B10100` Switchless / `B10200` Switched), `Alletra MP X10000`, `DDR<N>`, processor TDP/core bounds, and hardware-only GPU filtering.
