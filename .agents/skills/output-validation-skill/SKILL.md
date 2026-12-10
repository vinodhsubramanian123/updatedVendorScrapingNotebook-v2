---
name: output-validation-skill
description: >-
  Use this skill to validate the completeness, correctness, and quality of any presales output (BOQ
  evaluation, RFP sizing, BOM reconciliation, Q&A answer) before presenting it to the user. Catches
  missing badges, incomplete financial totals, unresolved SKUs, and structural defects. **DO call
  for**: the 18-point acceptance check on any presales output before it is presented. **DO NOT call
  for**: producing the output (boq-eval-skill) or live portal validation
  (clic-portal-validation-skill).
---

# Output Validation & Pre-Presentation Acceptance Gate (`output-validation-skill`)

**Purpose**: After any presales pipeline execution completes, this skill enforces the deterministic **18-Point + `B19–B25` (`U1–U6`, `B1–B25`)** pre-presentation acceptance gate in [`bom_verifier.js`](../../../scripts/lib/boq/bom_verifier.js) before presenting results to the customer. This prevents incomplete, ungrounded, mathematically inconsistent, or structurally deficient outputs from reaching delivery.

---

## 🛡️ Universal Acceptance Criteria (All Tracks)

Every output, regardless of track, MUST pass these universal checks:

| # | Criterion | Validation Rule | Severity | Enforcement |
|---|-----------|----------------|----------|-------------|
| U1 | **Non-Empty Response** | Output contains ≥1 actionable recommendation, answer, or finding | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| U2 | **Server Model Identified** | Target server model/generation is explicitly stated in the output | 🟡 WARN | Programmatic (`bom_verifier.js`) |
| U3 | **No Hallucinated SKUs** | Every part number mentioned passes `isValidVendorSku()` / `isValidHpeSKU()` and exists in certified `*_Catalog.json` for the target product | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| U4 | **Timestamp & Provenance** | Output includes execution timestamp and source attribution (which catalog version, which NLM notebook) | 🟡 WARN | Programmatic (`bom_verifier.js`) |
| U5 | **Honest Uncertainty** | Any unresolvable gaps are explicitly flagged (never silently omitted or filled with guesses) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| U6 | **BOQ-scoped Conditional Discovery** | Investigate absent/conditional SKUs in exact live configuration; a catalog miss is not proof of incompatibility | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |

---

## 📋 Track-Specific Acceptance Criteria

### Track: BOQ Evaluation (`U1–U6`, `B1–B25` Acceptance Gate)

