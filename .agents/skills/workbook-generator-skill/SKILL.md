---
name: workbook-generator-skill
description: >-
  Use this skill to generate professional Excel workbooks (.xlsx) for customer presentation, vendor
  quote reconciliation, or Partner Portal / CLIC upload. Produces standardized 7-column vendor portal
  sheets with cluster subtotals and 2-line gaps, as well as multi-sheet executive evaluation reports
  with cell formatting and formula totals. **DO call for**: producing the analytical workbook or the
  7-column Partner Portal upload sheet from an evaluated result, or formatting a customer LOM
  as the four-column VendorSolution comparison input. **DO NOT call for**: evaluating the
  configuration (boq-eval-skill).
---

# Professional Excel Workbook & Portal Upload Generator Skill (`workbook-generator-skill`)

Read [Normative Language Standard](../../rules/normative_language.md). Enforces OCA export modifier and tracking row deduplication (`INV-209`).

**Purpose**: Once a server configuration or tender is evaluated, the presales team requires physical spreadsheet deliverables: (1) an exportable **Partner Portal / CLIC Upload Workbook** that can be directly imported into HPE OCA / CLIC with zero syntax errors, and (2) a **Professional Executive Evaluation Workbook** with visual styling, currency formatting, aspect math audits, and RAG citations. This skill encapsulates all Excel generation logic using pure in-memory JavaScript (`xlsx-js-style`), guaranteeing 100% cross-platform compatibility without external binary dependencies (`INV-16`, `INV-32`, `INV-37`).

---

## VendorSolution comparison input

Use this entry point when asked to prepare a customer LOM for BOQ-to-BOM comparison in VendorSolution. It runs before reconciliation, directly on the customer workbook. The result is a single-sheet XLSX with `Qty`, `Part Number`, `Description`, and `Set` in A1:D1. Preserve item order, duplicate part lines, description text and configuration breaks. Keep the original workbook as the requirements baseline.

