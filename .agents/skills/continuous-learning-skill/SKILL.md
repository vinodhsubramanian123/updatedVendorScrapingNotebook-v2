---
name: continuous-learning-skill
description: >-
  Closed-loop continuous learning, evidence log reflection, and automated knowledge reachability
  verification across product generations. Guarantees that learned rules, past failures, and presales
  feedback are actively reachable and applied on subsequent runs without human repetition. **DO call
  for**: recording portal feedback, certifying learned rules and verifying learning reachability. **DO
  NOT call for**: running a BOQ evaluation (boq-eval-skill) or syncing notebooks
  (knowledge-sync-skill).
---

# Continuous Learning & Knowledge Reachability Skill (`continuous-learning-skill`)

**Purpose**: Solves the "write-only learning" anti-pattern in AI architectures. Storing rules into JSON files or NotebookLM sources is insufficient if evaluation engines cannot dynamically discover, reach, and apply those rules during runtime evaluations. This skill mandates that every learned lesson or feedback delta undergoes automated closed-loop reachability certification.

---

## 🔁 The 6-Stage Continuous Learning Lifecycle

```
[Customer Query / BOQ Run]
       │
       ▼
0. Up-Front Ambiguity Triage (Confidence < 0.95 -> ask_question -> Learned Decision)
       │
       ▼
1. Pipeline Execution & Shared State Logging (EvidenceLedger)
       │
       ▼
2. Post-Run Evidence Reflection (What was checked? What was missed?)
       │
       ▼
3. Structured Delta Extraction & Knowledge Registry Sync
       │
       ▼
4. Active Knowledge Router Discovery (Categorized into dependencies, modernizations, substitutions)
       │
       ▼
5. Automated Reachability Pre-Check & Loop Testing (Verifies next run applies rule autonomously)
```

---

## 🛠️ Core Directives for Autonomous Agents (Codex, Claude, Antigravity)

### 1. The Zero-Repetition Rule
- Human users and presales architects must **NEVER** have to repeat instructions or remind agents about previously explained domain rules (e.g. "DL380 Gen11 4th Gen Sapphire Rapids is superseded by 5th Gen Emerald Rapids + DDR5-5600 Smart FIO").
- When a feedback lesson is provided or a portal rejection is observed, the agent MUST immediately persist the rule via `recordAndCertifyLearnedRule()` in `scripts/lib/feedback/continuous_learning_verifier.js`.

### 2. The Active Reachability Contract
- Do not assume that writing to `catalog_deltas.json` is sufficient.
- The agent must verify that:
  1. The rule passes the **Generation Firewall (`INV-48`)** (e.g. Gen 11 rules are isolated to Gen 11 unless tagged `UNIVERSAL`).
  2. The rule is categorized properly by `active_knowledge_router.js`:
     - `mandatoryDependencies`: Physical enablement kits, heatsinks, cables.
     - `generationalModernizations`: CPU/memory generational upgrades.
     - `substitutions`: BTO-to-FIO replacements or discontinued part supersessions.
     - `advisories`: Mixing rules, isolation gates.
  3. The `strategy_synthesizer.js` and `least_delta_combinator.js` actively apply the rule to produce candidate ranks.

- ⛔ **Reachability Fail-Hard Gate**: If `verifyKnowledgeRuleReachability()` (`scripts/lib/feedback/continuous_learning_verifier.js`) returns `reachableCount === 0` for a product profile that has known KnowledgeDeltas recorded on disk:
  - Emit: `[ERR_KNOWLEDGE_UNREACHABLE: Learned rules exist in catalog_deltas.json but active_knowledge_router found 0 reachable rules for chassis <id>.]`
  - Action: Halt evaluation until reachability is restored via `npm run sync:knowledge` and `npm run sync:running-knowledge` or taxonomy fix. Never proceed with evaluation in a degraded state where learned rules are silently dropped.