| # | Criterion | Validation Rule | Severity | Enforcement |
|---|-----------|----------------|----------|-------------|
| B1 | **Scoped Domain Aspects Evaluated** | All registered domain aspect identities verified (`INV-194`, `INV-199`): Server (7 physical), SAN Switch (4 FC checks), Synergy (6 frame/mezz checks), Storage, Networking | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B2 | **At Least 1 Ranked Solution** | Output contains at least Rank 1 (or explicit `UNBUILDABLE` determination with rationale) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B3 | **No Duplicate Ranks** | Each rank number appears at most once (sub-paths like 1A/1B are allowed) | 🟡 WARN | Programmatic (`bom_verifier.js`) |
| B4 | **Financial Table Present** | Every solution includes: SKU, Description, Qty, Unit List Price (USD), Extended Price (USD) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B5 | **Total CapEx Computed** | When `pricingComplete === true`, stated total equals the sum of Extended Prices (±$0.01 tolerance) | 🔴 BLOCK | Programmatic (`boq_core_gates.js`) |
| B6 | **Unresolved Prices Flagged** | If any SKU price could not be resolved, output states `(INCOMPLETE — N SKU(s) unresolved)` per `INV-33` | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B7 | **Dual-Brain Badges Present** | Output contains at least `[🧠 Deterministic Brain]` badge. RAG badge shows actual quality level per RAG Quality Gate | 🟡 WARN | Presales Presentation Gate |
| B8 | **No Unsolicited Services** | Rank 1 solution does NOT contain installation/startup services unless customer explicitly requested them (`INV-32`) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B9 | **FIO Tags for CTO Components** | Internal components in CTO containers have `#0D1` / `-F21` annotation in the description or notes (`INV-25`) | 🟡 WARN | Presales Presentation Gate |
| B10 | **Cluster Sizing (if multi-node)** | If tender has >1 server node, output includes: Total RU, Rack Count, Peak kW, Rail Kit coverage (`INV-29`) | 🟡 WARN | Presales Presentation Gate |
| B11 | **Delta Report Present** | Output contains "Customer Asked → We Produced" delta comparison showing additions, removals, and substitutions | 🟡 WARN | Presales Presentation Gate |
| B12 | **Mandatory Accessories Injected** | Secondary heatsink, fan kits, controller cables, and enablement kits are present where required by `INV-26` through `INV-31` | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B13 | **NotebookLM Grounding & Degraded State Gate** | Ephemeral source validation and product notebook health verified (`INV-105`/`INV-140`). Cannot claim grounded certification if degraded or unverified | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B14 | **Single-Chassis Focus** | Output addresses exactly one primary target chassis platform per evaluation unit | 🟡 WARN | Programmatic (`bom_verifier.js`) |
| B15 | **Delivery Bottleneck Feasibility** | Identifies component General Availability wave gaps and factory lead-time bottlenecks $\ge 21$ days (`INV-177`, `INV-180`) | 🟡 WARN | Programmatic (`bom_verifier.js`) |
| B16 | **Zero Unmatched Customer SKUs** | All customer SKU-like tokens affirmatively matched in catalog or cleanly resolved; unmatched SKUs block delivery (`FP-1`) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B17 | **Zero Unresolved Customer Requirements** | Descriptive tender requirements lacking physical SKU resolution trigger hard delivery block (`INV-195`) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B18 | **Tender Quantity Conservation** | Mathematical line-by-line conservation ledger; residual deficits ($\Delta < 0$) block deliverable export (`INV-192`, `INV-196`) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B19 | **Cryptographic CLIC Portal Receipt Gate** | Certified CLIC acceptance requires a current manifest-bound Tier-3 portal receipt (`INV-201`); absent receipts stay `PORTAL VALIDATION PENDING` | 🔴 BLOCK (for Tier-3 claim) | Programmatic (`bom_verifier.js`) |
| B20 | **Turnkey Racking, Rail & Cabling Gate** | When customer RFPs mandate installation/racking/cabling, rail kits and matching optical/DAC cabling MUST be verified (`INV-228`) | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B21 | **Production Lifecycle Gate** | Non-overrideable production deliverables must not rely on Obsolete/EOL/Discontinued SKUs without active replacement or explicit clearance/dual-track remark disclosure | 🔴 BLOCK | Programmatic (`bom_verifier.js`) |
| B22 | **Requirement Accounting Gate** | Hard customer constraints MUST not be omitted, violated, or dropped without an unresolved blocker (`INV-245`, `SI-02`) | 🔴 BLOCK | Programmatic (`si_policy_gates.js`) |
| B23 | **Material Claim Support & Contradiction Gate** | Material solution claims MUST carry matching Tier-1/Tier-2/Tier-3 evidence without unacknowledged contradictions (`INV-246`, `SI-03`) | 🔴 BLOCK | Programmatic (`si_policy_gates.js`) |
| B24 | **Upstream Dependency Invalidation Gate** | Stale or invalidated catalog, rule, or source dependencies block export (`INV-250`, `SI-08`) | 🔴 BLOCK | Programmatic (`si_policy_gates.js`) |
| B25 | **Composite Solution Containment Gate** | Multi-domain (`Server` + `SAN` + `Alletra`/`Tape`) and multi-cluster tenders MUST validate optics, fabric ports, rack U, and utility power containment (`INV-280`) | 🔴 BLOCK | Programmatic (`si_policy_gates.js`) |

When reviewing a server BOM with an availability alternative, verify that the comparison includes shared order lines and that the slowest known lead time improves. Check the original and replacement SKU, quantity, lead time, and equivalent or upgrade classification. Mark the full-order component estimate incomplete when any lead time is missing. Use the exact candidate's OCA evidence for a live delivery estimate and its CLIC receipt for vendor acceptance. [Delivery lead-time invariants](../../../docs/INVARIANTS.md)

> 🔒 **Cryptographic Delivery Authorization Gate (`INV-128`)**: Customer deliverables (Excel workbooks, serialized JSON, and Drive uploads) require an issued `DeliveryAuthorization` certificate. If any BLOCK criterion fails, deliverable export is strictly halted with `customerDisposition = 'DELIVERY_BLOCKED_UNBUILDABLE'`.

### Track: RFP Sizing-to-BOM

| # | Criterion | Validation Rule | Severity |
|---|-----------|----------------|----------|
| R1 | **All Detected Roles Resolved** | Every component role the customer specified has a corresponding SKU in the synthesized BOM | 🔴 BLOCK |
| R2 | **Base Chassis Present** | Synthesized BOM includes exactly 1 base chassis CTO SKU | 🔴 BLOCK |
| R3 | **Memory Symmetry** | DIMM count is a multiple of populated memory channels (16 for DL380 Gen12, 24 for 4-socket) | 🟡 WARN |
| R4 | **Power Envelope Calculated** | Total system draw computed and matched to PSU wattage tier | 🟡 WARN |
| R5 | **Piped Through 7-Aspect Engine** | Synthesized BOM was validated through the full BOQ evaluation pipeline (not just presented raw) | 🔴 BLOCK |
| R6 | **Capability Space & Architectural Branching** | When customer requests "max [component]" or open-ended capacity, engine enumerates all chassis modes (e.g. 8DW vs 10DW) and surfaces parallel ranked sub-paths (Rank 1A vs Rank 1B) with trade-offs (`INV-84`) | 🔴 BLOCK |

### Track: BOM Reconciliation

| # | Criterion | Validation Rule | Severity |
|---|-----------|----------------|----------|
| C1 | **4 Audit Dimensions Populated** | Output addresses: Direct Matches, Missing Items, Unsolicited Extras, Substitutions | 🔴 BLOCK |
| C2 | **Net CapEx Delta Calculated** | Output states the total price difference between customer request and vendor quote | 🟡 WARN |
| C3 | **Unsolicited Extras Itemized** | Any unrequested services/software are individually listed with their CapEx impact (`INV-32`) | 🔴 BLOCK |
| C4 | **7-Column Schema Compliance** | If outputting a workbook, it follows the standardized schema per `INV-37` | 🟡 WARN |

### Track: Freeform Q&A

| # | Criterion | Validation Rule | Severity |
|---|-----------|----------------|----------|
| Q1 | **Answer References Sources** | Answer cites QuickSpecs page/section, catalog category, or specific INV rule | 🟡 WARN |
| Q2 | **Part Numbers Verified** | Any SKUs mentioned in the answer exist in certified catalogs | 🔴 BLOCK |
| Q3 | **Budget Prices Included** | If answering a "what do I need?" question, include unit list prices for recommended parts | 🟡 WARN |
| Q4 | **RAG Badge Accurate** | Badge reflects actual RAG quality gate result, not auto-verified | 🟡 WARN |

### Track: Catalog Intelligence

| # | Criterion | Validation Rule | Severity |
|---|-----------|----------------|----------|
| I1 | **Price Data Sourced from History** | Prices come from `price_history.json` or `*_Catalog.json`, never fabricated (`INV-33`) | 🔴 BLOCK |
| I2 | **Date-Stamped Observations** | Each price point includes the observation date | 🟡 WARN |
| I3 | **Replacement Suggestion for Obsolete** | If queried SKU is `OB`/`EOL`, suggest a current replacement SKU with price | 🟡 WARN |

---

## ⚙️ Validation Execution Protocol

The agent MUST execute validation as the **final step** of every presales flow, BEFORE presenting the output:

### Step 1: Collect Output Artifact
- Gather the complete response text, financial tables, badges, and structured data

### Step 2: Run Universal Checks (`U1–U6`)
- If any 🔴 BLOCK criterion fails → attempt bounded deterministic self-heal (max 3 attempts); if it still fails, set `customerDisposition = 'DELIVERY_BLOCKED_UNBUILDABLE'` and HALT presentation of uncertified deliverables.

### Step 3: Run Track-Specific Checks (`B1–B25`, `R1–R6`, `C1–C4`, `Q1–Q4`, `I1–I3`)
- Apply the relevant track's criteria table
- For 🔴 BLOCK failures after self-heal: withhold customer deliverable export (`DeliveryAuthorization` denied) and emit `[⛔ OUTPUT VALIDATION FAILED: {criterion_id} — {description}]`
- For 🟡 WARN failures: present the output with inline warnings: `[⚠️ {criterion_id}: {description}]`

### Step 4: Record in Execution Trace
- Log all validation results in the `outputValidation` section of the execution trace (per `execution-trace-skill`)
- Record `allAcceptanceCriteriaMet: true/false` and list any failures

### Step 5: Present Final Output
- If all criteria pass: present deliverables with earned Tier-1/Tier-2/Tier-3 badges (`PORTAL VALIDATION PENDING` unless Tier-3 receipt is bound)
- If WARN-only failures: present with degraded badges and explicit warnings
- If BLOCK failures persist after max self-heal attempts: DO NOT present or export customer deliverables — return ONLY the blocked diagnostic summary (`customerDisposition = 'DELIVERY_BLOCKED_UNBUILDABLE'`, `[ERR_PRE_PRESENTATION_GATE_FAILED]`) listing the exact blocking deficits and remediation path (`HALT-OVS1`)

---

Read [Normative Language Standard](../../rules/normative_language.md). Every output MUST pass the `U1–U6` + `B1–B25` pre-presentation acceptance gate before presentation to the customer.

## ⛔ HALT Conditions

```
HALT-OVS1: If any BLOCK criterion fails after MAX_REMEDIATION_ATTEMPTS (3 attempts):
  emit [ERR_PRE_PRESENTATION_GATE_FAILED] and set customerDisposition = 'DELIVERY_BLOCKED_UNBUILDABLE'.
  Do NOT export delivery authorization or present uncertified outputs (INV-128).
```

---

## 🔄 Deterministic Self-Healing Sequence (Max 3 Attempts)

When a BLOCK criterion fails, the agent MUST execute up to `MAX_REMEDIATION_ATTEMPTS = 3` bounded remediation iterations in strict sequence before halting:

| Failed Criterion | Self-Heal Strategy |
|-----------------|-------------------|
| B1 (Missing Aspects) | Re-run the missing aspect checker individually |
| B4/B5 (Missing Financials) | Re-resolve prices via `getHistoricalSkuPrice()` for unresolved SKUs |
| B6 (Unresolved Prices) | Check alternative catalog directories (Gen11/Gen12 cross-reference) |
| U3 (Hallucinated SKU) | Search across all certified catalogs; if truly non-existent, remove from output |
| B2 (No Ranked Solution) | Relax constraints and attempt Rank 5 (Budget Minimized) synthesis |
| R1 (Unresolved Roles) | Query NotebookLM for the missing component category to find candidate SKUs |
| B12 (Missing Accessories) | Re-run conflict graph with expanded mandatory SKU injection |
| B13 (Grounding/Health Missing) | Verify `assertNotebookHealth()` and re-run RAG/local safety-net stage before certification |
| B25 (Composite Containment Fail) | Run `validateCompositeSolutionContainment()` and synthesize missing SAN optics/cables/power links |

---

## 📊 Validation Summary Badge

After validation completes, emit a summary badge in the output:

```
✅ [OUTPUT VALIDATION: 18/18 criteria PASSED — Full confidence]
```
or
```
⚠️ [OUTPUT VALIDATION: 16/18 criteria PASSED, 2 WARNINGS — B9: FIO tags not annotated, B11: Delta report omitted]
```
or
```
⛔ [OUTPUT VALIDATION: 15/18 criteria PASSED, 1 BLOCKED — B5: Financial total mismatch ($45,230 vs $44,890 line item sum). Self-heal attempted: re-resolved 2 SKU prices. Re-validation: PASSED]
```

---

## 🛡️ Epistemic Verification & Post-Run Integration

Before customer presentation or delivery sign-off (`INV-72` excludes `codex` and `jules` from live customer BOQ flows):
- **Epistemic Falsification Audit**: Consult [`epistemic-verification-skill`](../epistemic-verification-skill/SKILL.md) to execute deterministic Popperian falsification, negative-path counterexamples, and terminal 9-phase evidence ledger verification ([`evidence_ledger.js`](../../../scripts/lib/system/evidence_ledger.js)).
- **Requirements, Evidence, Uncertainty & Benchmark Gates**: Enforce hard requirement coverage per [`requirements-accounting-skill`](../requirements-accounting-skill/SKILL.md), independent Tier-1/Tier-2/Tier-3 lane separation and contradiction preservation per [`claim-evidence-adjudication-skill`](../claim-evidence-adjudication-skill/SKILL.md), pre-ranking qualification and null price/lead-time preservation per [`decision-uncertainty-skill`](../decision-uncertainty-skill/SKILL.md), and factual `ENGINEERING` post-analysis verification per [`solution-quality-evaluation-skill`](../solution-quality-evaluation-skill/SKILL.md).
- **Macro Lifecycle Orchestration**: Consult [`orchestrator-workflow-skill`](../orchestrator-workflow-skill/SKILL.md) to integrate validation outcomes with the continuous learning loop.


### Candidate-Bound Export Authorization (`INV-235`)

- **Strict Rank & Gate Enforcement (`exportEligibility.js`)**: `POST /api/export-boq` evaluates authorization strictly against the selected rank (`rankId`), `exportEligibility.eligible`, `customerDisposition`, and `deliveryAuthorized` computed by `dashboard/src/services/exportEligibility.js` and enforced server-side in `dashboard/routes/evaluation.cjs`.
- **Diagnostic Route Segregation**: `POST /api/export-boq` MUST reject `diagnostic: true` override flags and unknown or unauthorized rank identifiers with HTTP `403`/`400`. Diagnostic workbook exports belong exclusively on `POST /api/export-boq-diagnostic` (`DIAGNOSTIC_UNVERIFIED` / `DELIVERY_BLOCKED_*` watermarked outputs).
- **Exact Originating Candidate Binding**: Customer spreadsheets MUST be generated from the exact authorized candidate (`serverCandidate`, exact part numbers and quantities) returned for the active run and verified free of `[INTERNAL DIAGNOSTIC]` markers (`test_export_authorization_and_candidate_binding.js`, `test_dashboard_browser_e2e.js`).


### Portable deliverables (2026-09-22)

Saved Markdown deliverables use encoded report-relative links from `toReportLink`; native launchers use `toClickableFileUri`. Retain evidence beside the report. Check that every local target exists, including workbooks with spaces, Unicode, percent signs and parentheses. Cross-drive/share links need encoded file URLs and cannot be made portable without moving their targets. Native app launching on another OS is not certified by path-format checks.
