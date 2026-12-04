# HPE SY100Gb_F32_Module — Synchronized Catalog Knowledge

**Target Product**: `SY100Gb_F32_Module`

**Scope Identity**: `HPE/NETWORKING/Synergy/General/SY100Gb_F32_Module`

**Sync Timestamp**: 2026-12-04T07:29:07.053Z

**Total Verified SKUs**: `143` (`141` Hardware + `2` Services)

**Total Synced KnowledgeDeltas**: `29`

This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.

---

## 🚀 Executive Delta & Recent Change Summary

| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |
|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|
| **Hardware Components** | 141 | 1 | 0 | 12 | 1 | 1 | **CERTIFIED** |
| **Support Services & SLAs** | 2 | 0 | 0 | 1 | 0 | 0 | **CERTIFIED** |
| **Total Portfolio** | **143** | **1** | **0** | **13** | **1** | **1** | **ACTIVE** |


## Owned component capture scope

Observed 2026-12-03T13:47:05.457Z. Component base SKU: 867796-B21. Owner: 100Gb Virtual #1. Parent base SKU: P51174-B21. Coverage is limited to the component menu.

The observed ownership path runs through P51174-B21 → 867796-B21.

Service scope: OBSERVED_SELECTED_SERVICES_ONLY. Unexecuted: alternative service types, terms and tiers; parent-level support changes. Missing prices remain unknown.


## Configured child menus

OBSERVED_CONFIGURED_CHILD_MENUS.  Other selector states require separate observation.

## 🧱 Product Capability Manifest & Physical Envelope (SY100Gb_F32_Module)

| Attribute | Certified Specification |
|---|---|
| **Platform & Form Factor** | `HPE Synergy Virtual Connect undefined` (Synergy Interconnect Bay) |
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

## 🎯 3. Chassis & Solution-Type Gotchas (SY100Gb_F32_Module)

1. **[LEARN_SY100GB_F32_MODULE_WORKFLOW_DUAL_PUBLICATION_ADVISORY_20261029] SY100Gb_F32_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `SY100Gb_F32_Module CTO Server`):
   - **Rule**: Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Google Sheets is not a supported NotebookLM Drive source. A recent upload timestamp does not refresh old vendor observations.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

2. **[LEARN_SY100GB_F32_MODULE_WORKFLOW_SOURCE_RETIREMENT_ADVISORY_20261029] SY100Gb_F32_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `SY100Gb_F32_Module CTO Server`):
   - **Rule**: Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata before removing only managed stale catalog snapshots. Preserve QuickSpecs, separate learnings, shared enclosure/fabric sources and unrelated documents. Inventory absence is not authority to remove another product source.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

3. **[LEARN_SY100GB_F32_MODULE_WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY_20261029] SY100Gb_F32_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `SY100Gb_F32_Module CTO Server`):
   - **Rule**: Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending dated vendor evidence; resolve contradictions before promoting hardware dependencies. Conflicting quantity claims require dated evidence for this exact product and selector state.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

4. **[LEARN_SY100GB_F32_MODULE_SUPPORT_PRICING_UPDATE_20261102] SY100Gb_F32_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `SY100Gb_F32_Module CTO Server`):
   - **Rule**: HPE Virtual Connect SE 100Gb F32 Module for Synergy Support (HU4B2A3 Z1R, under HU4B2A3 3Y Tech Care Basic) list price updated in November 2026 OCA catalog from .00 to .00 USD (+.00 / +5.04% per module).
   - **Affected SKU**: `HU4B2A3 Z1R` | **Required Dependency**: `N/A`