### 3. Chronological Evidence Logging
- Capture OCA import outcome, native BOM ownership readback, and manifest-bound CLIC status independently. A case can teach a scoped storage or workbook repair before the final UCID passes. Preserve the triggering advice, exact chassis and option IDs, and the observed readback before proposing rule promotion. [OCA import and readback procedure](../../../docs/CATALOG_EVIDENCE_AND_LEARNING.md#oca-import-and-readback)
- Every production BOQ evaluation must export:
  - `outputs/history/evidence_logs/evidence_log_{traceId}.json` (machine-readable shared state across all 9 phases).
  - `outputs/history/evidence_logs/evidence_summary_{traceId}.md` (human-readable table of phases, active rules reached, and SKU audit decisions).
- When investigating why a rule did or did not apply, the agent MUST inspect the `activeRulesReached` section of the evidence log.

### 4. Ephemeral Scratchpad Isolation vs Sealed Master State (`INV-24`, `INV-128`)
- **Zero Premature Master Writes**: Candidate evaluations, exploratory tests, and draft syntheses MUST execute against in-memory state or temporary scratchpads (`os.tmpdir()`).
- Master files (`master_knowledge_registry.json`, `Catalog_Rules.json`, `notebook_sync_payload_*.md`) may **ONLY** be modified via `safeWriteJsonAtomic` after an evaluation passes the `U1–U6` + `B1–B25` Delivery Gate (`DeliveryAuthorization`) or receives explicit human approval. This prevents unverified candidate errors from permanently poisoning ground truth.

### 5. Up-Front Disambiguation to Autonomous Promotion Protocol (`INV-73`, `INV-279`)
- When a customer inquiry exhibits ambiguity (confidence $< 0.95$, multiple matching chassis, or ambiguous cluster counts):
  1. **Triage Gate**: Prompt the user with numbered, structured choices via `ask_question`.
  2. **Ingestion**: Ingest the human decision into `feedback_loop.js` (`processPortalFeedback()`) with explicit scope taxonomy and reasoning.
  3. **Loop Testing**: Automatically run a targeted regression check asserting that the previously ambiguous input now resolves with confidence $\ge 0.95$.
  4. **Autonomous Promotion**: Commit the certified rule to `master_knowledge_registry.json`. Future queries matching this pattern resolve autonomously without human prompts!

### 6. Cross-Process File Mutexes, Composite Identity & Revocation Governance (`INV-197`, `INV-198`)
- **Exclusive Process Leases (`INV-197`)**: All mutations to `catalog_deltas.json`, `quarantined_deltas.json`, and `master_knowledge_registry.json` must execute inside `withFileLock(targetPath, ...)` from `scripts/lib/system/fs_compat.js` to eliminate race conditions and corrupted writes across parallel processes.
- **Composite Semantic Deduplication**: Rule uniqueness and deduplication in `continuous_learning_verifier.js` must verify the complete tuple `(chassis, affectedSku, ruleType, conditionKey, conditionOperator, thresholdValue, selector)`. Coarse deduplication on SKU and ruleType alone is strictly prohibited.
- **Revocation Ledger Filtering (`INV-198`)**: `active_knowledge_router.js` dynamically checks `knowledge_decisions.json` and `quarantined_deltas.json`. Deltas marked `REJECTED`, `REVOKED`, or `EXPIRED` are filtered out and prevented from entering active rule sets. Rule mutations immediately evict cached RAG citations via `evictCachedRagResult()`.

---

## 📊 Standard Multi-Rank Excel Observability Architecture

All multi-rank deliverables (`*_MultiRank_Solutions.xlsx`) must feature 12 standardized columns across all individual rank sheets:
1. `Part No`
2. `Per-Node Qty`
3. `Node Multiplier`
4. `Total Qty`
5. `Description`
6. `Component Role`
7. `Unit Price (USD)`
8. `Extended Price (USD)`
9. `Physical Math & Rule Engine Rationale` (deterministic physical checks)
10. `Gemini NotebookLM Badge` (RAG source & QuickSpecs citations)
11. `Agentic Guardrail & Evals Trace` (what was checked, flagged, modernized, or pruned)
12. `CLIC Status / Rule Trace` (CLIC validation code & rule ID)

- Note on Portal Status: Column 12 (`CLIC Status / Rule Trace`) records `PORTAL VALIDATION PENDING` unless a current manifest-bound Tier-3 CLIC portal receipt (`INV-201`) confirms live acceptance. Sheet 1 (`Executive Summary & Aspects`) reflects actual Dual-Brain pass/fail counts rather than hardcoded acceptance claims.

---

## 🔗 Related Skills & Implementation Engines
- [orchestrator-workflow-skill](../orchestrator-workflow-skill/SKILL.md) — Continuous learning macro lifecycle
- [execution-trace-skill](../execution-trace-skill/SKILL.md) — 9-phase evidence ledger and trace persistence
- [boq-eval-skill](../boq-eval-skill/SKILL.md) — 7-aspect pre-flight evaluator and confidence scoring
- [least-delta-combinator-skill](../least-delta-combinator-skill/SKILL.md) — Troublesome SKU pruning and modernization
- [catalog-intelligence-skill](../catalog-intelligence-skill/SKILL.md) — Price trails and lifecycle state changes
- [workbook-generator-skill](../workbook-generator-skill/SKILL.md) — 12-column multi-rank solution deliverable generator
- [claim-evidence-adjudication-skill](../claim-evidence-adjudication-skill/SKILL.md) — Independent evidence lanes, stale-dependency boundaries, and exclusion of `UNTRUSTED_INPUT`, `MODEL_PROPOSAL`, and self-citations from promotion
- [solution-quality-evaluation-skill](../solution-quality-evaluation-skill/SKILL.md) — Held-out benchmark scoring and factual post-analysis verification


### Registry and evidence continuity (2026-09-22)

Both knowledge-sync writers must use buildMasterKnowledgeRegistry so product-scope corrections cannot be undone by a later writer. Durable learned rules belong in catalog_deltas.json, not only generated registry files. Record new owner lessons via recordAndCertifyLearnedRule and retain reachability evidence. A fresh complete vendor receipt may contribute dated product-qualified service observations to the product sync payload; a customer BOQ must not be promoted as an authoritative source.


Retain exported evidence beside the product report in its `evidence/` directory; shared history paths may be ignored by Git and must not be the only linked copy. Learn topology coverage gaps and scoped service parent/suffix evidence, not unsupported generic vendor rules.


### Multi-Observation Reinforcement Learning (`INV-224`, `INV-225`, `INV-279`)
The engine promotes verified cloud-grounded rules and reinforces cited quarantined rules across $\ge 3$ observations, tracked via `telemetry.js:recordSelfHealingEvent`. Read [Normative Language Standard](../../rules/normative_language.md).

Non-test CLI and Dashboard runs invoke [`post_run_reflection.js`](../../../scripts/lib/feedback/post_run_reflection.js) (`runPostExecutionReflection`) inside Phase 9 to inspect deterministic misses, QuickSpecs RAG discrepancies, verified counterfactual wins, and catalog gaps while rejecting untrusted Tier-0 claims (`INV-24`). Proposals are deduplicated atomically under `withFileLock` in `outputs/history/learning/instruction_improvement_queue.json`, reflected in `.agents/ACTIVE_LEARNINGS_DIGEST.md`, and promoted only via [`promote_learned_instructions.js`](../../../scripts/maintenance/promote_learned_instructions.js) (`npm run learn:promote`) with automatic rollback if skill or SI-10 quality gates fail.

Quarantine keeps a raw observation count and an evidence-backed observation count. Replaying a QuickSpecs document, citing another section of that document, or repeating a portal manifest adds to the raw count only. Automatic reinforcement requires three observations with new source identities and a confidence-only quarantine. The activation gate still checks the candidate evidence.

### Runtime Conditional Discovery
Follow [Shared Runtime Conditional Discovery Contract](../../../docs/RUNTIME_CONDITIONAL_DISCOVERY.md).

### Fresh-run verification and probe closure

Follow [the learning and replay contract](../../../docs/CATALOG_EVIDENCE_AND_LEARNING.md). Reopen the full seed set after recording. Durable scoped knowledge takes precedence over generated copies. Report retrieval separately from application and require the exact rule ID and graph effect. Close a query miss only after a hashed promoted capture resolves the original typed request.

### Studio Feedback Quarantine vs Portal Observation Isolation (`INV-288`, `INV-290`)

- **Studio Outcome Feedback (`POST /api/feedback/analyze-with-agent`)**: Feedback submitted through `InlineOutcomeFeedback.jsx` and `UserFeedbackDrawer.jsx` (`postJson()` / `requestJson()`) MUST respect `localOnly` / `OFFLINE_MODE` and route agent-analyzed rule proposals exclusively to quarantine via `quarantined_deltas.js` and `instruction_improvement_queue.json`, never calling `POST /api/feedback-submit` directly as a portal observation.
- **Portal Observations (`POST /api/feedback-submit`)**: Reserve `feedback_loop.js` (`processPortalFeedback()`) for verified HPE OCA / CLIC portal receipts (`clic-portal-validation-skill`).
- **Downstream Governance**: Cross-check with [`enterprise-dashboard-ux-skill`](../enterprise-dashboard-ux-skill/SKILL.md) and [`epistemic-verification-skill`](../epistemic-verification-skill/SKILL.md).