For the OCA Configuration **Import BOM** dialog, use the [four-column OCA upload layout](#4-standardized-4-column-multi-frame-hpe-oca-bom-upload-schema). Start at A1 and write a dense row for every part with numeric, extended `Qty` and a populated `Config Name`. An `ExcelCell.getCellType()` null warning warrants checking for cover rows, merged cells, blank separators, and repeated table headers in the submitted file.

Run [the converter](../../../scripts/lib/boq/prepare_comparison_boq.mjs) from the repository root. It uses the repo's XLSX reader and the bundled Artifact Tool for export. Set `BOQ_ARTIFACT_NODE_MODULES` to the **Node.js packages** path returned by `load_workspace_dependencies`, and use the bundled Node executable.

```powershell
& $bundledNode scripts/lib/boq/prepare_comparison_boq.mjs 'customer.xlsx' 'onyx_customer.xlsx'
```

- Keep `Qty` per set. Apply a source `Set` merge only inside its span. A leading unmerged `Set` in a labelled configuration applies up to the next blank separator, repeated header or configuration label. Preserve explicit row values and default to `Set = 1` wherever no value applies.
- Write one vertically merged `Set` cell for each multi-line configuration with a uniform multiplier. Write one cell for a single-line configuration. When a configuration contains row-level overrides, show each line's applicable `Set` so the comparison retains every quantity.
- In a LOM with named configuration banners, preserve the name above its part lines and start the shared `Set` merge at the banner. Use a trailing item/description/quantity summary to cross-check the detail configurations. Only detail rows with part numbers enter the comparison.
- Pass `--quantity-basis total` when source quantities are already extended. The converter divides each source quantity by its applicable `Set` and requires an exact whole-number result.
- Use `--sheet <name>` for a workbook with multiple tabs. Verify the reported line count and spot-check `Qty × Set` for the chassis and a high-quantity component. The converter reopens the exported XLSX and checks all four columns and configuration merges before publishing it.
- Use the source part-number field for comparison. VendorSolution can interpret a raw `Item #` sequence as the part identifier.
- **HALT-WBG3** applies to incomplete part lines, unsupported columns or invalid quantities and sets. Resolve the cited row or quantity basis before converting. A separate quote and reconciliation are required for comparison results.

---

## ⛔ HALT Conditions

```
HALT-WBG1: If candidate solution contains 0 items or unbuildable rank:
  emit [ERR_INVALID_WORKBOOK_SOURCE] and HALT generation immediately.

HALT-WBG2: If export contains duplicate 0D1/B19 companion modifier rows:
  emit [ERR_DUPLICATE_OCA_MODIFIER_ROWS] and deduplicate before serializing (INV-209).

HALT-WBG3: If source rows have incomplete part lines, unsupported columns, invalid Set/Qty arithmetic, or if Tier-3 CLIC acceptance is claimed without a manifest-bound receipt:
  emit [ERR_PORTAL_RECEIPT_OR_INPUT_INVALID] and block export or retain `PORTAL VALIDATION PENDING`.
```

---

## 🕒 When to Call This Skill (Trigger Conditions)

Activate this skill whenever:
1. **Customer Requests Spreadsheet Export**: User asks for an Excel file: *"Generate the corrected BOQ in Excel"*, *"Give me the spreadsheet for this build"*, *"Export Rank 1 to Excel"*.
2. **Vendor Portal Upload Sheet Needed**: User needs to import the configuration into HPE OCA / Partner Portal / CLIC.
3. **Multi-Cluster Tender Reconciliation Workbook**: Reconciling multi-node tenders requiring standardized 7-column headers, cluster-level subtotals, and 2-line separator gaps (`INV-37`).

---

## 📍 Where This Fits in the Presales Process

- **Execution Phase**: **Phase 6 (Deliverable Generation & Output Assembly)**.
- **Upstream Trigger**: Receives certified Rank 1 through Rank 5 solutions from [`boq-eval-skill`](../boq-eval-skill/SKILL.md) or discrepancy reports from [`bom-reconciliation-skill`](../bom-reconciliation-skill/SKILL.md).
- **Acceptance & Evidence Cross-Links**: Enforces pre-presentation approval via [`output-validation-skill`](../output-validation-skill/SKILL.md), blocks export on violated or unresolved hard clauses per [`requirements-accounting-skill`](../requirements-accounting-skill/SKILL.md), and preserves independent Tier-1/Tier-2/Tier-3 evidence states and `PORTAL VALIDATION PENDING` disclosures per [`claim-evidence-adjudication-skill`](../claim-evidence-adjudication-skill/SKILL.md) inside analytical exports without altering the 7-column Partner Portal upload layout.
- **Downstream Handoff**: Writes `.xlsx` files to `outputs/{Family}/{Gen}/{Model}/reports/` or `outputs/temp/` and provides clickable file links to the user.

---

## 📐 The Two Canonical Workbook Formats

### 1. Standardized 7-Column Partner Portal Upload Schema (`INV-32`, `INV-37`)
Required for direct automated reconciliation and CLIC import:
- **Columns**: `['Part No', 'Qty', 'Set', 'Description', 'Unit List Price (USD)', 'Extended Price (USD)', 'Portal / CLIC Status']`
- **FIO Suffixes**: Internal components carry `#0D1` / `-F21` to compile cleanly inside CTO chassis containers (`INV-25`).
- **Cluster Formatting**:
  - Each cluster starts with a clear header: `CONFIG #1: DL380 Gen12 8SFF Compute Node (16x Servers)`.
  - Every cluster ends with an explicit subtotal row: `CONFIG #1 SUBTOTAL:` with `=SUM(...)` formula.
  - Exactly **2 blank lines** separate consecutive cluster configurations.
  - Sheet concludes with a grand total row: `TENDER GRAND TOTAL (USD):`.

### 2. Multi-Sheet Professional Executive Evaluation Report
Generated via `generate_boq_xlsx.js`:
- **Sheet 1: Summary & Strategy Rationale**:
  - Target server model, chosen Strategy Rank (e.g. Rank 1: Customer Intent Preserved).
  - CapEx financial breakdown: Base BOM Cost, Injected Fix Cost, Net Estimated CapEx.
  - Full NotebookLM RAG Grounding reasoning and citations.
- **Sheet 2: Certified Hardware BOM**:
  - Base customer line items (with original prices).
  - Injected aspect fixes (highlighted in soft emerald green `#ECFDF5`).
  - Pruned troublesome parts (flagged with substitution notes).
- **Sheet 3: 7-Aspect Physical Audit Ledger**:
  - Step-by-step verification status across Compute, Memory, Storage, PCIe, Power, Networking, Support.
- **Sheet 4: Value Engineering Opportunities**:
  - Advisory CapEx/OpEx savings (CPU right-sizing, NIC bandwidth alignment, PSU efficiency).

### 3. Multi-Rank Solution Deliverable Workbook (`generateMultiRankSolutionWorkbook`)
Generated automatically on every evaluation for direct executive review and Partner Portal upload:
- **6 Standardized Sheets**:
  1. `Executive Summary & Aspects`: CapEx comparison across all 5 tiers, Dual-Brain verification badges, Grounding Tier, and 7-aspect hardware integrity pass/fail audit.
  2. `Rank 1 - Intent Preserved`: Customer intent strictly preserved with 100% buildable enablement kits injected.
  3. `Rank 2 - Performance Density`: Upgrades for compute and memory headroom.
  4. `Rank 3 - Balanced Optimal`: Sweet-spot 5-year TCO balance.
  5. `Rank 4 - Value Engineered`: Post-buildability CapEx/OpEx optimizations (up to 15% savings).
  6. `Rank 5 - Budget Minimized`: Lowest price point to achieve 100% buildable compliance.
- **12 Standardized Columns**:
  1. `Part No` (with `#0D1` / `-F21` FIO container tags for integrated components)
  2. `Per-Node Qty`
  3. `Node Multiplier` (Multi-node cluster server count)
  4. `Total Qty` (Formula: `=B{row}*C{row}` with cached value)
  5. `Description`
  6. `Component Role`
  7. `Unit Price (USD)`
  8. `Extended Price (USD)` (Formula: `=D{row}*G{row}` with cached value)
  9. `Physical Math & Rule Engine Rationale` (Deterministic technical rule justification)
  10. `Gemini NotebookLM Badge` (QuickSpecs / local RAG grounding status)
  11. `Agentic Guardrail & Evals Trace` (Audit & delta trace)
  12. `CLIC Status / Rule Trace` (`Mandatory Rule Fix`, `PORTAL VALIDATION PENDING` unless Tier-3 receipt bound, `Strategy Tier Add-on`)
- **Formula Subtotal**: `=SUM(H4:H{n})` with cached CapEx sum.
- **Companion Token-Dense CSV (`generateMultiRankSolutionCsv`)**: Flattened multi-rank representation optimized for NotebookLM ephemeral source ingestion without prompt character limits.

### 4. Standardized 4-Column Multi-Frame HPE OCA BOM Upload Schema
Required when importing multi-frame composite configurations (such as HPE Synergy 12000 solutions) directly into HPE OCA without collapsing frames or scattering loose connectivity across spurious Ad-Hoc buckets:
- **Columns (starting at `A1`, zero trailing blank rows)**: `['Product #', 'Product Description', 'Qty', 'Config Name']` with numeric `Qty` cells (`t: 'n'`) and exact HPE whitespace-padded modifier strings preserved (`0D1`, `B19`, `HU4B2A3     TE1`).
- For an explicit C2B import rejection, create the affected configuration natively or import sizer JSON. Use a separate UCID for independently uploadable configurations if a merged upload fails, and verify the final merged BOM by owner. On the tested DL380 Gen12 cacheless configuration, uploading base lines for the tertiary riser and backplane signal cable was sufficient for OCA to generate their `0D1` companions. Verify the final readback before relying on automatic companions for other options. [OCA import and readback procedure](../../../docs/CATALOG_EVIDENCE_AND_LEARNING.md#oca-import-and-readback)
- **Sequential `Config Name` Numbering**: Name frame and module containers strictly sequentially (`Synergy 12000 Frame #1..#N`, `4-port Frame Link Module #1..#N`, `Synergy 480 Gen12 #1..#N`, `50Gb Interconnect #1..#N`, `100Gb Virtual #1..#N`, `32Gb/20 4SFP+ FC #1..#N`). Never duplicate `#1` across role names (`Master 1 #1` / `Master 2 #1`) or skip indices (`#1/#3/#5`). Multi-frame Master1, Master2, and Satellite frame FIO role lines belong inside the sequential frame containers.
- **Mandatory Parent-Child Integer Divisibility (`validateOcaContainerDivisibility()` in `scripts/lib/boq/synergy_composite_evaluator.js`)**: Every non-AdHoc CTO `Config Name` compiles as one template multiplied by `parentQty`. Every non-service child row MUST satisfy `childQty % parentQty === 0` (for example, `1× 453154-B21` under `2× 876852-B21` FLM = `0.5`/unit triggers OCA ejection into extra Ad-Hoc containers, whereas `2/2 = 1.0` stays inside the FLM). Consolidate indivisible sub-items under one container or place them directly in **`Ad-Hoc #1`** without `0D1`.
- **Segregated Connectivity & Services Layout**:
  - Keep factory-integrated (`0D1`) transceivers inside parent modules when divisible (`882251-B21` up to `max 8` in `100Gb Virtual #i`).
  - Place aggregated `HU4B2A3*` 3Y Tech Care Basic lines after the last frame's hardware, anchored to each owning product class's `#1` container.
  - Consolidate 100% of loose (non-`0D1`) cables and transceivers into **`Ad-Hoc #1`** at the bottom for Excel upload so they import cleanly as one logistically separate bucket (never put post-import display names like `AdHoc - SFP + Cables` or `AdHoc - Cables + Trans` in the upload Excel sheet — OCA fails to recognize custom names as Ad-Hoc, causing compatible SKUs such as `K2Q47A`, `QK729A`, and `R6B12A` to attach inside `32Gb/20 4SFP+ FC #2` while scattering remaining cables; rename the Ad-Hoc folder in the OCA UI only after import).
- **Standalone Spares (`Ad-Hoc #1`) Single-Sheet UCID Uploads**: For standalone spares-only UCIDs, run `auditStandaloneSparesForOcaUpload()` (`scripts/lib/boq/heterogeneous_tender_modernizer.js`) and emit one worksheet per UCID with `['Product #', 'Product Description', 'Qty', 'Config Name']` and `Config Name = 'Ad-Hoc #1'`, stripping `HA113A1*` installation lines, `0D1`/`-F21` tags, standalone DDR5 memory (`91001655`/`91001659`), and steered `P40508-B21` (`91001695`, optional SAS drop-in `P49035-B21`), while flagging long-lead `S3U30C` (`322d` LT) for optional UCID split (`UCID 5158806651-01` & `UCID 5158806751-02`).

---

## 🎨 Premium Styling & Cross-Platform Invariants (`INV-16`)
- **Zero Binary Dependencies**: Pure in-memory generation via `xlsx-js-style`; no external Python, Excel CLI, or COM automation.
- **Visual Typography**:
  - Headers: Deep Navy Slate (`#0F172A`) background with crisp white bold text.
  - Fix Items: High-contrast emerald accents (`#059669`).
  - Numbers: Standard currency format (`"$"#,##0.00`).
  - Auto-fitted column widths ensuring zero truncated text cells.

---

## 💻 CLI Commands & Direct Execution

### 1. Generate Multi-Sheet Evaluation Report for a Certified BOM
```bash
node -e "
const { evaluateBOQMultiAspect } = require('./scripts/lib/boq/boq_evaluator.js');
const { generateProfessionalBOQ } = require('./scripts/lib/boq/generate_boq_xlsx.js');
const evalRes = evaluateBOQMultiAspect('tests/fixtures/test_boq_dl380_gen12.csv');
const outPath = 'outputs/temp/HPE_DL380_Gen12_Certified_BOQ.xlsx';
generateProfessionalBOQ(evalRes, outPath, 'DL380_Gen12', 1);
console.log('✅ Generated Professional BOQ Workbook:', outPath);
"
```

---

## 📋 Standardized Output Contract (What to Report)

When the workbook is generated, the agent MUST provide:
1. **Direct Clickable File Link**:
   Provide a direct markdown link to the generated workbook path, for example: [`DL380_Gen12_OCA_Catalog.xlsx`](../../../outputs/ProLiant/Gen12/DL380_Gen12/DL380_Gen12_OCA_Catalog.xlsx)
2. **Summary of Generated Sheets**:
   - `Summary & Rationale` (Executive strategy & RAG verification)
   - `Certified Hardware BOM` (Cleaned part numbers with `#0D1` tags and formula prices)
   - `7-Aspect Physical Audit` (Detailed physical math checks)
   - `Value Engineering` (Advisory deal optimizations)
3. **Portal / CLIC Status Statement (`INV-201`)**:
   Report `CLIC Verified` ONLY when a current manifest-bound Tier-3 portal receipt is present (`HALT-WBG3`); otherwise stamp `PORTAL VALIDATION PENDING` (confirming upload schema readiness only, never offline vendor acceptance).

---

## Autonomous Google Drive & ADC Authentication Lifecycle Pre-Check

*(For human Excel deliverables only — server notebooks use `"canonicalDriveEnabled": false` per `INV-132`/`INV-220`)*

Whenever a human-facing solution deliverable workbook is synchronized or shared via Google Drive:
1. **Mandatory Pre-Flight Token Health Audit (`INV-90` Gate)**:
   Every agent MUST run the pre-flight verification gate before attempting any cloud upload or generating deliverables:
   ```bash
   npm run auth:check
   # Equivalently: node scripts/services/google_sheets_service.js check-health
   ```
   This command inspects:
   - Token validity (`tokenValid: true`)
   - Scopes (`spreadsheets`, `drive`, `documents`)
   - Token age & remaining lifespan (`daysRemaining` until the 7-day weekly refresh cliff)
   - Expiration warning (`isExpiringSoon` if age $\ge 5$ days)

2. **Autonomous Zero-Touch Pre-Approval & Self-Healing Policy**:
   - The human developer has granted **100% UNCONDITIONAL PRE-AUTHORIZATION** for AI agents to execute the re-login and token refresh flows whenever a token is expired (`invalid_grant`), expiring within 48 hours, or missing.
   - AI agents **MUST NOT pause, ask questions, or wait for human confirmation** to fix expired tokens.
   - Execute autonomous self-healing:
     ```bash
     npm run auth:heal
     # Or: npm run auth:drive
     ```
   - In browser environments, the agent spins up `autonomous_oauth_flow.js` on port 8085, completes the OAuth consent via browser subagent, exchanges tokens, writes ADC atomically, and verifies health—completely hands-free.

3. **Preventing "App Blocked" Security Errors**:
   Google blocks its generic Cloud SDK client ID from requesting the restricted `https://www.googleapis.com/auth/drive` scope on external personal accounts. The client ID file MUST always be passed explicitly:
   ```bash
   npm run auth:drive
   # Executes: gcloud auth application-default login --client-id-file="~/.config/gcloud/client_secret.json" --scopes="..."
   ```

4. **Weekly Expiration Self-Healing Lifecycle**:
   - In GCP OAuth "Testing" mode, external user refresh tokens expire automatically every 7 days.
   - The pre-flight check validates `tokenValid` and `daysRemaining`. If `daysRemaining <= 1` or `tokenValid === false`, the engine proactively auto-heals and refreshes the token before final solution upload.
   - For a permanent, non-expiring token: The GCP OAuth consent screen under project `bom-assistant` must have its publishing status set to **"In production"** (under the Audience tab).

5. **Cross-Laptop Seamless Portability Guarantee**:
   - All credential paths derive dynamically from `os.homedir()` (`~/.config/gcloud/client_secret.json` and `~/.config/gcloud/application_default_credentials.json`).
   - Zero machine-specific hardcoded paths.
   - When switching laptops, running `npm run auth:drive` once (or allowing the agent to run `npm run auth:heal`) automatically establishes full zero-touch cloud capability.

6. **Autonomous Cloud Upload**:
   Once ADC is active, upload any deliverable with:
   ```bash
   node scripts/services/google_sheets_service.js upload <path-to-workbook.xlsx> "<Spreadsheet Title>"
   ```
   The service outputs the clickable Google Drive link (`https://docs.google.com/spreadsheets/d/${spreadsheetId}`) directly.