5. **[LEARN_SY100GB_F32_ICL_STACKING_AND_CAGE_BUDGET_20261125] SY100Gb_F32_Module** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `SY100Gb_F32_Module CTO Server`):
   - **Rule**: HPE VC SE 100Gb F32 Module (867796-B21) ships with 0 cables/optics and exposes 4x 300Gb CXP28 ICL ports (L1-L4) + 8x 100Gb QSFP28 ports (Q1-Q6 uplinks, Q7-Q8 stacking). Full 50Gb operation requires 2x 300Gb ICL cables per 50Gb satellite ILM (867793-B21, populated L1 then L2; 1x/ILM degrades to 25Gb); never mix LSZH (876680/876689/876692/876698-B21) and Plenum (P64635/P64638/P64641-B21) ICL jackets in one Logical Enclosure. Each redundant F32 master pair mandates 2x external 100Gb QSFP28 stacking links (Q7-Q7, Q8-Q8 via 845406-B21/845408-B21/845410-B21/845414-B21 or SR4+MPO) across 1-, 2-, and 3-frame builds; BiDi optics (845972-B21/P90358-B21/841716-B21) are prohibited in Q7/Q8. Total QSFP28 stacking + uplink endpoints must not exceed 8 cages per F32.
   - **Affected SKU**: `867796-B21` | **Required Dependency**: `845406-B21`


## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)

### Component Mutual Exclusion Rules

1. **[Interconnect Addons and Options]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (62)**: `487655-B21`, `C7533A`, `C7535A`, `C7537A`, `C7542A`, `G9Q68A`, `487649-B21`, `487652-B21`, `498385-B21`, `498385-B22`, `498385-B23`, `498385-B24`, `498385-B25`, `538272-B21`, `670759-B21`, `670759-B22`, `670759-B23`, `670759-B24`, `670759-B25`, `712495-B21`, `712497-B21`, `720196-B21`, `720205-B21`, `720208-B21`, `721067-B21`, `721070-B21`, `721073-B21`, `730907-B21`, `804095-B21`, `804098-B21`, `804101-B21`, `804104-B21`, `804107-B21`, `804110-B21`, `804155-B21`, `808722-B21`, `808722-B22`, `808722-B23`, `808722-B24`, `808722-B25`, `808722-B26`, `808722-B27`, `808722-B28`, `845412-B21`, `861412-B21`, `861413-B21`, `861414-B21`, `C7536A`, `J9283B`, `JC784C`, `JD095C`, `JD096C`, `JD097C`, `JG081C`, `JG326A`, `JG327A`, `JG328A`, `JG329A`, `JG330A`, `JG331A`, `QK702A`, `QK736A`

2. **[Interconnect Addons and Options]**: Product is obsolete
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `AP784A`, `AP785A`

3. **[Interconnect Addons and Options]**: License not compatible for selected VC.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `N3R43A`

## ⚠️ 4. Discontinued & Obsolete SKUs Registry

### Fully Discontinued & Delisted SKUs

| SKU | Description | Status | Discontinued Date | Last Known Price | Successor SKU | Tracking |
|-----|-------------|--------|-------------------|------------------|---------------|----------|
| `AJ718A` | HPE 8Gb Short Wave Fibre Channel SFP+ 1 Pack Transceiver | **REINSTATED** | 2026-11-11 | $180.00 | None | STOPPED_AFTER_REMOVAL |
| `P06584-B21` | HPE Synergy VC 100Gb F32 Interconnect CTO Module | **DISCONTINUED** | 2026-10-30 | $5400.00 | None | STOPPED_AFTER_REMOVAL |

### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)

*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*

| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |
|---|---|---|---:|---|:---:|---|
| `AJ718A` | HPE 8Gb Short Wave Fibre Channel SFP+ 1 Pack Transceiver | Networking | $180 | 12/31/2026 | +100.00% | ⚠️ Approaching EOL (12/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `K2Q21A` | HPE C-series 3M Passive Copper SFP+ Cable | Cables & Enablement Kits | $467 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `K2Q22A` | HPE C-series 5M Passive Copper SFP+ Cable | Cables & Enablement Kits | $535 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `QK701A` | HPE C-series SFP+ to SFP+ Active Copper 7.0m Direct Attach Cable | Cables & Enablement Kits | $1,216 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `QK702A` | HPE C-series SFP+ to SFP+ Active Copper 10.0m Direct Attach Cable | Accessories & Infrastructure | $1,459 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |

## 📊 5b. Category-Level Trends & Significant Price Adjustments

### Category Portfolio Delta & Planning Intelligence

| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |
|---|---:|---:|---:|---:|---:|---|
| **Chassis** | 1 | 0 | 1 | 0 | 0 | 🔄 Attributes/specifications updated (1 SKUs) |
| **Networking** | 30 | 1 | 29 | 0 | 0 | ✨ Portfolio expanding (+1 new options) |
| **Cables & Enablement Kits** | 46 | 0 | 46 | 0 | 0 | 🔄 Attributes/specifications updated (46 SKUs) |
| **Accessories & Infrastructure** | 62 | 0 | 62 | 0 | 0 | 🔄 Attributes/specifications updated (62 SKUs) |
| **Software & Licenses** | 2 | 0 | 2 | 0 | 0 | 🔄 Attributes/specifications updated (2 SKUs) |

### High-Impact Price Adjustments (Drops $\ge 10\%$ and Major Moves)

| Product # | Description | Category | Previous Price | Current Price | Delta (USD) | Change (%) | Movement Type |
|---|---|---|---:|---:|---:|---:|---|
| `AJ718A` | HPE 8Gb Short Wave Fibre Channel SFP+ 1 Pack Transceiver | Networking | New Addition | $180 | $180 | **+100.0%** | ✨ NEW_OPTION |
| `867796-B21` | HPE Virtual Connect SE 100Gb F32 Module for Synergy [867796-B21] | Chassis | $3,200 | $23,527 | $20,327 | **+635.2%** | 📈 PRICE_INCREASE |

## 🔄 5. Recent Attribute & Specification Modifications Log

| Timestamp | Source | SKU | Attribute | Old Value | New Value | Detail |
|-----------|--------|-----|-----------|-----------|-----------|--------|
| 2026-12-03 | Hardware | `K2Q46A` | Lead Time Days | 14 | **4** | Lead Time Days: "14" → "4" |
| 2026-12-03 | Hardware | `K2Q46A` | Speed Tier | Standard Delivery (8-30d) | **Fast-Ship Certified (<=7d)** | Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)" |
| 2026-12-03 | Hardware | `K2Q46A` | Vendor Attributes | {"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":800,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":800,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":800,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":800,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-03 | Hardware | `QK733A` | Lead Time | 4 | **14** | Lead Time: "4" → "14" |
| 2026-12-03 | Hardware | `QK733A` | Lead Time Days | 4 | **14** | Lead Time Days: "4" → "14" |
| 2026-12-03 | Hardware | `QK733A` | Speed Tier | Fast-Ship Certified (<=7d) | **Standard Delivery (8-30d)** | Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)" |
| 2026-12-03 | Hardware | `QK733A` | Vendor Attributes | {"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-03 | Hardware | `QK735A` | Lead Time | 8 | **14** | Lead Time: "8" → "14" |
| 2026-12-03 | Hardware | `QK735A` | Lead Time Days | 8 | **14** | Lead Time Days: "8" → "14" |
| 2026-12-03 | Hardware | `QK735A` | Vendor Attributes | {"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-03 | Hardware | `C7536A` | Lead Time | 3 | **8** | Lead Time: "3" → "8" |
| 2026-12-03 | Hardware | `C7536A` | Lead Time Days | 3 | **8** | Lead Time Days: "3" → "8" |
| 2026-12-03 | Hardware | `C7536A` | Speed Tier | Fast-Ship Certified (<=7d) | **Standard Delivery (8-30d)** | Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)" |
| 2026-12-03 | Hardware | `C7536A` | Vendor Attributes | {"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":21,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"} | **{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":21,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}** | Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":21,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":21,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| 2026-12-03 | Hardware | `AP784A` | Description | HP C-Series SFP+ to SFP+ Copper 3.0m Direct Attach Cable                       Product is obsolete: AP784A ($c) | **HP C-Series SFP+ to SFP+ Copper 3.0m Direct Attach Cable** | Description: "HP C-Series SFP+ to SFP+ Copper 3.0m Direct Attach Cable                       Product is obsolete: AP784A ($c)" → "HP C-Series SFP+ to SFP+ Copper 3.0m Direct Attach Cable" |
| 2026-12-03 | Hardware | `AP784A` | Rule/Note | Product is obsolete; AP784A conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints) | **Product is obsolete: AP784A ($c)** | Rule/Note: "Product is obsolete; AP784A conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: AP784A ($c)" |
| 2026-12-03 | Hardware | `AP785A` | Description | HP C-Series SFP+ to SFP+ Copper 5.0m Direct Attach Cable                       Product is obsolete: AP785A ($c) | **HP C-Series SFP+ to SFP+ Copper 5.0m Direct Attach Cable** | Description: "HP C-Series SFP+ to SFP+ Copper 5.0m Direct Attach Cable                       Product is obsolete: AP785A ($c)" → "HP C-Series SFP+ to SFP+ Copper 5.0m Direct Attach Cable" |
| 2026-12-03 | Hardware | `AP785A` | Rule/Note | Product is obsolete; AP785A conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints) | **Product is obsolete: AP785A ($c)** | Rule/Note: "Product is obsolete; AP785A conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: AP785A ($c)" |
| 2026-11-11 | Services | `R3P67AAE` | Discontinued Date | 09/30/2027 | **10/31/2027** | Discontinued Date: "09/30/2027" → "10/31/2027" |
| 2026-11-11 | Services | `HU4D5A5#Z1R` | Vendor Attributes | {"Evidence Scope":"Observed selected service; alternatives not enumerated","Owner Configuration":"CE45087D126BB28FD3A232EBB77B29B2"} | **{"Evidence Scope":"Observed selected service; alternatives not enumerated","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A"}** | Vendor Attributes: "{"Evidence Scope":"Observed selected service; alternatives not enumerated","Owner Configuration":"CE45087D126BB28FD3A232EBB77B29B2"}" → "{"Evidence Scope":"Observed selected service; alternatives not enumerated","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A"}" |
| 2026-11-11 | Services | `R3P67AAE` | Component Role | N/A | **Operating System / License** | Component Role: "N/A" → "Operating System / License" |
| 2026-11-11 | Services | `R3P67AAE` | Vendor Attributes | {"listPrice":2999} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2999,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"listPrice":2999}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2999,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-11-11 | Services | `HU4D5A5#Z1R` | Component Role | N/A | **Service & Support** | Component Role: "N/A" → "Service & Support" |
| 2026-11-11 | Services | `HU4D5A5#Z1R` | Vendor Attributes | {"Evidence Scope":"Observed selected service; alternatives not enumerated","Owner Configuration":"CE45087D126BB28FD3A232EBB77B29B2"} | **{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}** | Vendor Attributes: "{"Evidence Scope":"Observed selected service; alternatives not enumerated","Owner Configuration":"CE45087D126BB28FD3A232EBB77B29B2"}" → "{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}" |
| 2026-12-03 | Services | `HU4D5A5#Z1R` | Vendor Attributes | {"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"} | **{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"A527578D8F6AA7371FBAA20964EE0B20","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}** | Vendor Attributes: "{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}" → "{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"A527578D8F6AA7371FBAA20964EE0B20","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}" |

### Current Scrape SKU Attribute Deltas

| SKU | Source | Diff Status | Attribute Changes (Old → New) |
|-----|--------|-------------|-------------------------------|
| `867796-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Start Date: "(None)" → "07/01/2019"; Discontinued Date: "(None)" → "11/30/2027"; Lead Time: "(None)" → "3 days"; Lead Time Source: "Not published by OCA" → "OCA candidate estimate"; Lead Time Days: "(None)" → "3"; Speed Tier: "Unpublished" → "OCA Estimate" |
| `813874-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "4"; Lead Time Days: "3" → "4"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AJ718A` | Hardware | ADDED | New SKU introduced |
| `845416-B21` | Hardware | ATTRIBUTE_CHANGED | Discontinued Date: "08/31/2027" → "08/31/2028" |
| `AJ837A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":162,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `QK729A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":719,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":719,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `845424-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4302,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4302,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AJ835A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":95,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `K2Q46A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":800,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":800,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `QK733A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":130,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `QK735A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "8" → "14"; Lead Time Days: "8" → "14"; Vendor Attributes: "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `C7536A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "8"; Lead Time Days: "3" → "8"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":21,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":21,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AP784A` | Hardware | ATTRIBUTE_CHANGED | Description: "HP C-Series SFP+ to SFP+ Copper 3.0m Direct Attach Cable                       Product is obsolete: AP784A ($c)" → "HP C-Series SFP+ to SFP+ Copper 3.0m Direct Attach Cable"; Rule/Note: "Product is obsolete; AP784A conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: AP784A ($c)" |
| `AP785A` | Hardware | ATTRIBUTE_CHANGED | Description: "HP C-Series SFP+ to SFP+ Copper 5.0m Direct Attach Cable                       Product is obsolete: AP785A ($c)" → "HP C-Series SFP+ to SFP+ Copper 5.0m Direct Attach Cable"; Rule/Note: "Product is obsolete; AP785A conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: AP785A ($c)" |
| `HU4D5A5#Z1R` | Services | ATTRIBUTE_CHANGED | Vendor Attributes: "{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"40DFBA5F21575295DAD5FE86F2C55A9A","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}" → "{"Evidence Scope":"Observed selected service; alternatives not enumerated","leadTime":"Unpublished","lifecycleCanonical":"Active","Owner Configuration":"A527578D8F6AA7371FBAA20964EE0B20","priceState":"UNPRICED","priceStatus":"UNPRICED","rowType":"SUPPORT_SERVICE"}" |

## 🧩 6. Same-Product CTO Variant Matrix

| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |
|--------------------|----------------|------------|-------------|--------------|
| **SY100Gb_F32_Module** | Synergy | General | Interconnect Module | `867796-B21` |

## ⭐ 8. Vendor Recommended & Preferred Hardware Options

| Product # | Description | Category | Recommendation Badge | List Price (USD) | Lead Time |
|---|---|---|:---:|---:|---|
| `867796-B21` | HPE Virtual Connect SE 100Gb F32 Module for Synergy [867796-B21] | Chassis | **Recommended** | $23,527 | 3 days |

### Structural Field & Evidence Coverage

- **Row Types**: BASE_SYSTEM: 1, HARDWARE_OPTION: 139, INTERNAL_CONFIGURATION: 1, SOFTWARE_SUBSCRIPTION: 1, SUPPORT_SERVICE: 1
- **Price States**: PRICED: 117, UNPRICED: 26
- **Lead-Time Measurement**: Numeric Days: 79, ETA Date Only: 0, Unpublished: 64
- **Visibility Coverage**: VISIBLE: 78, SELECTOR_HIDDEN: 65

## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence

### Confirmed Component Delivery SLAs

| Product # | Description | Category | Lead Time | Channel Status |
|---|---|---|---:|---|
| `867796-B21` | HPE Virtual Connect SE 100Gb F32 Module for Synergy [867796-B21] | Chassis | 3 days | Available in OCA product catalog |
| `720187-B21` | HPE BladeSystem c-Class 40Gb QSFP+ MPO SR4 100m Transceiver | Networking | 4 | Available |
| `841716-B21` | HPE 40Gb QSFP+ Bidirectional Transceiver | Networking | 3 | Available |
| `882251-B21` | HPE Synergy 100GbE/4x25GbE/4x32GbFC QSFP28 Transceiver | Networking | 3 | Available |
| `845966-B21` | HPE 100Gb QSFP28 MPO SR4 100m Transceiver | Networking | 4 | Available |
| `845970-B21` | HPE QSFP28 to SFP28 Adapter | Networking | 14 | Available |
| `845972-B21` | HPE 100Gb QSFP28 Bidirectional Transceiver | Networking | 60 | Obsolete (OB) |
| `JG661A` | HPE Networking X140 40G QSFP+ LC LR4 SM 10km 1310nm Transceiver | Networking | 78 | Available |
| `JH234A` | HPE Networking X242 40G QSFP+ to QSFP+ 1m Direct Attach Copper Cable | Networking | 13 | Available |
| `JH235A` | HPE Networking X242 40G QSFP+ to QSFP+ 3m Direct Attach Copper Cable | Networking | 13 | Available |
| `JH236A` | HPE Networking X242 40G QSFP+ to QSFP+ 5m Direct Attach Copper Cable | Networking | 13 | Available |
| `455886-B21` | HPE BladeSystem c-Class 10Gb SFP+ LR Transceiver | Networking | 3 | Available |
| `813874-B21` | HPE 10GBase-T SFP+ Transceiver | Networking | 4 | Available |
| `844483-B21` | HPE 25Gb SFP28 to SFP28 7m Active Optical Cable | Networking | 3 | Available |
| `E7Y09A` | HPE 16Gb SFP+ Short Wave 1-pack Industrial Extended Transceiver | Networking | 3 | Available |
| `E7Y10A` | HPE 16Gb SFP+ Short Wave 1-pack Commercial Transceiver | Networking | 3 | Available |
| `455883-B21` | HPE BladeSystem c-Class 10Gb SFP+ SR Transceiver | Networking | 8 | Available |
| `845398-B21` | HPE 25Gb SFP28 SR 100m Transceiver | Networking | 4 | Available |
| `AJ718A` | HPE 8Gb Short Wave Fibre Channel SFP+ 1 Pack Transceiver | Networking | 8 | Direct Ship (DS) |
| `JG234A` | HPE Networking X130 10G SFP+ LC ER 40km Transceiver | Networking | 13 | Available |
| `P9H30A` | HPE 32Gb SFP28 Short Wave Commercial Temperature Transceiver | Networking | 14 | Available |
| `537963-B21` | HPE BladeSystem c-Class 10GbE SFP+ to SFP+ 5m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `720211-B21` | HPE BladeSystem c-Class 40G QSFP+ to QSFP+ 15m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `721064-B21` | HPE BladeSystem c-Class 40G QSFP+ to 4x10G SFP+ 3m Direct Attach Copper Splitter Cable | Cables & Enablement Kits | 3 | Available |
| `721076-B21` | HPE BladeSystem c-Class QSFP+ to 4x10G SFP+ 15m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845406-B21` | HPE 100Gb QSFP28 to QSFP28 3m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `845408-B21` | HPE 100Gb QSFP28 to QSFP28 5m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `845410-B21` | HPE 100Gb QSFP28 to QSFP28 7m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845414-B21` | HPE 100Gb QSFP28 to QSFP28 15m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845416-B21` | HPE 100Gb QSFP28 to 4x25Gb SFP28 3m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
*... [49 additional supply chain records omitted for brevity]*

### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)

*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*

| Product # | Description | Category | Lead Time Status | Presales Action |
|---|---|---|:---:|---|
| `JH673A` | HPE Networking X150 100G QSFP28 CWDM4 2km SM Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `JL310A` | HPE Aruba Networking 100G QSFP28 LC LR4 10km SMF 2-strand Transceiver | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |

