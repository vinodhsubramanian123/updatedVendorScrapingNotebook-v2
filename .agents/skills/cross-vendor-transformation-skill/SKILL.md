---
name: cross-vendor-transformation-skill
description: >-
  Translate a competitor hardware tender into an evidence-backed HPE proposal, preserving
  source requirements and documenting parity gaps.
  **DO call for:** "Convert this Cisco UCS BOM to HPE equivalent", "Provide HPE alternative
  for this Dell PowerEdge quote", "Translate this Lenovo tender to ProLiant."
  **DO NOT call for:** general competitive questions ("what does X cost?"), Gen11 vs Gen12
  comparisons, or freeform product questions — those route via presales-query-router.
---

# Cross-Vendor Transformation & Parity Translation Engine (`cross-vendor-transformation-skill`)

## 1. Scope & Parity Invariants
This skill governs the systematic translation of competitor hardware tenders (Dell PowerEdge, Cisco UCS, Lenovo ThinkSystem, Huawei FusionServer/OceanStor, Supermicro) into verified HPE ProLiant/Synergy equivalents while preserving core customer specifications and documenting technical parity gaps (`INV-190`, `INV-243`).

- **Competitor Ingress Detection (`INV-190`)**: Competitor part numbers are candidate evaluation requirements, never ground truth. They MUST be mapped to functional equivalents in the certified HPE catalog.
- **Canonical Attribute-Vector Equivalence (`INV-243`)**: Extract canonical category attributes via `extractCanonicalAttributes()` and run `mapSourceBomToTargetCatalog()` across active target hardware and companion `*_Services.json` entries. Preserve write-endurance and interconnect parity strictly; unresolved lines remain explicit parity gaps rather than silent downgrades.
- **Fabric & Protocol Parity (`INV-216`)**: InfiniBand and RoCEv2 fabrics are distinct; high-performance compute interconnects (e.g., NVIDIA Quantum-2 IB vs. 200Gb/400Gb RoCEv2) MUST NOT be silently conflated or substituted without parity disclosure.
- **Turnkey Completeness (`INV-228`)**: Turnkey competitor proposals specifying installation mandate equivalent HPE rail kits, optical transceivers, and PDU cables (`turnkey-racking-cabling-skill`).
- **Normative Directives**: Comply with [Normative Language Standard](../../rules/normative_language.md).

---

## ⛔ HALT Conditions

```
HALT-CV1: If context.targetVendor or target chassis is not specified:
  emit [ERR_TARGET_PRODUCT_REQUIRED] and request exact target platform (e.g., 'DL380 Gen12').
  Do NOT infer a default model or assume an unverified chassis.

HALT-CV2: If source BOM rows are 0 after ingestion:
  emit [ERR_EMPTY_SOURCE_BOM] and HALT. Route to ocr-quote-ingestion-skill if input is an image or PDF.

HALT-CV3: If target chassis catalog is missing from outputs/{Family}/{Gen}/{Model}/:
  emit [ERR_CATALOG_UNAVAILABLE] and HALT. Scrape target chassis catalog first.
```

---

## 2. Execution Pipeline

