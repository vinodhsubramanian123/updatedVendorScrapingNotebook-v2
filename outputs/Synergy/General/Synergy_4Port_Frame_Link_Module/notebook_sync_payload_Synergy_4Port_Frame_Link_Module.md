# HPE Synergy_4Port_Frame_Link_Module — Synchronized Catalog Knowledge

**Target Product**: `Synergy_4Port_Frame_Link_Module`

**Scope Identity**: `HPE/NETWORKING/Synergy/General/Synergy_4Port_Frame_Link_Module`

**Sync Timestamp**: 2026-12-04T07:29:27.996Z

**Total Verified SKUs**: `62` (`62` Hardware + `0` Services)

**Total Synced KnowledgeDeltas**: `29`

This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.

---

## 🚀 Executive Delta & Recent Change Summary

| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |
|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|
| **Hardware Components** | 62 | 0 | 0 | 6 | 2 | 0 | **CERTIFIED** |
| **Support Services & SLAs** | 0 | 0 | 0 | 0 | 0 | 0 | **CERTIFIED** |
| **Total Portfolio** | **62** | **0** | **0** | **6** | **2** | **0** | **ACTIVE** |


## Owned component capture scope

Observed 2026-12-04T05:25:39.318Z. Component base SKU: 876852-B21. Owner: 4-port Frame Link Module #1. Parent base SKU: P51174-B21. Coverage is limited to the component menu.

The observed ownership path runs through P51174-B21 → 876852-B21.

Service scope: OWNER_ABSENT_IN_OBSERVED_SERVICE_TREE. Unexecuted: alternative service types, terms and tiers; parent-level support changes. Missing prices remain unknown.


## Configured child menus

OBSERVED_CONFIGURED_CHILD_MENUS.  Other selector states require separate observation.

## 🧱 Product Capability Manifest & Physical Envelope (Synergy_4Port_Frame_Link_Module)

| Attribute | Certified Specification |
|---|---|
| **Platform & Form Factor** | `HPE Synergy Management Module undefined` (Synergy Frame Link Module Bay) |
| **Compute & Expansion** | Max Sockets: `undefined` | OCP Slots: `undefined` | Base PCIe Slots: `undefined` | Max PSU Bays: `0` |
| **Default Support Policy** | `TECH_CARE_BASIC` (3Y) — SKU `undefined` |

## 🌐 1. Universal Vendor Rules (HPE)

1. **[DELTA_UNIVERSAL_MULTI_ICON_ERROR_ATTRIBUTION]**: When Rule 81039677 occurs on multi-icon tenders, trace errors to individual child icon containers instead of modifying the root BOM item. *(Type: ERROR_DIAGNOSTIC_ATTRIBUTION)*
2. **[DELTA_UNIVERSAL_SUPPORT_TIER_ISOLATION]**: Configure support services independently per icon container. Never broadcast support attributes across diverse product families. *(Type: ICON_SUPPORT_ISOLATION)*
3. **[DELTA_UNIVERSAL_OCA_SUPPORT_CACHE_FLUSH]**: Historical service-selector workaround only: in an authenticated working OCA configuration with contradictory service selections, reselect services for the owning node and revalidate. It is not an expired-session recovery. If OCA displays encountered-a-problem, refresh/login from Partner Portal and launch One Config Advanced through Quick Links; never reload the failed OCA tab or remove services as a session fix. *(Type: SESSION_RECOVERY_PROTOCOL)*
4. **[LEARN_UNIVERSAL_SMART_CHOICE_BTO_VS_OCA_VALIDATION_20261112]**: HPE Smart Choice (xxxxxx-xx5) and regional BTO SKUs are pre-configured distributor builds, NOT CTO (-B21) configurables: (1) Never infer unstated internal factory SKUs from the short description alone (QuickSpecs notes BTO models ship with a pre-selected primary NIC without naming its exact SKU in the title, and HPE forbids factory integration of extra options into pre-configured models). (2) Never treat an OCA Customize BOM export of a -xx5 SKU as proof of factory-included parts: OCA opens Smart Choice SKUs as blank shells (0 CPU/RAM/PSU errors), auto-selects separately priced CTO menu defaults on top of the base SKU, and fails CLIC with Rule 81016667 (UNBUILDABLE: configure/quote/order via Distributor webstore or iQuote Universal, Warning 81400509). (3) Validation & reasoning steps: verify suffix (-xx5 BTO/Smart Choice vs -B21 CTO in chassis_map.json / *_Catalog.json); if CTO is desired, map to -B21 CTO chassis and run the canonical CTO evaluation/CLIC path; if exact Smart Choice factory contents are needed, consult HPE Smart Choice Supplemental QuickSpecs (e.g. a50009219enw), iQuote Universal, or an authorized distributor. *(Type: WORKFLOW_SMART_CHOICE_CTO_VALIDATION_STEPS)*
5. **[LEARN_UNIVERSAL_CLIC_GLOBAL_CHECK_AND_SEVERITY_TRIAGE_20261112]**: For any full HPE solution in OCA: (1) Run CLIC Check at the Global Solution Level (top breadcrumb #eo_nav_li_0) rather than only at a child frame/node (Partial CLIC Check), and click Download Advice (#_clic_download_excel) to inspect every row of the Advice_Text and BOM sheets alongside Solution Summary Messages/Issues. (2) Triage CLIC severities properly: Unbuildables and Process control (P+ in Advice_Text) MUST be fixed or formally exception-approved before quoting/ordering. Plain Error rows do not automatically break buildability and may sometimes be ignored, but MUST still be read carefully to verify whether a required action/quantity is missing or already met elsewhere in the solution. Warnings (e.g., PSU C13-to-C20 jumper cables for C19 PDUs, redundant VC FC licenses) must also be reviewed for physical deployment completeness. (3) Note that CLIC Advice Information sheet counts may underreport Warning rows compared to Advice_Text and CLIC Advice BOM may omit icon-level service lines outside the hardware container. *(Type: WORKFLOW_CLIC_GLOBAL_AND_SEVERITY_TRIAGE)*
6. **[LEARN_UNIVERSAL_LIFECYCLE_CLOSENESS_LEADTIME_RANKING_20261115]**: Strategy synthesis and least-delta replacement (INV-237): (1) Filter out DISCONTINUED / OBSOLETE SKUs across both hardware options and support services (allowing ACTIVE/REINSTATED SKUs and routing 90-day EOL warnings via dual-track PRESALES_CLEARANCE_STRATEGY). (2) Rank buildable alternatives using weighted component attribute fidelity (CPU cores/GHz, memory capacity/MTs/rank, GPU compute, drive capacity/protocol) and protect GPU downgrades rather than counting raw SKU deltas equally. (3) Surface lead-time optimization advisories when a functionally close active match reduces delivery wait significantly (>= 14 days faster on parts with >= 21-day lead time). (4) Attribute cascading troublemaker SKUs from the rule/error graph and honor defaultOffline: true on automatic RFP-to-BOQ continuation unless cloud validation is explicitly requested. *(Type: WORKFLOW_CLOSENESS_LIFECYCLE_AND_LEADTIME)*
7. **[LEARN_UNIVERSAL_CATEGORY_TOPOLOGY_AND_ESCALATION_20261115]**: SKU category prerequisite intelligence & runtime escalation (INV-238): (1) Drive Cage / Backplane topology — NOT bare drives alone — dictates Storage Controller requirements: NO_DRIVE_KIT and DIRECT_CONNECT_CAGE (direct-attach NVMe) exempt hardware controllers, whereas CONTROLLER_ROUTED_CAGE (Tri-Mode U.3/SAS/SATA front cages) without a controller or VROC trigger STORAGE_CONTROLLER_FOR_CAGE. Unspecified front cages log explicit ambiguity for verification rather than guessing. (2) Enforce full cross-category matrix across 11 component categories via analyzeCategoryDependencies(). (3) Expose inspect_category_dependencies (MCP & guardrail) and query_codebase_graph (local Graphify lookup) alongside query_notebooklm, escalating unresolved ambiguities via [TRUSTED_WEB_VERIFICATION_REQUIRED] with site:hpe.com QuickSpecs hints. *(Type: WORKFLOW_CATEGORY_DEPENDENCY_AND_ESCALATION)*
8. **[LEARN_UNIVERSAL_ATTRIBUTE_DELTA_AND_SYNC_CONFIRMATION_20261115]**: End-to-end catalog diff & sync confirmation protocol (INV-239): (1) Preserve Attribute Deltas ("field: oldValue -> newValue") across TSVs (34 columns), Excel sheets (All SKUs, Catalog Diffs, Price History Timeline), XLSX->JSON round-trips, price_history.json [Delta Attr] trails, and checksum_diff.js incremental modifiedSkus. (2) Match duplicate-PN rows against closest prior candidate rows (Description / Option Type / Sub-Category) before falling back to prevSkuMap. (3) Tally ATTRIBUTE_CHANGED and PRICE_AND_ATTRIBUTE_CHANGED alongside sibling *_Services.json in *_Catalog_Diff_Summary.md and NLM sync payloads. (4) Await quickSpecsSyncPromise in triggerPostFlowSyncAsync, persist qualityAuditPassed + NLM confirmation fields in scraping_verification_receipt.json, and enforce execNlmRead (cdp->httpx failover) on read RPCs. *(Type: WORKFLOW_ATTRIBUTE_DELTAS_AND_SYNC_RECEIPTS)*
9. **[LEARN_UNIVERSAL_MULTIVENDOR_PORTAL_CDP_AND_DOMAIN_RULES_20261115]**: Multi-vendor portal, domain rules & CDP readiness protocol (INV-240): (1) Use registerCustomVendorPortalPolicy, registerVendorScraperAdapter (ConfigurablePortalDomAdapter / LenovoDcscAdapter), normalizeSolutionPillar (Server/Storage/Networking/Composite), and --vendor/--portal-url CLI flags to onboard new vendor portals cleanly without hardcoded credentials. (2) Expose inspect_catalog_deltas and check_portal_and_sync_readiness via mcp_server.js (14 tools). (3) Enforce preflight/postflight, diff summary, capture receipt, and NLM sync parity in scrape_oca_storage_solution.js and normalize alternate rule schemas (ruleId/description/type) in catalog_rules.js before classifyRule. (4) Use probeCdpPort(9222) so non-CDP HTTP listeners (e.g. background msedge HTTP 404) surface portConflict: true / occupiedByNonCdp: true and return HTTP 503 on POST /api/tasks/launch-browser instead of masking as SUCCESS. *(Type: WORKFLOW_MULTIVENDOR_PORTAL_AND_CDP_GUARD)*
10. **[LEARN_UNIVERSAL_CDP_FATAL_EVAL_AND_RETRY_GUARD_20261117]**: CDP polling helpers must classify SyntaxError and ReferenceError exceptions as immediate fatal errors instead of retrying silently to false, DOM evaluation builders must serialize inputs safely via JSON.stringify, OCA navigation timeouts must surface OCA_RESPONSE_TIMEOUT without closing active OCA workspaces (keeping Partner Portal tabs alive), and QuickSpecs downloads must try vendor HTTPS first with isolated browser-context fallback so active configuration tabs remain untouched (INV-241). *(Type: WORKFLOW_CDP_FATAL_EVAL_AND_RETRY_GUARD)*
11. **[LEARN_UNIVERSAL_BACKPLANE_SELECTOR_STATE_DISCOVERY_20261117]**: Runtime discovery plans must forward exact selector trigger SKUs into bounded inactive backplane selector probes when hot-plug drive tables are collapsed, record a completed sweep only after verified quantity 1 readback and confirmed return to quantity 0 in try/finally (throwing loudly if restore fails or readback drops), materialize portal-observed conditional rows into hardwareEntries, and render selector tables with explicit scope disclosure into NotebookLM payloads (INV-241). *(Type: WORKFLOW_SELECTOR_STATE_BACKPLANE_DISCOVERY)*
12. **[LEARN_UNIVERSAL_PARSER_PRICE_AND_HEADER_OWNERSHIP_20261117]**: Workbook parsers must enforce strict header precedence so Extended List Price columns never overwrite Unit Price values, consolidate zero-dollar factory modifier or country-suffix companion lines without inflating quantities, tag quantity-1 installation and support wrapper headers as order-level global scope across multi-node tenders, and exempt non-fix customer-originated service lines in pre-presentation checks (INV-241). *(Type: WORKFLOW_PARSER_PRICE_AND_HEADER_OWNERSHIP)*
13. **[LEARN_UNIVERSAL_RECONCILIATION_UNSPLIT_AND_SERVICES_20261117]**: Two-baseline BOM reconciliation must resolve unsplit customer baseline items directly from parsed workbook lines scaled across per-node multipliers (preserving global wrapper items at quantity 1), check sibling services JSON catalogs alongside hardware catalog entries so valid SaaS and care SKUs are not misclassified as uncataloged, and support explicit no-quarantine flags in verification runs (INV-241). *(Type: WORKFLOW_RECONCILIATION_UNSPLIT_AND_SERVICES_LOOKUP)*
14. **[LEARN_UNIVERSAL_SEPARATED_CABLE_PATHS_AND_CATEGORY_MATCHING_20261117]**: Physical validation must distinguish backplane-to-controller storage signal cables, CPU-to-slot OCP enablement cables, and controller sideband telemetry paths separately without miscounting storage cables as adapters or passing disconnected backplanes, enforce product-specific thermal kit lookup before falling back, and reject cross-category hardware mismatches plus non-hardware OS/management tokens in replacement scoring (INV-241). *(Type: WORKFLOW_TOPOLOGY_CATEGORY_AND_CABLE_ENFORCEMENT)*
15. **[LEARN_UNIVERSAL_FAST_SHIP_TOPOLOGY_AND_CLIC_CARRYFORWARD_20261117]**: Fast-ship candidate synthesis must resolve coupled cabling and enablement paths and pass full multi-aspect physical revalidation before ranking, spare non-bottleneck compute/power parts when another hardware option sets the >=21-day lead-time bottleneck, report configurator solution Estimated Delivery Time separately from single-part component lead times, and classify BOM CLIC Status or live configurator results with 0 unbuildables, 0 errors, and 0 process-control blocks (even with warning advisories) as PORTAL_VALIDATED_WITH_WARNINGS while failing closed on any unbuildable/error row or unbacked validation claim (INV-241). *(Type: WORKFLOW_FAST_SHIP_TOPOLOGY_AND_CLIC_CARRYFORWARD)*
16. **[LEARN_UNIVERSAL_BLINDSPOT_SUPPORT_PARITY_AND_MULTIVENDOR_BOM_20261118]**: Universal portfolio intelligence, support governance & multi-vendor attribute mapping rules (INV-242, INV-243): (1) Index companion *_Services.json entries non-destructively onto catalogData via non-enumerable _servicesEntries (preserving catalogData.entries and snapshotFingerprint), normalize -2/-1 max-qty sentinels to null, and recover or flag SHIFTED_COLUMN_CORRUPTION rows where SKU/badge tokens leak into Unit Price columns. (2) Enforce per-node quantity parity (Qty >= serverCount) for COM, iLO, and child support SKUs, flag COM-vs-hardware term mismatches and discontinued iLO licenses, fail Gate B14 as ACTION_REQUIRED when multi-node Gen11/Gen12 servers have qualifyingComQty < chassisQty without an approved SmartForm override, and separate Gate B19 PORTAL_VALIDATED_WITH_PC_OVERRIDE from unresolved P+ Process Control blocks. (3) Keep cross-solution price/lead-time backfill scoped strictly to same-generation matches while preserving nullable unpriced SKUs. (4) Map competitor Dell/Huawei/Cisco/Lenovo BOM lines using canonical attribute vectors without silent write-endurance or InfiniBand-to-Ethernet downgrades, and keep deadcode/orphan and scope-aware delta deduplication gates green. *(Type: WORKFLOW_BLINDSPOT_SUPPORT_PARITY_AND_MULTIVENDOR_BOM)*
17. **[LEARN_UNIVERSAL_OCA_UPLOAD_CONFIG_NAME_AND_DIVISIBILITY_20261124]**: 4-column HPE OCA BOM upload workbooks (Product #, Product Description, Qty, Config Name starting at A1 with zero trailing blank rows and preserved HPE modifier whitespace) must satisfy: (1) Use exact built-in keyword Ad-Hoc #1 in pre-upload Excel sheets for loose non-0D1 cables and transceivers — NEVER post-import display labels like AdHoc - SFP + Cables or AdHoc - Cables + Trans (verified in UCID 5158592304-01 vs UCID 5158590124-02: uploading AdHoc - SFP + Cables caused OCA to absorb K2Q47A x6, QK729A x6, and R6B12A x16 into 32Gb/20 4SFP+ FC #2 and scatter the remaining 7 loose cables across separate Ad-Hoc buckets, whereas Ad-Hoc #1 imports all 10 into one container that can be renamed in the UI afterward); (2) Parent-child integer divisibility (childQty % parentQty === 0) inside every non-AdHoc CTO Config Name, because OCA builds one template per Config Name scaled by parentQty and ejects non-divisible children (e.g. 1x 453154-B21 under 2x 876852-B21 = 0.5/unit) into extra Ad-Hoc containers; (3) Keep factory-integrated 0D1 transceivers inside parent modules only when divisible, and place indivisible loose parts in Ad-Hoc #1 without 0D1; (4) Number frame and FLM Config Names sequentially (#1, #2, #3), never role-named #1 duplicates or skipped indices, and anchor aggregated HU4B2A3* services to each owning product class #1 Config Name. *(Type: WORKFLOW_OCA_UPLOAD_CONFIG_CONTAINER_CONTRACT)*
18. **[LEARN_UNIVERSAL_ADHOC_SPARES_UPLOAD_AND_CLIC_91001655_20261202]**: For standalone spares-only UCIDs: (1) Export one single-sheet 4-column workbook per UCID (Product #, Product Description, Qty, Config Name = Ad-Hoc #1) without HA113A1* installation services, totals, disclaimers, or 0D1/-F21 tags so OCA groups all parts into one AdHoc - Accessory Container; (2) Live CLIC Rule 91001655 blocks ALL standalone (-B21) DDR5 memory (including <=64GB P43331-B21 and P69727-B21, plus 128GB P69730-B21 under 91001659) due to global supply constraints — rely on Tech Care replacement or <=64GB -F21 inside CTO nodes; (3) S3U30C (H200 NVL, 322d LT), P40511-B21 SSD (3d LT), mixed PSUs (P38997-B21 + P67252-B21), FC HBAs (R7N87A/S4T09A), P47777-B21, NICs, transceivers, fans, batteries, and cables all pass Ad-Hoc #1 with 0 Unbuildables / 0 Errors / 0 Warnings; (4) P40508-B21 (91001695) direct SAS drop-in is P49035-B21 (3.84TB SAS 24G RI, ,774, 3d LT, -,207/drive); (5) Split 322d S3U30C into a separate UCID when fast spares should not be delivery-paced. *(Type: WORKFLOW_ADHOC_SPARES_UPLOAD_AND_CLIC_91001655)*
19. **[OWNER_STANDARD_3Y_BASIC]**: Preserve explicit customer support term and tier in the closest rank; use 3-year Tech Care Basic only when unspecified or explicitly authorized. For this SN3600B BOQ the owner authorized 5-year Essential to 3-year Basic. Compare qualified fixed and flexible service options; disclose retention and preserve parent/suffix pairs. This commercial preference is not vendor qualification. *(Type: SUPPORT_POLICY)*
20. **[OWNER_ICON_SERVICE_ISOLATION]**: Select Services from Components for the owning icon, edit its dropdowns, and leave both apply-to-all icons and apply-to-all nodes off. Different icons retain their own SLA. *(Type: ICON_SUPPORT_ISOLATION)*
21. **[OWNER_OCA_EXPIRED_SESSION]**: When OCA says it encountered a problem, restart from Partner Portal refresh/login and open One Config Advanced through Quick Links. Do not reload the failed OCA session. Keep a Partner Portal tab before closing stale OCA so CDP does not disappear. This supersedes cache-flush advice for encountered-a-problem errors. *(Type: SESSION_RECOVERY_PROTOCOL)*
22. **[OWNER_CLOSEST_REQUIREMENT_RANK]**: Closest rank preserves customer requirements and makes only necessary compatibility/buildability changes. Budget alternatives disclose every deviation; do not silently reduce term, tier, capacity or resilience. Keep explicit owner overrides auditable against the original customer BOQ. *(Type: CUSTOMER_INTENT_POLICY)*
23. **[OWNER_COMPONENT_DOMAIN_ROUTING]**: Route by component role and exact product, never vendor or family alone. Synergy compute, fabric and frame use separate scopes. Resolve ownership before quantities. Validate each component and enclosure/bay, adapter/fabric, optical endpoints, shared power and per-icon SLA relationships; missing profiles remain NOT_EVALUATED and cannot inherit server defaults. Scraping completeness is not buildability certification. *(Type: COMPONENT_DOMAIN_ROUTING)*
24. **[GUARDRAIL_TRANSPORT_RECOVERY]**: Gemini guardrail API sends must retain systemInstruction and function declarations when overriding SDK send config. Enforce scoped local simulation and NotebookLM checks. Retry bounded transient provider errors without exhausting keys, distinguish per-minute from explicit daily quotas, and use configured approved model fallback with preserved tool results and no replay side effects. Empty or unfinished responses are unavailable, not verification. Dashboard status is independent of NotebookLM and vendor acceptance. *(Type: GUARDRAIL_RECOVERY_POLICY)*

## 🏛️ 2. Family & Generation Rules (Synergy General)

*No verified family/generation rules are registered for this product.*

## 🎯 3. Chassis & Solution-Type Gotchas (Synergy_4Port_Frame_Link_Module)

1. **[LEARN_SYNERGY_4PORT_FRAME_LINK_MODULE_WORKFLOW_DUAL_PUBLICATION_ADVISORY_20261029] Synergy_4Port_Frame_Link_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_4Port_Frame_Link_Module CTO Server`):
   - **Rule**: Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Google Sheets is not a supported NotebookLM Drive source. A recent upload timestamp does not refresh old vendor observations.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

2. **[LEARN_SYNERGY_4PORT_FRAME_LINK_MODULE_WORKFLOW_SOURCE_RETIREMENT_ADVISORY_20261029] Synergy_4Port_Frame_Link_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_4Port_Frame_Link_Module CTO Server`):
   - **Rule**: Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata before removing only managed stale catalog snapshots. Preserve QuickSpecs, separate learnings, shared enclosure/fabric sources and unrelated documents. Inventory absence is not authority to remove another product source.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

3. **[LEARN_SYNERGY_4PORT_FRAME_LINK_MODULE_WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY_20261029] Synergy_4Port_Frame_Link_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_4Port_Frame_Link_Module CTO Server`):
   - **Rule**: Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending dated vendor evidence; resolve contradictions before promoting hardware dependencies. Conflicting quantity claims require dated evidence for this exact product and selector state.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

4. **[LEARN_SYNERGY_FLM_453154_DIVISIBILITY_ADHOC_20261124] Synergy_4Port_Frame_Link_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_4Port_Frame_Link_Module CTO Server`):
   - **Rule**: 453154-B21 (1G SFP RJ45 Transceiver, 0D1) placed inside 4-port Frame Link Module #i (876852-B21 Qty 2) requires qty(453154-B21) % qty(876852-B21) === 0 during OCA BOM import. In 3-frame UCID 5158590124-02, Frame #2 had 2x 453154-B21 under 2x 876852-B21 (ratio 1.0) and stayed factory-integrated; in 2-frame UCID 5158592304-01, 1x 453154-B21 under 2x 876852-B21 (ratio 0.5) per frame caused OCA to eject 453154-B21 into 2 extra Ad-Hoc containers (final export stripped both 453154-B21 0D1 rows and merged 1+1 -> 2 in Ad-Hoc). For 2 total 453154-B21 across 2 frames, consolidate 2x under one FLM container or place 2x 453154-B21 (without 0D1) directly in Ad-Hoc #1 for upload. Always number FLM Config Names sequentially (#1, #2, #3).
   - **Affected SKU**: `453154-B21` | **Required Dependency**: `876852-B21`

5. **[LEARN_SYNERGY_4PORT_FLM_RING_AND_MGMT_CABLING_20261125] Synergy_4Port_Frame_Link_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_4Port_Frame_Link_Module CTO Server`):
   - **Rule**: HPE Synergy 4-Port Frame Link Module (876852-B21) exposes 4 SFP+ cages (1x LINK, 1x MGMT, 2x reserved) and ships with 0 cables or transceivers. Inter-frame HA management ring requires 0 (1-frame, internal midplane), 2 (2-frame), or 3 (3-frame) 10GbE SFP+ LINK cables (e.g. 487655-B21 3m DAC / 537963-B21 5m DAC or 455883-B21 SR + OM4). Legacy CAT6A FLM cables (861412-B21 / 861413-B21) cannot terminate directly in 876852-B21 SFP+ cages without 2x 813874-B21 10GBase-T SFP+ adapters per cable. External MGMT LAN uplinks are always 2 per entire management ring regardless of frame count (e.g. 2x 453154-B21 1G SFP RJ45, valid on MGMT ports only).
   - **Affected SKU**: `876852-B21` | **Required Dependency**: `487655-B21`


## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)

### Component Mutual Exclusion Rules

1. **[Transceivers]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (30)**: `QK724A`, `R6B10A`, `834972-B21`, `834972-B22`, `834972-B23`, `834972-B24`, `834972-B25`, `834972-B26`, `834972-B27`, `834972-B28`, `834973-B21`, `834973-B22`, `834973-B23`, `834973-B24`, `834973-B25`, `AJ716B`, `AJ717A`, `AP783A`, `AW538A`, `H6Z29A`, `JD093B`, `P9H29A`, `P9H32A`, `Q2R27A`, `Q2R31A`, `QK725A`, `R6B11A`, `R6B12A`, `R6B13A`, `R6B21A`

2. **[Transceivers]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `JD095C`, `JD096C`

## ⚠️ 4. Discontinued & Obsolete SKUs Registry

*No discontinued or reinstated SKUs detected for Synergy_4Port_Frame_Link_Module. All cataloged SKUs are active.*

### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)

*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*

| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |
|---|---|---|---:|---|:---:|---|
| `R6B10A` | HPE B-series 16Gb SFP+ Short Wave 1-pack Secure Transceiver | Networking | $1,946 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `AJ716B` | HPE B-series 8Gb Shortwave Fibre Channel 1 Pack SFP+ Transceiver | Networking | $185 | 09/30/2026 | 0.00% | ⚠️ Approaching EOL (09/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `AP783A` | HPE C-series 10GbE Short Range SFP+ Transceiver | Networking | $2,428 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |

## 📊 5b. Category-Level Trends & Significant Price Adjustments

### Category Portfolio Delta & Planning Intelligence

| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |
|---|---:|---:|---:|---:|---:|---|
| **Chassis** | 1 | 0 | 1 | 0 | 0 | 🔄 Attributes/specifications updated (1 SKUs) |
| **Networking** | 40 | 0 | 40 | 0 | 0 | 🔄 Attributes/specifications updated (40 SKUs) |
| **Cables & Enablement Kits** | 21 | 0 | 21 | 0 | 0 | 🔄 Attributes/specifications updated (21 SKUs) |

### High-Impact Price Adjustments (Drops $\ge 10\%$ and Major Moves)

| Product # | Description | Category | Previous Price | Current Price | Delta (USD) | Change (%) | Movement Type |
|---|---|---|---:|---:|---:|---:|---|
| `R6B12A` | HPE B-series 32Gb SFP28 Short Wave 1-pack Secure Transceiver | Networking | $2,691 | $2,960 | $269 | **+10.0%** | 📈 PRICE_INCREASE |
| `R6B13A` | HPE B-series 32Gb SFP28 Long Wave 10km 1-pack Secure Transceiver | Networking | $8,838 | $9,722 | $884 | **+10.0%** | 📈 PRICE_INCREASE |

## 🔄 5. Recent Attribute & Specification Modifications Log

| Timestamp | Source | SKU | Attribute | Old Value | New Value | Detail |
|-----------|--------|-----|-----------|-----------|-----------|--------|
| 2026-12-04 | Hardware | `876852-B21` | Start Date | N/A | **09/03/2019** | Start Date: "N/A" → "09/03/2019" |
| 2026-12-04 | Hardware | `876852-B21` | Discontinued Date | N/A | **09/30/2032** | Discontinued Date: "N/A" → "09/30/2032" |
| 2026-12-04 | Hardware | `876852-B21` | Lead Time | N/A | **3 days** | Lead Time: "N/A" → "3 days" |
| 2026-12-04 | Hardware | `876852-B21` | Lead Time Source | Not published by OCA | **OCA candidate estimate** | Lead Time Source: "Not published by OCA" → "OCA candidate estimate" |
| 2026-12-04 | Hardware | `876852-B21` | Lead Time Days | N/A | **3** | Lead Time Days: "N/A" → "3" |
| 2026-12-04 | Hardware | `876852-B21` | Speed Tier | Unpublished | **OCA Estimate** | Speed Tier: "Unpublished" → "OCA Estimate" |
| 2026-12-04 | Hardware | `813874-B21` | Lead Time | 3 | **4** | Lead Time: "3" → "4" |
| 2026-12-04 | Hardware | `813874-B21` | Lead Time Days | 3 | **4** | Lead Time Days: "3" → "4" |
| 2026-12-04 | Hardware | `813874-B21` | Vendor Attributes | {"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-04 | Hardware | `R6B12A` | Vendor Attributes | {"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2691,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2960,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2691,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2960,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-04 | Hardware | `R6B13A` | Vendor Attributes | {"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8838,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":9722,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8838,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":9722,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-04 | Hardware | `AJ837A` | Lead Time | 4 | **3** | Lead Time: "4" → "3" |
| 2026-12-04 | Hardware | `AJ837A` | Lead Time Days | 4 | **3** | Lead Time Days: "4" → "3" |
| 2026-12-04 | Hardware | `AJ837A` | Vendor Attributes | {"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-04 | Hardware | `AJ835A` | Lead Time | 4 | **14** | Lead Time: "4" → "14" |
| 2026-12-04 | Hardware | `AJ835A` | Lead Time Days | 4 | **14** | Lead Time Days: "4" → "14" |
| 2026-12-04 | Hardware | `AJ835A` | Speed Tier | Fast-Ship Certified (<=7d) | **Standard Delivery (8-30d)** | Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)" |
| 2026-12-04 | Hardware | `AJ835A` | Vendor Attributes | {"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-04 | Hardware | `QK733A` | Lead Time | 4 | **14** | Lead Time: "4" → "14" |
| 2026-12-04 | Hardware | `QK733A` | Lead Time Days | 4 | **14** | Lead Time Days: "4" → "14" |
| 2026-12-04 | Hardware | `QK733A` | Speed Tier | Fast-Ship Certified (<=7d) | **Standard Delivery (8-30d)** | Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)" |
| 2026-12-04 | Hardware | `QK733A` | Vendor Attributes | {"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-04 | Hardware | `QK735A` | Lead Time | 8 | **14** | Lead Time: "8" → "14" |
| 2026-12-04 | Hardware | `QK735A` | Lead Time Days | 8 | **14** | Lead Time Days: "8" → "14" |
| 2026-12-04 | Hardware | `QK735A` | Vendor Attributes | {"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |

### Current Scrape SKU Attribute Deltas

| SKU | Source | Diff Status | Attribute Changes (Old → New) |
|-----|--------|-------------|-------------------------------|
| `876852-B21` | Hardware | ATTRIBUTE_CHANGED | Start Date: "(None)" → "09/03/2019"; Discontinued Date: "(None)" → "09/30/2032"; Lead Time: "(None)" → "3 days"; Lead Time Source: "Not published by OCA" → "OCA candidate estimate"; Lead Time Days: "(None)" → "3"; Speed Tier: "Unpublished" → "OCA Estimate" |
| `813874-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "4"; Lead Time Days: "3" → "4"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `R6B12A` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2691,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2960,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `R6B13A` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8838,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":9722,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AJ837A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AJ835A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `QK733A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `QK735A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "8" → "14"; Lead Time Days: "8" → "14"; Vendor Attributes: "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |

## 🧩 6. Same-Product CTO Variant Matrix

| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |
|--------------------|----------------|------------|-------------|--------------|
| **Synergy_4Port_Frame_Link_Module** | Synergy | General | Management Module | `876852-B21` |

### Structural Field & Evidence Coverage

- **Row Types**: BASE_SYSTEM: 1, HARDWARE_OPTION: 61
- **Price States**: PRICED: 61, UNPRICED: 1
- **Lead-Time Measurement**: Numeric Days: 36, ETA Date Only: 0, Unpublished: 26
- **Visibility Coverage**: VISIBLE: 30, SELECTOR_HIDDEN: 32

## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence

### Confirmed Component Delivery SLAs

| Product # | Description | Category | Lead Time | Channel Status |
|---|---|---|---:|---|
| `876852-B21` | HPE Synergy 4-port Frame Link Module [876852-B21] | Chassis | 3 days | Available in OCA product catalog |
| `455886-B21` | HPE BladeSystem c-Class 10Gb SFP+ LR Transceiver | Networking | 3 | Available |
| `813874-B21` | HPE 10GBase-T SFP+ Transceiver | Networking | 4 | Available |
| `455883-B21` | HPE BladeSystem c-Class 10Gb SFP+ SR Transceiver | Networking | 8 | Available |
| `JD092B` | HPE Networking X130 10G SFP+ LC SR Transceiver | Networking | 13 | Available |
| `JD094B` | HPE Networking X130 10G SFP+ LC LR Transceiver | Networking | 13 | Available |
| `JG234A` | HPE Networking X130 10G SFP+ LC ER 40km Transceiver | Networking | 13 | Available |
| `QK724A` | HPE B-series 16Gb SFP+ Short Wave Transceiver | Networking | 3 | Not published by OCA |
| `R6B10A` | HPE B-series 16Gb SFP+ Short Wave 1-pack Secure Transceiver | Networking | 3 | Not published by OCA |
| `JD093B` | HPE X130 10G SFP+ LC LRM Transceiver | Networking | 5 | Obsolete (OB) |
| `R6B12A` | HPE B-series 32Gb SFP28 Short Wave 1-pack Secure Transceiver | Networking | 4 | Not published by OCA |
| `R6B13A` | HPE B-series 32Gb SFP28 Long Wave 10km 1-pack Secure Transceiver | Networking | 4 | Not published by OCA |
| `487655-B21` | HPE BladeSystem c-Class 10GbE SFP+ to SFP+ 3m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `537963-B21` | HPE BladeSystem c-Class 10GbE SFP+ to SFP+ 5m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `JC784C` | HPE Networking X240 10G SFP+ 7m DAC Cable | Cables & Enablement Kits | 13 | Available |
| `JD097C` | HPE Networking X240 10G SFP+ SFP+ 3m DAC Cable | Cables & Enablement Kits | 13 | Available |
| `JG081C` | HPE Networking X240 10G SFP+ SFP+ 5m DAC Cable | Cables & Enablement Kits | 13 | Available |
| `JD095C` | HPE Networking X240 10G SFP+ SFP+ 0.65m DAC Cable | Networking | 13 | Not published by OCA |
| `JD096C` | HPE Networking X240 10G SFP+ SFP+ 1.2m DAC Cable | Networking | 13 | Not published by OCA |
| `AJ833A` | HPE LC to LC Multi-mode OM3 2-Fiber 0.5m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 3 | Available |
| `AJ836A` | HPE LC to LC Multi-mode OM3 2-Fiber 5.0m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 3 | Available |
| `AJ837A` | HPE LC to LC Multi-mode OM3 2-Fiber 15.0m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 3 | Available |
| `AJ838A` | HPE LC to LC Multi-mode OM3 2-Fiber 30.0m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 3 | Available |
| `AJ839A` | HPE LC to LC Multi-mode OM3 2-Fiber 50.0m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 3 | Available |
| `AJ834A` | HPE LC to LC Multi-mode OM3 2-Fiber 1.0m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 4 | Available |
| `AJ835A` | HPE LC to LC Multi-mode OM3 2-Fiber 2.0m 1-Pack Fiber Optic Cable | Cables & Enablement Kits | 14 | Available |
| `QK732A` | HPE Premier Flex LC/LC Multi-mode OM4 2 Fiber 1m Cable | Cables & Enablement Kits | 3 | Available |
| `QK737A` | HPE Premier Flex LC/LC Multi-mode OM4 2 Fiber 50m Cable | Cables & Enablement Kits | 3 | Available |
| `QK733A` | HPE Premier Flex LC/LC Multi-mode OM4 2 Fiber 2m Cable | Cables & Enablement Kits | 14 | Available |
| `QK734A` | HPE Premier Flex LC/LC Multi-mode OM4 2 Fiber 5m Cable | Cables & Enablement Kits | 14 | Available |
*... [6 additional supply chain records omitted for brevity]*

### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)

*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*

| Product # | Description | Category | Lead Time Status | Presales Action |
|---|---|---|:---:|---|
| `AW538A` | HPE B-series 8Gb Extended Long Wave 25km Fibre Channel SFP+ Transceiver 1 Pack | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `H6Z29A` | HPE B-series 16Gb LW 25km FC SFP 1-pack Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P9H29A` | HPE B-Series 32Gb SFP28 Long Wave 1-pack Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `Q2R27A` | HPE B-series 4x32Gb 1-pack Short Wave QSFP Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `Q2R31A` | HPE B-series 4x32Gb 1-pack Long Wave 2km QSFP Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R6B11A` | HPE B-series 16Gb SFP+ Long Wave 10km 1-pack Secure Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R6B21A` | HPE B-series 16Gb SFP+ Extended Long Wave 25km 1-pack Secure Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |

