# HPE AI Studio — Master Running Knowledge & Learnings Charter

**Document Classification:** Canonical Ground-Truth Architecture & Validation Charter<br>
**Maintained By:** HPE ProLiant AI Studio Autonomous Knowledge Engine (Antigravity AI)<br>
**Last Synchronized:** 2026-12-07T07:28:28.327Z<br>
**Total Deduplicated Learned Rules:** 209<br>
**Universal Invariant Compliance:** INV-1 through INV-38 Certified<br>
**Google Drive Destination:** `shared_folder_id: 1YR0lBh-gg00amKHRxuOqp5Aea3iL5O7-`

---

## Table of Contents
1. [Executive Summary & Architectural Philosophy](#1-executive-summary--architectural-philosophy)
2. [Universal Cross-Platform Hardware Laws & Invariants](#2-universal-cross-platform-hardware-laws--invariants)
3. [Chassis-by-Chassis Deep-Dive Knowledge Matrix & Blueprints](#3-chassis-by-chassis-deep-dive-knowledge-matrix--blueprints)
   - [HPE ProLiant Compute DL380 Gen12](#31-hpe-proliant-compute-dl380-gen12)
   - [HPE ProLiant Compute DL360 Gen12](#31b-hpe-proliant-compute-dl360-gen12)
   - [HPE ProLiant Compute DL380a Gen12 (AI Accelerator Server)](#32-hpe-proliant-compute-dl380a-gen12-ai-accelerator-server)
   - [HPE ProLiant DL380 Gen11](#33-hpe-proliant-dl380-gen11)
   - [HPE ProLiant DL145 Gen11 (Edge Server)](#34-hpe-proliant-dl145-gen11-edge-server)
   - [HPE ProLiant DL580 Gen12 (Mission-Critical 4P Server)](#35-hpe-proliant-dl580-gen12-mission-critical-4p-server)
   - [HPE StoreEver MSL3040 Tape Library](#36-hpe-storeever-msl3040-tape-library)
   - [HPE Alletra Storage MP, Synergy 12000 & Cray Supercomputing](#37-hpe-alletra-storage-mp-synergy-12000--cray-supercomputing)
4. [Catalog Vendor Solution Architecture Blueprint (v6 Core & v7 Foundations)](#4-catalog-vendor-solution-architecture-blueprint-v6-core--v7-foundations)
5. [Deduplicated Learned Rule Ledger & Verification Provenance](#5-deduplicated-learned-rule-ledger--verification-provenance)

---

## 1. Executive Summary & Architectural Philosophy

The **HPE AI Studio BOQ Evaluator & Conflict Resolution Engine** maintains a dual-brain paradigm combining a deterministic local Rule Engine with an Agentic RAG guardrail grounded in live vendor configuration data.

### 1.1 Non-Destructive Continuous Learning Contract (INV-13)
- **Zero Blind Deletions**: Historical rules and domain insights are never pruned or lost when updating.
- **Composite Key Matching**: Learned rules match on `(scope, chassis, category, affectedSku, dependencySku, summary)`.
- **Bidirectional Grounding**: Any newly added notes, validation guides, or customer trial discoveries in Google NotebookLM notebooks are automatically ingested into this running document and synchronized back to Google Drive and NotebookLM.

### 1.2 Core Sourcing Paradigm: Stateless Compute vs. Local Boot
- **Stateless Compute (Bare-Minimum Budget)**: Eliminates front drive cages, RAID controllers, and Smart Storage Batteries. Boots over SAN (Fibre Channel/iSCSI) or PXE fabric, achieving minimal procurement footprint.
- **Local Boot (Operational Resilience)**: Integrates dedicated rear-facing NS204i-u hardware RAID1 boot devices, preserving front drive bays for high-density storage backplanes and Tri-Mode RAID controllers with battery protection.

---

## 2. Universal Cross-Platform Hardware Laws & Invariants

| Category | Law / Invariant | Enforcement & Technical Rationale |
| :--- | :--- | :--- |
| **Scope** | Product isolation | Resolve SKU dependencies, thermal thresholds, memory population and regional restrictions from the exact product/generation notebook and current official vendor evidence. Never generalize a product rule from this shared charter. |
| **Customer intent** | Minimum mandatory change | Preserve requested functions and quantities; explain and cite every mandatory substitution or addition. |
| **Verification** | Separate evidence stages | Distinguish local checks, cited document review and actual vendor configurator acceptance. Missing evidence remains unverified. |
| **Learning** | Governed promotion | Local inferences are proposals until independently supported. Product-specific learning remains in its product notebook. |
| **Power Redundancy** | **Zero PSU Model Mixing** | Mixing different PSU wattages, efficiencies, or part numbers in a single chassis is strictly prohibited. |
| **Storage Controllers** | **INV-26: Tri-Mode Port Channel Math** | 8-port controllers (MR408i / MR216i) address maximum 8 physical drives directly. Configurations exceeding 8 drives on a single controller require SAS Expander (`P48835-B21`) or Tri-Mode Switch (`P55806-B21`). |
| **Storage Enablement** | **Motherboard Telemetry Bridge & Battery** | Tri-Mode RAID controllers (MR416i-p) carry-over to Gen12 require Storage Controller Enablement Cables (`P48918-B21`) for sideband telemetry and 96W Smart Storage Batteries (`P01366-B21`) for write-cache protection. |
| **GPU Power & Cabling** | **INV-27: 16-Pin Auxiliary Power Envelope** | High-wattage PCIe GPUs require dedicated 16-pin (12VHPWR / CEM 5.0) power cables and mandate redundant power supplies (≥1600W/2400W) with high-performance cooling. |
| **OS Core Licensing** | **INV-28: Physical Core Multiplier** | Microsoft Windows Server (16 cores/server min) and VMware vSphere (16 cores/socket min) require base licenses plus add-on packs to equal or exceed total server cores. |
| **Facility Infrastructure**| **INV-29: Multi-Node Sizing Matrix** | Synthesizes Rack Units, 42U rack counts, facility kW load, rail kit coverage (`P52341-B21`), and 200V-240V utility power derating protection. |
| **Support Contract** | **INV-32: Split Care Pack Parenthood** | Support contracts must be split into Parent Contract SKU (`HU4B2A3` Tech Care Basic) and Child Serial Mapping SKU (`HU4B2A30C4V` for DL380 Gen12), both matching server node quantity. |
| **Cloud SaaS Gate** | **Gen12 Cloud Management Mandate** | Gen12 orders require valid management software. Standard commercial 3-Year Upfront SaaS (`R7A11AAE`, $450.00) is the optimal compliant selection; discontinued iLO Advanced standalone (`512485-B21`) is barred. |

---

## 3. Chassis-by-Chassis Deep-Dive Knowledge Matrix & Blueprints

### 3.1 HPE ProLiant Compute DL380 Gen12
- **Architecture**: 2U dual-socket enterprise server powered by Intel Xeon 6 Series (P-Cores and E-Cores) with 8-channel DDR5-6400 memory.
- **Base Models**: 8SFF NC (`P73282-B21`, lowest-cost entry), 24SFF (`P73283-B21`), 12LFF (`P73284-B21`), 8LFF (`P73285-B21`), EDSFF (`P73286-B21`).
- **The 6 Sourcing FIO Overrides & Bypasses**:
  1. **Storage Bypass**: `873763-B21` No Drive FIO Kit ($14.00) clears the unbuildable bare-chassis block and strips redundant drive cage and storage controller requirements.
  2. **ErP Lot 9 Regulatory Bypass**: `P35876-B21` CE Mark Removal FIO Kit ($1.00) disables the Lot 9 Titanium efficiency block outside the EU, enabling economical 800W Platinum PSUs (`P38995-B21`).
  3. **Thermal Tracking Bypass**: `P79558-B21` 25C Max Ambient Temp Tracking ($1.00) establishes standard baseline, clearing smart chassis errors without forcing $972 High-Performance Fan Kits (`P48820-B21`).
  4. **Localization Gate**: `P73325-B21` Localization FIO Kit ($4.00) defines regional defaults to clear baseline physical gates.
  5. **Cloud Management Gate**: `R7A11AAE` COM Standard 3-Year Upfront SaaS ($450.00) satisfies software mandate.
  6. **Cabling Optimization**: Stand-up PCIe NIC (`P51178-B21`, $485.00) slots directly into primary riser, bypassing rear OCP3 enablement cables (`P72203-B21`, $77.00).
- **Intel Xeon 6 Channel Lead Times**:
  - **Immediate Availability (Excellent)**: 6505P (12C/150W), 6507P (8C/150W), 6515P (16C/150W), 6520P (24C/210W), 6530P (32C/225W), 6710E (64C/205W), 6740E (96C/250W), 6730P (32C/250W).
  - **Standard Channel (Good)**: 6517P, 6728P, 6527P, 6731E, 6714P, 6746E, 6736P, 6724P, 6740P, 6732P, 6737P, 6745P, 6760P, 6747P, 6738P, 6767P, 6787P.
  - **Special Order (45+ Days)**: 6766E, 6748P, 6768P, 6788P.

### 3.1b HPE ProLiant Compute DL360 Gen12
- **Architecture**: 1U dual-socket rack server supporting Intel Xeon 6 P-Core / E-Core processors, DDR5-6400 RDIMM memory (including `P69728-F21` 64GB), dual rear OCP3 slots (Slot A and Slot B), and high-density front SFF / EDSFF backplanes.
- **Hybrid Base & Selector-State Drive Gating**: Hybrid 10SFF/20EDSFF CTO base `P72176-B21` keeps `storage_HotPlugSFFChoice` drives collapsed at default Qty 0; activating Stacking Backplane Kit `P72223-B21` (= 1) conditionally reveals 91 selectable SFF SATA/SAS/U.3 drives including `P40497-B21` (480GB SATA 6G RI SFF SSD, $4,411 list, 3d lead time, Discontinued `06/30/2027`).
- **Dual-OCP Slot A Storage + Slot B NIC Cabling Topology**: Switching from PCIe controller `P74775-B21` + PCIe Slot 1 cable `P72604-B21` to faster-delivery OCP Slot A controller `P58335-B21` (`MR408i-o`) mandates replacing `P72604-B21` with Rear OCP Slot A signal cable `P72600-B21` AND adding CPU1-to-Rear OCP Slot B enablement cable `P72203-B21` to preserve Slot B Ethernet OCP3 connectivity (`P26256-B21`), plus sideband telemetry cable `P48918-B21` and 96W battery `P01366-B21`. Reduces live 10-node OCA solution EDT from **73–91 days** (`5158388738-01`) to **43–54 days** (`5158389518-01`).
- **Platform Kit Defaults**: 1U High-Performance Fan Kit resolves to `P48908-B21` and High-Performance Heat Sink resolves to `P74787-B21`; installation wrapper `HA113A1` and 5Y Tech Care Essential wrapper `HU4A6A5` remain quantity-1 order headers spanning all 10 covered nodes (`HU4A6A50C4U`).
- **Live CLIC Warning Discipline**: Even with 0 errors and 0 unbuildables, live CLIC checks returned 10 warnings requiring partner/customer disposition before release (Cloud Enablement `81302926` / `R7A12AAE`, iLO Advanced `81031845` / `512485-B21`, unspecified factory RAID on mirrored SSDs, OS supply, `P79564-B21` 20C inlet tracking, and `AKM` vs `B19` suffix alignment) — keeping status `PORTAL VALIDATION PENDING`.

### 3.2 HPE ProLiant Compute DL380a Gen12 (AI Accelerator Server)
- **Architecture**: 4U specialized dual-socket platform housing front-loading accelerator bays supporting up to 10 Double-Wide (DW) or 16 Single-Wide (SW) GPUs.
- **iLO 7 Base Chassis Mandate**: Base chassis `P76706-B21` (with iLO 7) is strictly mandatory for Intel Xeon 6 P-Core processors. Base chassis `P74461-B21` (with iLO 6) blocks all P-Core processors.
- **Dual-Socket Mandate**: Motherboard architecture strictly enforces 2 CPUs. Single-socket configurations fail factory build.
- **GPU Mode Flag (Rule 81016813)**: Requires exactly 1 GPU Mode SKU. Selecting `P75002-B21` defines 4 Double-Wide captive cabling.
- **Front Riser Envelope (Rule 81016845)**: Selecting `P75002-B21` mandates Quantity: 2 of `P74685-B21` (2DW Captive Riser) to complete physical framing. This does **not** force ordering 4 GPUs.
- **GPU Auxiliary Power Optimization**: Standalone GPU 16-pin cable kit `P83526-B21` (Quantity: 1) powers 2x DW GPUs cleanly, bypassing the FIO cable trap (`P74700-B21`, which forces Qty: 2 at $228 list) and saving $195.
- **5-PSU Power Rule**: Configurations with 2 or 4 DW GPUs mandate minimum 5x 2400W Titanium PSUs (`P67252-B21`) with 5x C19 power cords (`P78384-B21`) — bays 1-2 for system board, bays 3-5 dedicated to GPUs.
- **OCPA Cable Trap**: Deselecting `P74694-B21` ($75) when using stand-up PCIe NIC (`P26262-B21`) saves budget without error.

### 3.3 HPE ProLiant DL380 Gen11
- **Architecture & Compute**: 2U dual-socket platform powered by 4th and 5th Gen Intel Xeon Scalable Processors (Sapphire Rapids / Emerald Rapids).
- **Processor Generation Memory Gating**: QuickSpecs and platform rules enforce that DDR5-4800 memory kits (`P50311-B21` / `P50312-B21`) are supported strictly with 4th Gen Intel Xeon processors. 5th Gen Intel Xeon processors strictly require DDR5-5600 memory (`P64707-B21`). Incompatible with Gen12 DDR5-6400 memory controllers.
- **Enablement Cable Naming Ambiguity Resolved**: `P48918-B21` is officially titled "HPE ProLiant DL360 Gen11 Storage Controller Enablement Cable Kit" in QuickSpecs, but is the exact mandatory cable required on DL380 Gen11 to connect write-cache battery/capacitor (`P01366-B21` / `P02377-B21`) to Tri-Mode storage controllers (`P47777-B21` / `P58335-B21`). The engine preserves this mapping and does not reject it as a DL360-only part.
- **Dynamic Pricing Baseline (INV-34)**: While unbundled active catalog scrapes showed $0.00 across 489/509 SKUs, the engine dynamically resolves Global List Prices (GPL) via `getHistoricalSkuPrice()` and `price_history.json`, preserving commercial truth.
- **Obsolete Badge & Description Sanitization (INV-35)**: Vendor description concatenations (e.g. `Product is obsolete: P74218-B21...`) are stripped via regex, isolating obsolete components cleanly into the Discontinued SKU registry.
- **EU ErP Lot 9 & Platinum PSUs**: Dual-socket high TDP configurations mandate 96% Titanium power supplies (`P44712-B21` / `P03178-B21`). When deploying 94% Platinum PSUs (`P38997-B21` / `P38995-B21`) globally/non-EU, the `P35876-B21` CE Mark Removal Kit must be selected.
- **Thermal & Environmental Redlines**: High-Performance Heatsink `P48818-B21` mandated for CPU TDP > 150W; High-Performance Fan Kit `P48820-B21` mandated for CPU TDP > 205W, all 2P dual-processor builds, and 100Gb/400Gb NICs at 25°C ambient.

### 3.4 HPE ProLiant DL145 Gen11 (Edge Server)
- **Architecture**: 1U compact edge server powered exclusively by single-socket AMD EPYC 8004 Series processors (`P69258-B21` through `P69263-B21`, 8C to 64C, 80W-200W).
- **CTO Memory Suffix Translation**: Base CTO chassis `P71964-B21` rejects standalone BTO memory `P503xx-B21` (triggering Rule 81212137 CLIC blocks). The engine translates to Factory-Integrated Option (FIO) `P503xx-F21` automatically.
- **5 Verified Hardware Co-Dependencies**:
  1. **PCIe Riser Mandate**: Selecting Slot 1 FHFL Riser (`P71991-B21`) strictly requires Slot 2 FHFL Riser (`P71989-B21`).
  2. **Fan Kit Mandate**: Selecting 4EDSFF Drive Cage (`P71985-B21`) or 6EDSFF Cable Kit (`P71981-B21`) strictly mandates Quantity: 4 of 2U Performance Fan Kit (`P72581-B21`).
  3. **Boot Device Enablement**: Selecting NS204i-u boot device (`P48183-B21` / `P81160-B21`) strictly mandates NS204i-u Enablement Kit (`P71992-B21`).
  4. **Storage Controller Enablement**: Selecting MR408i-o controller (`P58335-B21`) strictly requires 4EDSFF controller cable kit (`P72002-B21`) and Smart Storage capacitor (`P65038-B21`).
  5. **GPU Accelerator Enablement**: Double-wide GPUs (L40S `S2L70C`, RTX Pro 4500 `S6W30C`) strictly require 1U Heatsink Kit (`P72580-B21`), GPU Cable Kit (`P71995-B21`), and GPU Air Baffle Kit (`P73002-B21`).
- **Support Contract Structure**: Parent contract `HU4B3A3` ($0.00 wrapper line at Qty: 1) and child hardware service `HU4B3A3011M` (matches total server node quantity).
- **Slot Capacity & Saturation**: Exactly 3 PCIe slots + 1 OCP slot; validates against over-subscription.
- **vSAN ReadyNode ESA**: Tracking SKU `P63226-B21` mandates direct-attached NVMe storage and prohibits hardware RAID controllers (`P58335-B21`).

### 3.5 HPE ProLiant DL580 Gen12 (Mission-Critical 4P Server)
- **Architecture**: 4U enterprise mission-critical scale-up platform supporting 4 Intel Xeon 6 Scalable processors (`P74508-B21`, `P74509-B21`, `P73835-B21`, `P73838-B21`, up to 86C/350W per socket) connected via UPI cross-fabric links.
- **Power Grid Redundancy**: Quad-power supply redundant grid (N+N or N+2 redundancy) with mandatory high-line 200V-240V AC feeds. Raw catalog table notes stating "max 2" apply to single electrical zones; production 4P configurations require 4 PSUs.
- **CPU & Riser Exclusivity**: 4P Mezzanine Enablement Kit (`P80445-B21`) is mutually exclusive with UPI 2P Cable Kit (`P80383-B21`) and 2P Air Baffle Kit (`P80441-B21`).
- **Memory Riser Scaling**: Supports up to 64 physical DIMM slots across 4 memory riser boards. Mandates symmetrical 8-channel interleaving and prohibits mixing RDIMM capacities (`P69728-F21` 64GB, `P69729-F21` 96GB, `P69730-F21` 128GB, `P73447-F21` 256GB 3DS).
- **Storage Cabling & Gen5 Controllers**:
  - Direct-attach backplane cable kits: `P80384-B21` (2P 8SFF), `P80396-B21` (4P 8SFF), `P80397-B21` (4P 16SFF).
  - Tri-Mode backplane cable kits: `P80387-B21` (2P/4P 8SFF Tri-Mode), `P80411-B21` (4P 24EDSFF Tri-Mode), `P80749-B21` (4P 32SFF Tri-Mode 32i).
  - Gen5 SPDM controller `P75697-B21` (MR932i-p x32 Lanes) and MR416 data retention cable `P80426-B21`.
- **Cloud Management SaaS Gate**: Mandates `R7A11AAE` (Compute Ops Management 3-Year Upfront SaaS, $450.00); standalone iLO Advanced (`BD505A`, `512485-B21`) is barred.

### 3.6 HPE StoreEver MSL3040 Tape Library
- **Architecture**: 3U modular tape automation system scaling from 32 slots (base module `Q2R41A`) up to 280 slots across 15 expansion modules (`Q6Q63A`).
- **Drive Line Items & Connectors**: Half-height LTO-9 SAS drive (`R6Q75A`), LTO-8 SAS (`Q6Q68A`), LTO-9 FC (`R6Q76A`), and LTO-8 FC (`Q6Q69A`).
- **Power Redundancy**: Base module includes 1 internal power supply; redundant operation or >2 drive modules requires Upgrade Power Supply Kit `Q6Q64A`.
- **Host-to-Drive Interconnect**:
  - SAS: External Mini-SAS HD (SFF-8644) to Mini-SAS (SFF-8088) cables (`716191-B21` 2m, `716193-B21` 4m) or 4-lane fanout cables (`K2R10A` / `P35176-B21`) to connect external host HBAs (e.g. `804398-B21` E208e-p or `P95072-B21` E208e-p Gen12).
  - Fibre Channel: Premier Flex LC-LC OM4 cables (`QK732A` 1m to `QK737A` 50m) and 8Gb/16Gb FC transceivers (`AJ716B`).
- **CTO Base SKU Clarification**: Base CTO Chassis SKU is `Q2R41A` (HPE StoreEver MSL3040 Base Module CTO Chassis).
- **Encryption**: MSL Tape Library Encryption Kit (`AM495A`) provides library-managed hardware encryption.

### 3.7 HPE Alletra Storage MP, Synergy 12000 & Cray Supercomputing
- **Alletra Storage MP (Disaggregated Array Architecture)**:
  - **Internal Configurator SKUs**: `581817-B21` (Configurator Defined Build Instruction Option), `ZU715A` (Virtual Rack Service), `AC114A` (Medium Logistic Service), and factory `#B01` cable rack-sequencing instruction.
  - **Disaggregated Tree Parentage**: Virtual Rack (`ZU715A`) -> Base Config (`S1R06A`) -> Chassis Enclosures (`R7C75A`) -> Controller Nodes (`R7D03A`) -> Host HBAs (`S2S64A` 32Gb FC / `R7C82A` 10/25GbE) -> SFPs/Transceivers (`S3N85A` FC / `Q2P65A` SFP+) -> NVMe Expansion Shelves (`S1J10A`) -> SSDs (`R9H68A` 7.68TB Self-Encrypting FIPS NVMe).
  - **Backend Cabling Math (Rule 81129529)**:
    - Performance Optimized (1-8 JBOFs): `(4 * controllerNodes) + (4 * expansionShelves)`.
    - Capacity Optimized (9-16 JBOFs / ArcusOS 10.4.0+): `(4 * controllerNodes) + (2 * expansionShelves)`.
  - **HBA Transceiver Port Saturation (Rule 81128935)**: Hard block requiring Min: 2 / Max: 4 transceivers per HBA (zero empty host ports).
  - **License Synchronization**: ArcusOS LTUs (`S3Q02A`) and Cloud SaaS (`S3Q02AAE`) must match in term (3, 4, or 5 years) and raw TB capacity.
- **Synergy 12000 Frame & VC 100Gb F32 Module**:
  - **Fan Kit Mandate**: 10x High-Capacity Fan Kit (`P51175-B21`) mandatory for Gen11/Gen12 compute modules in Frame `P51174-B21`.
  - **Dual Slot PSU Adapter**: `P44074-B21` required for 1800W-2200W Flex Slot Titanium PSUs (`P44712-B21`), installed in pairs.
  - **Mezzanine to Interconnect Bay Mapping**: Mezz 1 -> Bays 1 & 4; Mezz 2 -> Bays 2 & 5; Mezz 3 -> Bays 3 & 6.
  - **100Gb VC Module `867796-B21` Transceiver Breakout**: Supports 100GbE, 4x25GbE, or 4x32GbFC via QSFP28 transceiver `882251-B21`.
- **Cray GX5000 Rack**: Liquid-cooled high-density exascale supercomputing infrastructure.

---

## 4. Catalog Vendor Solution Architecture Blueprint (v6 Core & v7 Foundations)

The Catalog Vendor Solution provides modular, AI-assisted catalog ingestion, normalization, indexing, and comparison:
- **Core Pipeline**: Ingest → Normalize → Semantic → Assemble → Index → Search → Catalog Comparison → Explain → Promotion.
- **Typed IPC Contracts**: Governed by strict Zod schemas (`CATALOG_INGEST`, `CATALOG_ASSEMBLE`, `CATALOG_INDEX`, `CATALOG_SEARCH`, `CATALOG_COMPARE`).
- **Hybrid Search Engine**: Query-aware blending: `score = α * BM25F + β * cosine_similarity`, dynamically adjusting weights based on SKU-like vs descriptive query features.
- **Human-in-the-Loop Rule Mining**: Captures validation alerts and API signals during harvest flows, proposing candidate rules for analyst review.
- **Streaming UX Envelopes**: Consistent `UxEnvelope<T>` state streaming (`pending`, `running`, `partial`, `success`, `error`) with progress reporting and cache provenance.

---

## 5. Deduplicated Learned Rule Ledger & Verification Provenance

Total verified rules indexed in this build: **209**.

| Scope | Target Chassis | Category | Affected SKU | Dependency SKU | Rule Summary / Validation Directive | Verifications |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| 🌐 UNIVERSAL | `GLOBAL` | `ERROR_DIAGNOSTIC_ATTRIBUTION` | `SOLUTION_TREE_ITEM_0100_01` | `—` | When Rule 81039677 occurs on multi-icon tenders, trace errors to individual child icon containers instead of modifying t | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `ICON_SUPPORT_ISOLATION` | `HU4B2A3` | `—` | Configure support services independently per icon container. Never broadcast support attributes across diverse product f | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `SESSION_RECOVERY_PROTOCOL` | `HU4B2A3` | `—` | Historical service-selector workaround only: in an authenticated working OCA configuration with contradictory service se | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_SMART_CHOICE_CTO_VALIDATION_STEPS` | `null` | `—` | HPE Smart Choice (xxxxxx-xx5) and regional BTO SKUs are pre-configured distributor builds, NOT CTO (-B21) configurables: | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_CLIC_GLOBAL_AND_SEVERITY_TRIAGE` | `null` | `—` | For any full HPE solution in OCA: (1) Run CLIC Check at the Global Solution Level (top breadcrumb #eo_nav_li_0) rather t | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_CLOSENESS_LIFECYCLE_AND_LEADTIME` | `null` | `—` | Strategy synthesis and least-delta replacement (INV-237): (1) Filter out DISCONTINUED / OBSOLETE SKUs across both hardwa | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_CATEGORY_DEPENDENCY_AND_ESCALATION` | `null` | `—` | SKU category prerequisite intelligence & runtime escalation (INV-238): (1) Drive Cage / Backplane topology — NOT bare dr | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_ATTRIBUTE_DELTAS_AND_SYNC_RECEIPTS` | `null` | `—` | End-to-end catalog diff & sync confirmation protocol (INV-239): (1) Preserve Attribute Deltas ("field: oldValue -> newVa | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_MULTIVENDOR_PORTAL_AND_CDP_GUARD` | `null` | `—` | Multi-vendor portal, domain rules & CDP readiness protocol (INV-240): (1) Use registerCustomVendorPortalPolicy, register | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_CDP_FATAL_EVAL_AND_RETRY_GUARD` | `null` | `—` | CDP polling helpers must classify SyntaxError and ReferenceError exceptions as immediate fatal errors instead of retryin | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_SELECTOR_STATE_BACKPLANE_DISCOVERY` | `null` | `—` | Runtime discovery plans must forward exact selector trigger SKUs into bounded inactive backplane selector probes when ho | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_PARSER_PRICE_AND_HEADER_OWNERSHIP` | `null` | `—` | Workbook parsers must enforce strict header precedence so Extended List Price columns never overwrite Unit Price values, | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_RECONCILIATION_UNSPLIT_AND_SERVICES_LOOKUP` | `null` | `—` | Two-baseline BOM reconciliation must resolve unsplit customer baseline items directly from parsed workbook lines scaled  | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_TOPOLOGY_CATEGORY_AND_CABLE_ENFORCEMENT` | `null` | `—` | Physical validation must distinguish backplane-to-controller storage signal cables, CPU-to-slot OCP enablement cables, a | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_FAST_SHIP_TOPOLOGY_AND_CLIC_CARRYFORWARD` | `null` | `—` | Fast-ship candidate synthesis must resolve coupled cabling and enablement paths and pass full multi-aspect physical reva | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_BLINDSPOT_SUPPORT_PARITY_AND_MULTIVENDOR_BOM` | `null` | `—` | Universal portfolio intelligence, support governance & multi-vendor attribute mapping rules (INV-242, INV-243): (1) Inde | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_OCA_UPLOAD_CONFIG_CONTAINER_CONTRACT` | `null` | `—` | 4-column HPE OCA BOM upload workbooks (Product #, Product Description, Qty, Config Name starting at A1 with zero trailin | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `WORKFLOW_ADHOC_SPARES_UPLOAD_AND_CLIC_91001655` | `null` | `—` | For standalone spares-only UCIDs: (1) Export one single-sheet 4-column workbook per UCID (Product #, Product Description | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `SUPPORT_POLICY` | `undefined` | `—` | Preserve explicit customer support term and tier in the closest rank; use 3-year Tech Care Basic only when unspecified o | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `ICON_SUPPORT_ISOLATION` | `undefined` | `—` | Select Services from Components for the owning icon, edit its dropdowns, and leave both apply-to-all icons and apply-to- | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `SESSION_RECOVERY_PROTOCOL` | `undefined` | `—` | When OCA says it encountered a problem, restart from Partner Portal refresh/login and open One Config Advanced through Q | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `CUSTOMER_INTENT_POLICY` | `undefined` | `—` | Closest rank preserves customer requirements and makes only necessary compatibility/buildability changes. Budget alterna | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `COMPONENT_DOMAIN_ROUTING` | `undefined` | `—` | Route by component role and exact product, never vendor or family alone. Synergy compute, fabric and frame use separate  | 1x |
| 🌐 UNIVERSAL | `GLOBAL` | `GUARDRAIL_RECOVERY_POLICY` | `undefined` | `—` | Gemini guardrail API sends must retain systemInstruction and function declarations when overriding SDK send config. Enfo | 1x |
| 📦 CHASSIS | `Alletra_Storage_System` | `STORAGE_CHASSIS_SPECIFIC` | `R0Q37A` | `—` | HPE Alletra Storage MP B10000 base storage controller chassis is R0Q37A (HPE Alletra MP Dual-Node Storage Controller Bas | 1x |
| 📦 CHASSIS | `Alletra_Storage_System` | `STORAGE_DOMAIN_FIREWALL` | `R0Q37A` | `—` | Storage domain separation (INV-194): Alletra storage controller bays, expansion JBOFs, FC/iSCSI target adapters, and sto | 1x |
| 📦 CHASSIS | `Alletra_Storage_System` | `NOTEBOOK_PURITY_GOVERNANCE` | `undefined` | `—` | Per Invariant INV-24, customer BOQ spreadsheets and unverified tender documents (including Latest Alletra Requirement BO | 1x |
| 📦 CHASSIS | `GLOBAL` | `ENVIRONMENT_HEALING_PROTOCOL` | `NLM_MCP_AUTH` | `—` | Headless Chrome instances (--headless=new) spawned during background pre-flights can become orphaned zombies on port 922 | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `STORAGE_COLLISION` | `P74710-B21` | `—` | DL380a prohibits mixing 4SFF cage P74710-B21 and 4EDSFF cage P74712-B21. | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `PROCESSOR_POPULATION` | `P76706-B21` | `—` | DL380a Gen12 requires two identical processor models; single-processor and mixed-processor configurations are unsupporte | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `POWER_REDUNDANCY` | `P76706-B21` | `—` | Requires a minimum of five power supplies for 2DW/4DW GPU configurations (up to eight for N+N grid redundancy or pre-pop | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `LIVE_QUOTE_RECONCILIATION` | `HU4B2A30C4W` | `—` | Pointnext support on 8-GPU H200 DL380a scales to accelerator tier ($11,306), install scales to 4U GPU tier ($507), NVLin | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `SOFTWARE_OPTIONALITY` | `S1A05A` | `—` | Cloud Management FIO Enablement (S1A05A) and Compute Ops Management SaaS (R7A11AAE) are strictly optional services/licen | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `STORAGE_OVERRIDE` | `873763-B21` | `—` | When 873763-B21 is present, bypass physical drive cage, storage controller, and battery minimums. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `LOCALIZATION_GATE` | `P73282-B21` | `P73325-B21` | If Gen12 CTO base chassis is selected, P73325-B21 is mandatory for portal buildability. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `MANAGEMENT_LICENSING` | `P73282-B21` | `R7A11AAE` | Gen12 requires exactly 1 management SaaS license (R7A11AAE). Remove redundant BD505A when R7A11AAE is selected. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `POWER_BYPASS` | `P38995-B21` | `P35876-B21` | If Platinum PSUs are selected on Gen12, P35876-B21 clears EU Lot 9 CE prompts. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `THERMAL_TRACKING` | `P73282-B21` | `P79558-B21` | P79558-B21 tracks 25C ambient baseline for Gen12 chassis. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `COOLING_MANDATE` | `P74507-B21` | `P48820-B21` | CPUs > 185W TDP mandate High-Performance Fan Kit P48820-B21 and High-Performance Heatsink P74792-B21. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY` | `HU4B2A30C4V` | `P73282-B21` | Every HPE ProLiant DL380 Gen12 server (P73282-B21) requires a hardware maintenance support contract. Common customer err | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `MEMORY_POPULATION_CONSTRAINT` | `P52534-B21` | `MEMORY_KIT_MIN1_MAX16` | When ordering P52534-B21 (DL380 Gen11 8SFF NC CTO), minimum 1 and maximum 16 memory DIMMs must be ordered per processor. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `SUPPLY_CONSTRAINT_FIO_SUBSTITUTION` | `P64707-B21` | `P64707-F21` | Standalone SKU P64707-B21 constrained; must substitute factory-integrated P64707-F21 for CTO factory build. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `OPERATING_SYSTEM_ADVISORY` | `P52534-B21` | `—` | Advisory: Selection of an Operating System is recommended for factory deployment. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `MANAGEMENT_UTILITY_COMPATIBILITY` | `P58335-B21` | `P58335-B21` | When ordering MegaRAID controller P58335-B21, MegaRAID Tools cannot be used to configure legacy SmartRAID arrays. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `PHYSICAL_ATTACH_REQUIREMENT` | `P48832-B21` | `P48814-B21` | If P48832-B21 (Tri-Mode Splitter Cable) is selected, P48814-B21 (8SFF U.3 Premium Cage) is mandatory. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `PHYSICAL_POWER_ENABLEMENT` | `P02377-B21` | `P48918-B21` | If P02377-B21 / P01366-B21 (Capacitor/Battery) is selected, P48918-B21 (Storage Controller Enablement Cable Kit) is mand | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `MUTUAL_EXCLUSION` | `P51911-B21` | `—` | HPE CLIC Rule 81355854: P51911-B21 (CPU1 to OCP2 x8) and P48830-B21 (CPU2 to OCP2 x8) are mutually exclusive and cannot  | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `RISER_SLOT_ENABLEMENT` | `P48803-B21` | `P56073-B21` | When 5+ PCIe cards are installed, P56073-B21 Primary Cable Kit is mandatory for Primary Riser Slot 1. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `REGULATORY_ENABLEMENT` | `P38997-B21` | `P35876-B21` | When ordering Platinum PSUs (P38997-B21) on high-draw dual-socket configurations, P35876-B21 (CE Mark Removal Kit) is re | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `DEPENDENCY_CHAIN` | `P02377-B21` | `P48918-B21` | P02377-B21` or `P01366-B21` **mandates the inclusion of `P48918-B21 | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `DEPENDENCY_CHAIN` | `P58335-B21` | `P48918-B21` | P58335-B21`)** with the **Smart Storage Hybrid Capacitor (`P02377-B21`)** strictly requires `P48918-B21 | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `STORAGE_CACHE_CABLE_DEPENDENCY` | `P58335-B21` | `P48918-B21` | Selecting storage controller P58335-B21 write-cache backup requires enablement cable P48918-B21. | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `WORKFLOW_SMART_CHOICE_OBSERVATION` | `P71674-425` | `—` | P71674-425 (EMEA DL380 Gen11 Smart Choice 4510 12c 1P 64GB-R 8SFF MR408i-o 2x960GB SSD 2x1000W PS) is absent from DL380_ | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `WORKFLOW_NLM_SYNC_RESILIENCE_ADVISORY` | `undefined` | `—` | Idempotent NotebookLM read RPCs (source list, source content, canary notebook query) MUST fail over from CDP to httpx vi | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `WORKFLOW_CAPTURE_RECEIPT_ADVISORY` | `undefined` | `—` | Local catalog rebuild scripts (build_catalog.js, generate_xlsx.js) MUST invoke reconcileRebuiltCaptureReceipt() to refre | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `WORKFLOW_QUARANTINE_GOVERNANCE_ADVISORY` | `undefined` | `—` | Quarantined knowledge deltas MUST pass _checkSemanticExtractionIntegrity() (rejecting inverted discontinued-SKU dependen | 1x |
| 📦 CHASSIS | `DL380_Gen11` | `SKU_SUBSTITUTION` | `P65007-B21` | `P50227-B21` | HPE CLIC Error Rule 91001705 (UCID 5158913418-01, Production KB 2.0.0 8716): HPE actively steers 1.6TB NVMe Mainstream M | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `MANDATORY_SOFTWARE_ATTACH` | `P53921-B21` | `R7A11AAE` | All compatible NPI CTO base models for Gen11 DL and ML platforms (such as DL385 Gen11 P53921-B21) strictly mandate at le | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `THERMAL_COOLING_PACKAGING_RULE` | `P58464-B21` | `P58465-B21` | On AMD DL3X5 Gen11 platforms, Standard Fan Kit (P58464-B21, $157) is ordered as individual fan modules (4 for 1P = $628, | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `MANDATORY_THERMAL_AIR_BAFFLE` | `P53921-B21` | `P57886-B21` | P57886-B21 (HPE ProLiant DL385 Gen11 2U Standard/Performance FIO Air Baffle Kit, $41.00 USD, Qty 1) is physically and lo | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `PROCESSOR_CACHE_TRADE_OFF_STRATEGY` | `P53712-B21` | `P53701-B21` | When modernizing AMD EPYC 7543 (32c, 2.8GHz, 256MB L3, 225W), EPYC 9334 (32c, 2.7GHz, 128MB L3, 210W, ,170 USD) saves Ca | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `FAN_PACKAGING_MODALITY_RULE` | `P58465-B21` | `P53921-B21` | On HPE ProLiant DL385 Gen11 (and DL3X5 AMD platforms), P58465-B21 (HPE ProLiant DL3X5 Gen11 2U Performance Fan Kit, .00  | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `MANAGEMENT_LICENSE_VS_FIO_TOKEN_SEPARATION` | `S1A05A` | `R7A11AAE` | On DL385 Gen11 CTO builds (P53921-B21), R7A11AAE (HPE Compute Ops Management Standard 3-year Upfront SaaS, .00 USD) sati | 1x |
| 📦 CHASSIS | `DL385_Gen11` | `QUANTITY_CEILING` | `P57848-B21` | `—` | Product#: P53921-B21 Rule#: 81353846 UNBUILDABLE CONFIGURATION: Maximum 1 quantity of each DL385 Gen11 storage cable kit | 1x |
| 📦 CHASSIS | `DL360_Gen12` | `SELECTOR_STATE_CONDITIONAL` | `P40497-B21` | `P72223-B21` | P40497-B21 on DL360 Gen12 hybrid base P72176-B21 is conditionally revealed behind backplane stacking kit P72223-B21 (= 1 | 1x |
| 📦 CHASSIS | `DL360_Gen12` | `STORAGE_OCP_TOPOLOGY_CABLE_PATH` | `P58335-B21` | `P72600-B21` | MR408i-o OCP Slot A (P58335-B21) with Slot B OCP3 NIC (P26256-B21) requires Slot A storage cable P72600-B21, Slot B enab | 1x |
| 📦 CHASSIS | `DL360_Gen12` | `CHASSIS_THERMAL_AND_OCP_SLOT_RULES` | `P72176-B21` | `P48908-B21` | Use DL360 Gen12 thermal kits P48908-B21 and P74787-B21, classify P72600-B21/P72203-B21 as cables rather than OCP adapter | 1x |
| 📦 CHASSIS | `DL360_Gen12` | `WORKFLOW_CLIC_ADVISORY_DISPOSITION` | `P72176-B21` | `—` | Carry forward live CLIC warning count so 0-error configurations with 10 advisories stay PORTAL VALIDATION PENDING until  | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `undefined` | `P74700-B21` | `—` | Observed price drift on P74700-B21 (memory) | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `undefined` | `S4A91C` | `—` | Observed price drift on S4A91C (drive) | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `undefined` | `HA113A1` | `—` | Observed price drift on HA113A1 (support) | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `undefined` | `HU4B2A30C4W` | `—` | Observed price drift on HU4B2A30C4W (service) | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `SKU_SUBSTITUTION` | `P70436-B21` | `P91249-B21` | When customer quotes specify P70436-B21, substitute with active Multi Vendor SKU P91249-B21 (same High Performance U.3 s | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `BATTERY_EXEMPTION` | `R7J57A` | `—` | Exempt Intel VROC and NS204i-u boot devices from Smart Storage Battery P01367-B21 requirement. Battery is exclusively re | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `SUPPORT_PRICING_UPDATE` | `HU4B2A30C4W` | `P76706-B21` | HPE DL380a Gen12 Support (HU4B2A30C4W, under HU4B2A3 3Y Tech Care Basic) list price updated in November 2026 OCA catalog | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `SUPPLY_CHAIN_LEAD_TIME_BOTTLENECK` | `S3U30C` | `—` | CRITICAL PRESALES CONSTRAINT: NVIDIA H200 NVL 141GB PCIe Accelerator (S3U30C) carries an estimated availability factory  | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `CLIC_STATUS_CLEARANCE` | `P76706-B21` | `—` | Portal validation warnings on HPE ProLiant Compute DL380a Gen12 8DW/16SW CTO Server (P76706-B21) and HPE Compute Ops Man | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `ARRAY_GEOMETRY_BUILD_BLOCKER` | `339778-B21` | `—` | In HPE OCA / CLIC on DL380a Gen12, 339778-B21 (HPE RAID 1 Drive 1 FIO Setting) strictly enforces Drive Count == 2. When  | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_VENDOR_OBSERVATION_ADVISORY` | `P78279-B21` | `—` | HPE NS204i-u v2 480GB Boot Device (P78279-B21) and front boot cage (P75284-B21) have zero hardware, cage, or bus depende | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_VENDOR_OBSERVATION_ADVISORY` | `P69770-B21` | `—` | DL380a Gen12 base CTO chassis P76706-B21 does not bundle rack rails. When customer tender requests installation, racking | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_NORMATIVE_LANGUAGE_PRECISION` | `undefined` | `—` | All agent skill directives, checklists, and execution handoffs must adhere to strict RFC-2119 normative vocabulary (MUST | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_MODULAR_SKILL_TOKEN_OPTIMIZATION` | `undefined` | `—` | Monolithic skills exceeding 25KB must be modularized into a concise core execution SKILL.md (<=250 lines) plus dedicated | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_UNIVERSAL_CC30_AND_QUALITY_CEILING` | `undefined` | `—` | Every function across all repository scripts and test fixtures must strictly comply with the universal cyclomatic comple | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SPECIALIZED_ARCHITECTURAL_DISPATCH` | `undefined` | `—` | Incoming presales inquiries must be classified and dispatched by presales-query-router across 34 specialized skill track | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SI_NO_SILENT_DEFAULT_CONVERSION` | `undefined` | `—` | Evaluators, sizing calculators, and serializers MUST preserve null or UNKNOWN for missing node capacity, unpriced items, | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SI_STRICT_DOCUMENT_REVIEW_GATE` | `undefined` | `—` | Bare { success: true } on ephemeralSourceValidation MUST NOT be promoted to VERIFIED or DOUBLE_CHECK_PASSED. Customer pr | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SI_INDEPENDENT_WAVE_VERIFICATION` | `undefined` | `—` | Parallel implementation waves with disjoint file ownership MUST pass independent counterexample verification before seam | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SI_NON_PHYSICAL_SEGREGATION` | `undefined` | `—` | Active knowledge routing MUST segregate operational incidents, user preferences, and agent self-explanations into segreg | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SI_PORTAL_SEVEN_COLUMN_PRESERVATION` | `undefined` | `—` | Analytical SolutionIntelligenceEnvelope views (Decision & Evidence sheet, Markdown sections, dashboard banners, and MCP  | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_SI_CHECKPOINT_AND_ISOLATION` | `undefined` | `—` | Long multi-milestone engineering plans run with disjoint worker file ownership on inherit workspaces, persist disk check | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `MANDATORY_DEPENDENCY` | `P74712-B21` | `P74716-B21` | Live CLIC Rules 81016791 & 81018761 on DL380a Gen12 (P76706-B21): 1x 4EDSFF Drive Cage (P74712-B21) paired with 10DW FIO | 1x |
| 📦 CHASSIS | `DL380a_Gen12` | `WORKFLOW_PRESALES_GOVERNANCE` | `undefined` | `—` | Distinguish Mandatory buildability fixes (UNBUILDABLE rules such as 81016791/81018761/81180802/81394864 — non-negotiable | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `undefined` | `P76453-B21` | `—` | Portal validation flagged restriction on P76453-B21. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `undefined` | `P76449-B21` | `P76450-B21` | Portal validation flagged restriction on P76450-B21. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `PREPROCESSING_SPLIT_CONFIRMED` | `undefined` | `—` | Confirmed configuration variation reason 'WORKLOAD_NODE_PURPOSE' for config_1 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `undefined` | `P74573-B21` | `P74792-B21` | Intel Xeon 6730P 250W CPU requires HPE ProLiant Compute DL380 Gen12 Performance Heat Sink Kit (P74792-B21) due to exceed | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `undefined` | `P74573-B21` | `P48820-B21` | Intel Xeon 6730P 250W CPU requires HPE ProLiant High Performance Fan Kit (P48820-B21) because it exceeds the 240W system | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `OPTION_TYPE_SUBSTITUTION` | `P69728-B21` | `P69728-F21` | / **`P69728-B21`** / HPE 64GB (1x64GB) Dual Rank x4 DDR5-6400 Smart Memory Kit / Memory / RDIMM (BTO) / **❌ BLOCKED in C | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P28586-B21` | `P75740-B21` | / **`P28586-B21`** / HPE 1.2TB SAS 12G 10K SFF BC 3yr Wty HDD / Storage / SFF SAS HDD / **✅ Valid SAS HDD** / 12G SAS 10 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P47777-B21` | `P01366-B21` | / **`P47777-B21`** / HPE MR416i-p Gen11 x16 Lanes 8GB Cache PCI SPDM Storage Controller / Storage Controller / Tri-Mode  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P76453-B21` | `P75740-B21` | 4.  **High-Speed Backplane Data Cable (`P76453-B21`):** Routing SAS/SATA/NVMe data lanes from Box 1 or Box 2 backplanes  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `OPTION_TYPE_SUBSTITUTION` | `P64707-B21` | `P69728-F21` | / **`P64707-B21`** / HPE 64GB 2Rx4 DDR5-5600 Registered Memory / Memory / RDIMM / **❌ Incompatible Gen11 Memory** / Gen1 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `SKU_SUBSTITUTION` | `P48818-B21` | `P38995-B21` | / **`P48818-B21`** / HPE 800W Flex Slot Platinum Hot Plug Power Supply / Power Supplies / **❌ Invalid SKU & Lack of Redu | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `CARRY_OVER_VALIDATED` | `P47777-B21` | `—` | / **P47777-B21** / HPE MR416i-p Gen11 Storage Controller / **✅ VALID** / This PCIe plug-in controller is fully supported | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P01366-B21` | `P48918-B21` | / **P01366-B21** / HPE 96W Smart Storage Battery / **✅ VALID** / Fully compatible battery to protect the MR416i-p's vola | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P10180-B21` | `P72203-B21` | / **P10180-B21** / Broadcom BCM5719 1Gb 4p BASE-T OCP3 NIC / **❌ OBSOLETE** / Legacy Gen11 part number [8]. It also **re | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P74573-B21` | `P48820-B21` | • [DL380_Gen12 Catalog Rule] Category: Learned Feedback Rules > P74573-B21 / Constraint: learned (Intel Xeon 6730P 250W  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P74573-B21` | `P74792-B21` | • [DL380_Gen12 Catalog Rule] Category: Learned Feedback Rules > P74573-B21 / Constraint: learned (Intel Xeon 6730P 250W  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `undefined` | `P10180-B21` | `P51181-B21` | P10180-B21 is obsolete Gen11 SKU for DL380 Gen12; replaced by P51181-B21 with mandatory OCP rear cable kit P72203-B21. | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `OPTION_TYPE_SUBSTITUTION` | `P81130-B21` | `P74787-B21` | When HPE ProLiant Compute DL380 Gen12 Cooling Upgrade Enablement Kit (P81130-B21) is selected, the only supported heatsi | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P81130-B21` | `P79555-B21` | HPE ProLiant Compute DL380 Gen12 Cooling Upgrade Enablement Kit (P81130-B21) supports processors up to 270W at 30C or up | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P10115-B21` | `P72203-B21` | Rear OCP Slot B on DL380 Gen12 NC chassis is unpowered and logically disconnected by default; configuring an OCP NIC req | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P78279-B21` | `P74755-B21` | HPE NS204i-u v2 480GB NVMe Hot Plug Boot Storage Device (P78279-B21) requires HPE ProLiant Compute DL380 Gen12 NS204i-u  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `S3U30C` | `P93055-B21` | Rule 81392332: P56072-B21 requires to be ordered with supported 8-pin GPUs. H200 NVL mandates P93055-B21 HPE GPU 16-pin  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `S3U30C` | `P51083-B21` | Rule 81394885: 1 qty 8SFF Cage + Processor above 270W + Air Cooled: H200 NVL (S3U30C) is not supported on Primary Riser  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `DEPENDENCY_CHAIN` | `P75740-B21` | `P76453-B21` | Rule 81393803: P73282-B21 with 8SFF x1 Cage (P75740-B21) and 1 qty MR416i-p (P47777-B21) requires 1 qty of P76453-B21 (2 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_OEM_SELECTION_ADVISORY` | `P77819-B21` | `—` | OCA observed P77819-B21 as OEM DL380 Gen12 CTO. Preserve it in scoped discovery; a generic commercial DL380 Gen12 reques | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_RUNTIME_DISCOVERY_ADVISORY` | `undefined` | `—` | Catalog absence is not proof of unsupported hardware. Investigate missing and conditional BOQ SKUs on the exact base and | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CAPTURE_COVERAGE_ADVISORY` | `undefined` | `—` | Chassis discovery does not establish traversal. Current automated conditional capture covers hidden DOM and ambient prob | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_VENDOR_OBSERVATION_ADVISORY` | `S3U30C` | `—` | Live OCA evidence on commercial DL380 Gen12 base P73282-B21: S3U30C NVIDIA H200 NVL 141GB was already present in the DOM | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CHASSIS_CLASSIFICATION_ADVISORY` | `undefined` | `—` | Use the registered product and its component role for catalog coverage. Server and compute-module catalogs require proce | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SCOPE_ISOLATION_ADVISORY` | `P36877-B21` | `—` | Passive accessories such as DC lug terminal kits (P36877-B21), power cords, and rail kits are architecture-invariant and | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DOM_EXTRACTION_ADVISORY` | `undefined` | `—` | When HPE OCA renders only a Smart CTO card with _CTOLITE options and no standard CTO card is returned, allowCtolite fall | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `PROCESSOR_ARCHITECTURAL_MATCH_STRATEGY` | `P74571-B21` | `P74577-B21` | When modernizing Cascade Lake Xeon Gold 6258R (28c, 2.7GHz, 38.5MB L3, 205W), Xeon 6530P (32c, 2.3GHz, 144MB L3, 225W, $ | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `MEMORY_CHANNEL_POPULATION_STRATEGY` | `P69728-F21` | `P69729-F21` | On Intel Xeon 6 (8 memory channels per CPU, 16 channels dual socket), legacy 6-channel memory capacities (such as 1,152  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `THERMAL_HEATSINK_RIGHT_SIZING_RULE` | `P74794-B21` | `P74792-B21` | On HPE ProLiant DL380 Gen12 (P73282-B21), processors with 185W < TDP <= 270W (such as Intel Xeon 6530P 225W P74571-B21)  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `MANAGEMENT_LICENSE_VS_FIO_TOKEN_SEPARATION` | `S1A05A` | `R7A11AAE` | On DL380 Gen12 CTO builds (P73282-B21), R7A11AAE (HPE Compute Ops Management Standard 3-year Upfront SaaS, $515.00 USD)  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `SUPPORT_PRICING_UPDATE` | `HU4B2A30C4V` | `P73282-B21` | HPE DL380 Gen12 Support (HU4B2A30C4V, under HU4B2A3 3Y Tech Care Basic) list price updated in November 2026 OCA catalog  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `CLIC_STATUS_CLEARANCE` | `P73282-B21` | `—` | Portal validation warnings on HPE ProLiant DL380 Gen12 SFF NC CTO Server (P73282-B21) and HPE Compute Ops Management Sta | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `LEAD_TIME_AND_LIFECYCLE` | `P73282-B21` | `—` | DL380 Gen12 CTO base chassis (P73282-B21) availability lead time improved to 14 days (down from 30 days). Xeon 6787P CPU | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_NORMATIVE_LANGUAGE_PRECISION` | `undefined` | `—` | All agent skill directives, checklists, and execution handoffs must adhere to strict RFC-2119 normative vocabulary (MUST | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_MODULAR_SKILL_TOKEN_OPTIMIZATION` | `undefined` | `—` | Monolithic skills exceeding 25KB must be modularized into a concise core execution SKILL.md (<=250 lines) plus dedicated | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_UNIVERSAL_CC30_AND_QUALITY_CEILING` | `undefined` | `—` | Every function across all repository scripts and test fixtures must strictly comply with the universal cyclomatic comple | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SPECIALIZED_ARCHITECTURAL_DISPATCH` | `undefined` | `—` | Incoming presales inquiries must be classified and dispatched by presales-query-router across 34 specialized skill track | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_HYPOTHESIS_SEMANTICS_ADVISORY` | `undefined` | `—` | Hardware repair proposals generated during counterfactual repair are unvalidated delta hypotheses (PROPOSED_UNVALIDATED) | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_PREDICATE_INFEASIBILITY_ADVISORY` | `undefined` | `—` | When physical demand exceeds available catalog capacity (e.g. required wattage exceeds maximum rated PSU candidate, or s | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CATALOG_SCOPED_DISCOVERY_ADVISORY` | `undefined` | `—` | Repair discovery must select options exclusively from the verified target product catalog snapshot. Input electrical con | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_EVIDENCE_DECOUPLING_ADVISORY` | `undefined` | `—` | Acceptance blockers regarding evidence deficits (missing document grounding, citations, or portal session receipts) must | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_TIER3_RECEIPT_VERIFICATION_ADVISORY` | `undefined` | `—` | Tier 3 Official Vendor Acceptance strictly requires an authentic cryptographic session receipt re-verified from disk mat | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_APPEND_ONLY_RETRACTION_ADVISORY` | `undefined` | `—` | Falsified, erroneous, or superseded learned rules must be deactivated across all registry arrays (chassis deltas, wrappe | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_NLM_SYNC_RESILIENCE_ADVISORY` | `undefined` | `—` | Idempotent NotebookLM read RPCs (source list, source content, canary notebook query) MUST fail over from CDP to httpx vi | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CAPTURE_RECEIPT_ADVISORY` | `undefined` | `—` | Local catalog rebuild scripts (build_catalog.js, generate_xlsx.js) MUST invoke reconcileRebuiltCaptureReceipt() to refre | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_QUARANTINE_GOVERNANCE_ADVISORY` | `undefined` | `—` | Quarantined knowledge deltas MUST pass _checkSemanticExtractionIntegrity() (rejecting inverted discontinued-SKU dependen | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SI_NO_SILENT_DEFAULT_CONVERSION` | `undefined` | `—` | Evaluators, sizing calculators, and serializers MUST preserve null or UNKNOWN for missing node capacity, unpriced items, | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SI_STRICT_DOCUMENT_REVIEW_GATE` | `undefined` | `—` | Bare { success: true } on ephemeralSourceValidation MUST NOT be promoted to VERIFIED or DOUBLE_CHECK_PASSED. Customer pr | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SI_INDEPENDENT_WAVE_VERIFICATION` | `undefined` | `—` | Parallel implementation waves with disjoint file ownership MUST pass independent counterexample verification before seam | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SI_NON_PHYSICAL_SEGREGATION` | `undefined` | `—` | Active knowledge routing MUST segregate operational incidents, user preferences, and agent self-explanations into segreg | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SI_PORTAL_SEVEN_COLUMN_PRESERVATION` | `undefined` | `—` | Analytical SolutionIntelligenceEnvelope views (Decision & Evidence sheet, Markdown sections, dashboard banners, and MCP  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_SI_CHECKPOINT_AND_ISOLATION` | `undefined` | `—` | Long multi-milestone engineering plans run with disjoint worker file ownership on inherit workspaces, persist disk check | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_TIMING_ADVISORY` | `undefined` | `—` | 4-socket enterprise servers have significantly more configuration options than 2-socket servers (73+ category tables vs  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_LIFECYCLE_BADGE_ADVISORY` | `P73835-B21` | `—` | HPE OCA marks supply-constrained SKUs with [CS] badge (red background, class supply_restricted, tooltip "This SKU is cur | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DOM_EXTRACTION_ADVISORY` | `undefined` | `—` | WebLogic OCA table expansion in cdp.js must explicitly toggle show_cost alongside show_price and trigger change events o | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DOM_EXTRACTION_ADVISORY` | `undefined` | `—` | Commercial CTO cards (data-type="cto" without "Smart CTO") must be sorted and prioritized first over Smart CTO cards. OC | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DOM_EXTRACTION_ADVISORY` | `undefined` | `—` | WebLogic OCA injects 100+ .blockUI.blockOverlay DIVs with opacity:0 and display:block across all accordion containers, s | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_LIFECYCLE_BADGE_ADVISORY` | `undefined` | `—` | build_catalog.js must preserve extracted [CS], [OB], [DS], [90], and [EOL] lifecycle badges against column-default Activ | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_STORAGE_SIZING_HANDOFF_ADVISORY` | `undefined` | `—` | For flagship HPE Alletra Storage MP B10000 and X10000, size core storage architecture (controller nodes, Switchless B101 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_TIMING_ADVISORY` | `undefined` | `—` | In navigate_oca.js, _sortAndFilterEligibleCandidates ranks global commercial CTO and Wizard cards ahead of KSA/Disconnec | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CAPTURE_COVERAGE_ADVISORY` | `undefined` | `—` | attribute_vectors.js loads multi-vendor matchers from scripts/config/vendors/*/policy.json and materializes compact cano | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_NLM_AUTH_PERSISTENCE_ADVISORY` | `undefined` | `—` | To prevent daily NotebookLM AuthenticationError expiration of rotating Google cookies (__Secure-1PSIDRTS, SIDCC, SNlM0e) | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CAPTURE_COVERAGE_ADVISORY` | `undefined` | `—` | For refreshed DL380 Gen12 workbooks, compare active catalog and services SKU coverage and require populated core views.  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_CAPTURE_COVERAGE_ADVISORY` | `undefined` | `—` | Live OCA audit (2026-11-22) proved that skipped non-empty raw tables were benign UI chrome/summary tables (0 lost hardwa | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DOM_EXTRACTION_ADVISORY` | `undefined` | `—` | Real *_Catalog.json files store rows under entry.skus (not entry.options); generic_domain_templates.js:resolveCapability | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_EPISTEMIC_GUARDRAIL_ADVISORY` | `undefined` | `—` | Unverified arbitration branches in resource_arbitrator.js must remain status PROPOSED and verifiedBuildable false until  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_DOM_EXTRACTION_ADVISORY` | `undefined` | `—` | HPE OCA Product Search dropdowns omit CTO base list prices; bom_base_price.js must extract exact official Unit List Pric | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `SUPPLY_CONSTRAINT_SUBSTITUTION` | `P73831-B21` | `P73829-B21` | Live CLIC Rule 91001677 on DL380 Gen12 (P73282-B21): P73831-B21 (330W, 120d LT) is supply-constrained; replacing with 48 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `MANDATORY_DEPENDENCY` | `S3U30C` | `P81130-B21` | Live CLIC Rules 81392349/81394864/81394865/81395455 on DL380 Gen12: S3U30C mandates P81130-B21 + P74787-B21 + 1:1 P93055 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `WORKFLOW_PRESALES_GOVERNANCE` | `undefined` | `—` | Distinguish Mandatory buildability fixes (UNBUILDABLE rules such as 81016791/81018761/81180802/81394864 — non-negotiable | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `LANE_TOPOLOGY_DIAGNOSTIC` | `P75741-B21` | `—` | Live OCA Rule 81393466 (DL380 Gen12): P75741-B21 (4-plug PCB) needs 2-to-4 Y-cable min (2 x8 ports/cage -> 6 ports for 3 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `SUPPLY_CONSTRAINT_ADVISORY` | `P69730-F21` | `P69728-F21` | Live CLIC Rule 91001659 on DL380 Gen12: P69730-F21 (128GB) is supply-constrained; 2:1 swap to P69728-F21 (64GB, 2DPC 600 | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `SOFTWARE_BUNDLE_OPTIMIZATION_ADVISORY` | `E5Y36A` | `E5Y43A` | Live CLIC Rules 81322217/81212010: Replace E5Y36A + BD505A with E5Y43A to clear duplicate iLO Adv and AKA contract warni | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `SUPPLY_CONSTRAINT_ADVISORY` | `P69727-B21` | `—` | Live CLIC Rule 91001655: Standalone -B21 DDR5 memory (P43331-B21, P69727-B21, P69730-B21) is blocked in Ad-Hoc #1; stand | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `ARCHITECTURE_TOPOLOGY_DIAGNOSTIC` | `P75697-B21` | `—` | MR932i-p (P75697-B21) provides 4 x8 ports (32 lanes) on 1 Gen5 x16 slot (= 2x MR416i-p port ceiling, freeing 1 slot, no  | 1x |
| 📦 CHASSIS | `DL380_Gen12` | `PERMANENT_PHYSICAL_DEPENDENCY` | `P75740-B21` | `P76453-B21` | CLIC Rule 81393806: DL380 Gen12 with 8SFF x1 Cage (P75740-B21) and MR216i-p (P47785-B21) requires 1x P76453-B21. | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `EXCLUSION_UNBUILDABLE` | `R3P67A` | `Q2E58AAE` | On HPE Synergy 12000 Frames (P51174-B21) populated solely with SY480 Gen12 compute nodes (P68217-B21), selecting Virtual | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `STANDALONE_ORDERING_TAXONOMY` | `R3P67A` | `R3P67AAE` | R3P67A is a Factory Integrated Option (FIO LTU) ending in 'A', which strictly requires sub-iteming under a factory CTO c | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `MULTI_ORDER_PARTITIONING_PATTERN` | `P51174-B21` | `Q2E58AAE` | When a multi-frame Synergy deployment (e.g. 2 frames, 24 nodes) is partitioned into separate commercial orders (Option B | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `MULTI_FRAME_SPLIT_STARTUP_FORMULA` | `HA124A1` | `HA124A1#5ZM` | When a multi-frame Synergy deployment (e.g. 2 frames, 24 nodes) is partitioned into separate commercial quotes/orders: ( | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `CLIC_ERROR_RESOLUTION_CERTIFIED` | `P69730-F21` | `P51174-B21` | CRITICAL BUILDABILITY BREAKTHROUGH: HPE 128GB (1x128GB) Dual Rank x4 DDR5-6400 CAS-52-52-52 Smart FIO Memory Kit (P69730 | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `SUPPORT_PRICING_UPDATE` | `HU4B2A30BT7` | `—` | SY480 Gen12 Compute Node 3Y Tech Care Basic Support (HU4B2A30BT7) updated to $3,497.00 (+$167.00/node). | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `LEAD_TIME_AND_VALIDATION` | `P80321-B21` | `—` | HPE 960GB NVMe M.2 2280 PE9010 SSD (P80321-B21) factory lead time extended from 11 days to 30 days (+19 days). | 1x |
| 📦 CHASSIS | `SY480_Gen12` | `MULTIFRAME_OCA_UPLOAD_ADVISORY` | `P80318-B21` | `P68340-B21` | Verified 2-frame (24-node, UCID 5158592304-01, ,861,784.00) & 3-frame (36-node, UCID 5158590124-02, ,239,327.00) SY480 G | 1x |
| 📦 CHASSIS | `SY100Gb_F32_Module` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `SY100Gb_F32_Module` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `SY100Gb_F32_Module` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `SY100Gb_F32_Module` | `SUPPORT_PRICING_UPDATE` | `HU4B2A3 Z1R` | `—` | HPE Virtual Connect SE 100Gb F32 Module for Synergy Support (HU4B2A3 Z1R, under HU4B2A3 3Y Tech Care Basic) list price u | 1x |
| 📦 CHASSIS | `SY100Gb_F32_Module` | `FABRIC_INTERCONNECT_CABLING_RULE` | `867796-B21` | `845406-B21` | HPE VC SE 100Gb F32 Module (867796-B21) ships with 0 cables/optics and exposes 4x 300Gb CXP28 ICL ports (L1-L4) + 8x 100 | 1x |
| 📦 CHASSIS | `Synergy_12000_Frame` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `Synergy_12000_Frame` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `Synergy_12000_Frame` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `Synergy_12000_Frame` | `POWER_ENVELOPE_ARCHITECTURE` | `P44074-B21` | `P44712-B21` | 6x HPE Synergy Dual Slot Power Supply Adapters (P44074-B21) expand a Synergy 12000 Frame (P51174-B21) from 6 physical PS | 1x |
| 📦 CHASSIS | `Synergy_12000_Frame` | `COMPOSITE_CABLING_COMPLETENESS` | `867796-B21` | `845406-B21` | HPE OCA does not validate Synergy inter-frame or northbound cabling. Enforce 6-plane completeness via synergy_cabling_au | 1x |
| 📦 CHASSIS | `Synergy_4Port_Frame_Link_Module` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `Synergy_4Port_Frame_Link_Module` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `Synergy_4Port_Frame_Link_Module` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `Synergy_4Port_Frame_Link_Module` | `OCA_IMPORT_DIVISIBILITY_RULE` | `453154-B21` | `876852-B21` | 453154-B21 (1G SFP RJ45 Transceiver, 0D1) placed inside 4-port Frame Link Module #i (876852-B21 Qty 2) requires qty(4531 | 1x |
| 📦 CHASSIS | `Synergy_4Port_Frame_Link_Module` | `MANAGEMENT_RING_CABLING_RULE` | `876852-B21` | `487655-B21` | HPE Synergy 4-Port Frame Link Module (876852-B21) exposes 4 SFP+ cages (1x LINK, 1x MGMT, 2x reserved) and ships with 0  | 1x |
| 📦 CHASSIS | `Synergy_Brocade_64Gb_FC_Module` | `WORKFLOW_DUAL_PUBLICATION_ADVISORY` | `undefined` | `—` | Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Goog | 1x |
| 📦 CHASSIS | `Synergy_Brocade_64Gb_FC_Module` | `WORKFLOW_SOURCE_RETIREMENT_ADVISORY` | `undefined` | `—` | Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata bef | 1x |
| 📦 CHASSIS | `Synergy_Brocade_64Gb_FC_Module` | `WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY` | `undefined` | `—` | Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending date | 1x |
| 📦 CHASSIS | `Synergy_Brocade_64Gb_FC_Module` | `SAN_OPTIC_FIBER_PARITY_RULE` | `P77653-B21` | `QK734A` | HPE Synergy Brocade FC switch modules never use inter-frame stacking cables across frames; every switch connects strictl | 1x |

---
*End of Master Running Knowledge & Learnings Charter. Auto-generated and synchronized by Antigravity AI.*