1. **Source Ingestion**: Ingest the competitor quote via spreadsheet parsing or OCR. Retain original rows, units, configuration ownership, and per-node quantities.
2. **Intent Routing**: Dispatch via `scripts/evaluators/route_query.js` with explicit cross-vendor intent.
3. **Requirement Extraction**: `scripts/lib/boq/cross_vendor_transformer.js` invokes `parseCompetitorSpecification()` to extract CPU cores, clock speed, socket counts, memory capacity, drive types/RAID, GPU accelerators, and network bandwidth. Unparsed items remain visible as `unresolvedRequirements`.
4. **Target Synthesis**: Synthesize candidate HPE configurations via [`rfp-sizing-synthesizer`](../rfp-sizing-synthesizer/SKILL.md) and evaluate candidate buildability via canonical `eval_boq.js`.
5. **Physical Aspect Verification**: Audit all 7 physical aspects. Protocol mismatches (e.g., InfiniBand vs. Ethernet RoCEv2) MUST be explicitly flagged.
6. **Dual-Brain Grounding & Receipt (`INV-24`, `INV-201`)**: Verify candidate HPE parts and compatibility rules against Tier 2 QuickSpecs documentation via NotebookLM (`gemini-notebook-mcp` / `nlm-skill`, with `local_rag_search.js` offline fallback). Final deliverables remain marked `PORTAL VALIDATION PENDING` until a manifest-bound live Tier-3 CLIC verification receipt is recorded (Gate `B19`).
7. **Workbook Generation**: Format deliverables via [`workbook-generator-skill`](../workbook-generator-skill/SKILL.md) and [`boq-remarks-reconciliation-skill`](../boq-remarks-reconciliation-skill/SKILL.md) for transparent customer line-by-line reconciliation.

---

## 💻 Implementation Engine & Direct Execution

The implementation spans `scripts/lib/boq/cross_vendor_transformer.js`, `scripts/lib/boq/attribute_equivalence_mapper.js`, `scripts/lib/catalog/attribute_vectors.js`, dynamic vendor policy/adapters via `scripts/lib/adapters/adapter_registry.js` (`dell_adapter.js`, `huawei_adapter.js`, `cisco_adapter.js`, `lenovo_adapter.js`), and buildability closure via `scripts/lib/conflict/buildable_graph_solver.js`:
- `transformCompetitorQuote` transforms competitor hardware tenders into equivalent HPE ProLiant configurations.
- `mapSourceBomToTargetCatalog` performs attribute-vector BOM-to-BOM mapping without endurance or protocol downgrades (`INV-243`).
- `extractCanonicalAttributes` normalizes component specifications across CPU, RAM, storage, GPU, networking, and services.
- `parseCompetitorSpecification` extracts core specifications (CPU, RAM, storage, GPU, networking) from raw rows.
- `audit12PointPhysicalParity` audits physical parity across 12 architectural subsystems.
- `detectFabricProtocol` distinguishes InfiniBand and RoCEv2 interconnect fabrics.
- `detectArchitectureChannelWidth` calculates memory channel balance.

Presales query dispatch executes via `scripts/evaluators/route_query.js` (`executeRoutedQuery`).

---

## 3. References & Related Charters
- [`cross_vendor_transformer.js`](../../../scripts/lib/boq/cross_vendor_transformer.js) via `parseCompetitorSpecification()` and `transformCompetitorQuote()`
- [`attribute_equivalence_mapper.js`](../../../scripts/lib/boq/attribute_equivalence_mapper.js) via `mapSourceBomToTargetCatalog()`
- [`attribute_vectors.js`](../../../scripts/lib/catalog/attribute_vectors.js) via `extractCanonicalAttributes()` and `getCanonicalCategorySchema()`
- [`adapter_registry.js`](../../../scripts/lib/adapters/adapter_registry.js), [`dell_adapter.js`](../../../scripts/lib/adapters/dell_adapter.js), [`huawei_adapter.js`](../../../scripts/lib/adapters/huawei_adapter.js), [`cisco_adapter.js`](../../../scripts/lib/adapters/cisco_adapter.js), and [`lenovo_adapter.js`](../../../scripts/lib/adapters/lenovo_adapter.js)
- [`buildable_graph_solver.js`](../../../scripts/lib/conflict/buildable_graph_solver.js) (`solveBuildableConfiguration` buildability closure) and [`hardware_envelope_solver.js`](../../../scripts/lib/rules/hardware_envelope_solver.js)
- [Heterogeneous Tender Modernizer](../heterogeneous-tender-modernizer/SKILL.md)
- [RFP Sizing Synthesizer](../rfp-sizing-synthesizer/SKILL.md)
- [Master System Invariants Directory (INV-190, INV-216, INV-228, INV-243)](../../../docs/INVARIANTS.md)
