# HPE DL380_Gen11 — Synchronized Catalog Knowledge

**Target Product**: `DL380_Gen11`

**Scope Identity**: `HPE/SERVER/ProLiant/Gen11/DL380_Gen11`

**Sync Timestamp**: 2026-12-07T07:39:05.012Z

**Total Verified SKUs**: `1645` (`974` Hardware + `671` Services)

**Total Synced KnowledgeDeltas**: `41`

This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.

---

## 🚀 Executive Delta & Recent Change Summary

| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |
|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|
| **Hardware Components** | 974 | 8 | 0 | 94 | 49 | 0 | **CERTIFIED** |
| **Support Services & SLAs** | 671 | 126 | 0 | 11 | 26 | 0 | **CERTIFIED** |
| **Total Portfolio** | **1645** | **134** | **0** | **105** | **75** | **0** | **ACTIVE** |


## Configured child menus

OBSERVED_CONFIGURED_CHILD_MENUS.  Other selector states require separate observation.

## 🧱 Product Capability Manifest & Physical Envelope (DL380_Gen11)

| Attribute | Certified Specification |
|---|---|
| **Platform & Form Factor** | `HPE ProLiant DL Gen11` (2U Rack) |
| **Compute & Expansion** | Max Sockets: `2` | OCP Slots: `2` | Base PCIe Slots: `3` | Max PSU Bays: `2` |
| **Memory Architecture** | `DDR5` | 8 ch/socket (2 DPC) | Max 16/socket (32 chassis) | Valid/socket: `[1, 2, 4, 6, 8, 12, 16]` |
| **Storage Bays** | maxFrontSffBays=24, baseSffBays=8 |
| **Default Support Policy** | `TECH_CARE_BASIC` (3Y) — SKU `HU4B2A3` |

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

## 🏛️ 2. Family & Generation Rules (ProLiant Gen11)

*No verified family/generation rules are registered for this product.*

## 🎯 3. Chassis & Solution-Type Gotchas (DL380_Gen11)

1. **[DELTA-1787856163365] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: When ordering P52534-B21 (DL380 Gen11 8SFF NC CTO), minimum 1 and maximum 16 memory DIMMs must be ordered per processor.
   - **Affected SKU**: `P52534-B21` | **Required Dependency**: `MEMORY_KIT_MIN1_MAX16`

2. **[DELTA-1787856163549] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Standalone SKU P64707-B21 constrained; must substitute factory-integrated P64707-F21 for CTO factory build.
   - **Affected SKU**: `P64707-B21` | **Required Dependency**: `P64707-F21`

3. **[DELTA-1787856163672] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Advisory: Selection of an Operating System is recommended for factory deployment.
   - **Affected SKU**: `P52534-B21` | **Required Dependency**: `N/A`

4. **[DELTA-1787856163759] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: When ordering MegaRAID controller P58335-B21, MegaRAID Tools cannot be used to configure legacy SmartRAID arrays.
   - **Affected SKU**: `P58335-B21` | **Required Dependency**: `P58335-B21`

5. **[DELTA_CLIC_81354632_DL380_GEN11] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: If P48832-B21 (Tri-Mode Splitter Cable) is selected, P48814-B21 (8SFF U.3 Premium Cage) is mandatory.
   - **Affected SKU**: `P48832-B21` | **Required Dependency**: `P48814-B21`

6. **[DELTA_CLIC_81354652_DL380_GEN11] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: If P02377-B21 / P01366-B21 (Capacitor/Battery) is selected, P48918-B21 (Storage Controller Enablement Cable Kit) is mandatory.
   - **Affected SKU**: `P02377-B21` | **Required Dependency**: `P48918-B21`

7. **[DELTA_CLIC_81355854_DL380_GEN11] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: HPE CLIC Rule 81355854: P51911-B21 (CPU1 to OCP2 x8) and P48830-B21 (CPU2 to OCP2 x8) are mutually exclusive and cannot be selected together on the same server; either kit alone is valid.
   - **Affected SKU**: `P51911-B21` | **Required Dependency**: `N/A`

8. **[DELTA_CLIC_81016755_DL380_GEN11] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: When 5+ PCIe cards are installed, P56073-B21 Primary Cable Kit is mandatory for Primary Riser Slot 1.
   - **Affected SKU**: `P48803-B21` | **Required Dependency**: `P56073-B21`

9. **[DELTA_CLIC_EU_LOT9_P35876_DL380_GEN11] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: When ordering Platinum PSUs (P38997-B21) on high-draw dual-socket configurations, P35876-B21 (CE Mark Removal Kit) is required for non-EU deployment, or upgrade to Titanium PSUs (P44712-B21).
   - **Affected SKU**: `P38997-B21` | **Required Dependency**: `P35876-B21`

10. **[DELTA_RAG_DEP_P02377-B21_P48918-B21_1787913302880] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: P02377-B21` or `P01366-B21` **mandates the inclusion of `P48918-B21
   - **Affected SKU**: `P02377-B21` | **Required Dependency**: `P48918-B21`

11. **[DELTA_RAG_DEP_P58335-B21_P48918-B21_1787913632019] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: P58335-B21`)** with the **Smart Storage Hybrid Capacitor (`P02377-B21`)** strictly requires `P48918-B21
   - **Affected SKU**: `P58335-B21` | **Required Dependency**: `P48918-B21`

12. **[DELTA_RAG_DEP_write-cach_P48918-B21_1787915281069] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: Selecting storage controller P58335-B21 write-cache backup requires enablement cable P48918-B21.
   - **Affected SKU**: `P58335-B21` | **Required Dependency**: `P48918-B21`

13. **[LEARN_DL380_GEN11_P71674_425_SMART_CHOICE_20261112] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: P71674-425 (EMEA DL380 Gen11 Smart Choice 4510 12c 1P 64GB-R 8SFF MR408i-o 2x960GB SSD 2x1000W PS) is absent from DL380_Gen11_Catalog.json and DL380 Gen11 CTO QuickSpecs (deferred to Smart Choice Supplemental QuickSpecs a50009219enw). Baseline fixed by title + chassis spec: Silver 4510 1P, 64GB-R, 8SFF, MR408i-o, 2x960GB SSD, 2x1000W PSU, 1Gb dedicated rear iLO 6 port, and a pre-selected primary NIC (distributor listings cite BCM5719 1Gb 4p OCP3 P51181-B21). In live OCA Customize, P71674-425 loads as 0 CPU/0GB with PSU error, auto-adds separately priced P47777-B21 ($5,999 MR416i-p despite built-in MR408i-o), P01366-B21 ($110), P48918-B21 ($38), P51181-B21 ($485), S7P77AAE ($750), AC114A ($210) totaling $19,425 vs $11,833 base, and fails CLIC with Rule 81016667 (use iQuote Universal / distributor). Use CTO -B21 bases for customizable DL380 Gen11 configurations.
   - **Affected SKU**: `P71674-425` | **Required Dependency**: `N/A`

14. **[LEARN_UNIVERSAL_NLM_READ_FAILOVER_AND_SYNC_PRESERVATION_20261114] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: Idempotent NotebookLM read RPCs (source list, source content, canary notebook query) MUST fail over from CDP to httpx via execNlmReadWithFallback() when CdpTransportError occurs. Transient CLI read/transport errors MUST NOT downgrade cloudSyncState from VERIFIED to FAILED when an active certifiedCatalogSourceIds publication already matches the current on-disk Catalog.json SHA-256.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

15. **[LEARN_UNIVERSAL_CAPTURE_RECEIPT_REBUILD_RECONCILIATION_20261114] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: Local catalog rebuild scripts (build_catalog.js, generate_xlsx.js) MUST invoke reconcileRebuiltCaptureReceipt() to refresh capture_receipt.json artifact hashes and counts only when raw_data/oca_raw_data_full.json SHA-256 matches the verified receipt rawSha256. Rebuilt receipts MUST fail closed when rawSha256 differs.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

16. **[LEARN_UNIVERSAL_QUARANTINE_SEMANTIC_REVALIDATION_20261114] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: Quarantined knowledge deltas MUST pass _checkSemanticExtractionIntegrity() (rejecting inverted discontinued-SKU dependencies, slash/disjunctive pairs misparsed as dependencies, and corrupted 6-digit SKU-prefix quantities) before promotion eligibility. Legacy quarantined deltas failing INV-230 re-validation MUST be pruned with append-only AUTO_REJECTED_BY_INV230_REVALIDATION records in knowledge_decisions.json.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

17. **[DELTA_CLIC_91001705_DL380_GEN11] DL380_Gen11** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380_Gen11 CTO Server`):
   - **Rule**: HPE CLIC Error Rule 91001705 (UCID 5158913418-01, Production KB 2.0.0 8716): HPE actively steers 1.6TB NVMe Mainstream MU SFF U.3 SSD P65007-B21 ($23,985) toward surplus High Performance MU SFF U.3 SSD P50227-B21 ($10,937, 3d LT) for immediate availability and -$13,048/drive pricing advantage.
   - **Affected SKU**: `P65007-B21` | **Required Dependency**: `P50227-B21`
   - 💡 **Human Engineer Rationale**: *"Steered replacement P50227-B21 is identical 1.6TB NVMe SFF BC U.3 MU tier (PM1735a High Performance), 3-day fast-ship lead time vs 4 days, and $13,048/drive cheaper in catalog."*


## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)

### Memory Technology & Density Mixing Constraints

1. **[Memory]**: 96GB Memory cannot be mixed with any other Memory.
   - **Gated Rule Type**: `MEMORY_MIXING`
   - **Affected SKUs (1)**: `P66675-F21`

2. **[Memory]**: Mixing of 3DS and Non 3DS not allowed
   - **Gated Rule Type**: `MEMORY_MIXING`
   - **Affected SKUs (1)**: `P69974-F21`

### Base Chassis & Form Factor Compatibility Gates

1. **[Factory Configuration Settings]**: EDSFF Bundle is supported with 12EDSFF CTO Server Only
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (2)**: `P56076-B21`, `P56075-B21`

2. **[Storage Devices]**: Gen5 Re timer card is supported with 12EDSFF CTO Server Only.
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (1)**: `P48833-B21`

3. **[Storage Devices]**: This Cable is supported with 8LFF CTO Server and 12LFF CTO Server Only.
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (1)**: `P56995-B21`

4. **[Storage Devices]**: 12EDSFF Drive Cage / Drives can be selected with 12EDSFF CTO Server only.
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (1)**: `P48808-B21`

5. **[Storage Devices]**: This Drive cage can be selected with 8LFF CTO Server and 12LFF CTO Server Only.
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (4)**: `P48809-B21`, `P48823-B21`, `P48826-B21`, `P51095-B21`

6. **[Storage Devices]**: This Drive cage can be selected with 8LFF CTO Server Only.
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (1)**: `P48812-B21`

7. **[Storage Devices]**: This Cable is supported with 8LFF CTO Server Only.
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (1)**: `P52150-B21`

### Mandatory Paired Enablement Kits & Interconnects

1. **[Power and Cooling]**: HPE 1600W -48VDC Pwr Cbl Lug Kit(P36877-B21) Supported only with HPE 1600W FS -48VDC Ht Plg PS Kit (P17023-B21).
   - **Gated Rule Type**: `PAIRED_KIT_REQUIRED`
   - **Affected SKUs (1)**: `P36877-B21`

### Component Mutual Exclusion Rules

1. **[Processor]**: Mixing of Heat sink is not allowed.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (5)**: `P48817-B21`, `P48905-B21`, `P49145-B21`, `P62023-B21`, `P62029-B21`

2. **[Memory]**: Supports only PC5-4800B Memory
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (6)**: `P64706-F21`, `P64708-F21`, `P64705-F21`, `P64709-B21`, `P69976-F21`, `P90554-F21`

3. **[Memory]**: Mixing of different Rank memory is allowed only if max Qty is selected per processor (i.e. For 1Processor it is 16 and for 2 Processor it is 32).
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (5)**: `P43322-F21`, `P43334-B21`, `P43337-F21`, `P64710-F21`, `P90550-F21`

4. **[Memory]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P74216-B21`, `P74346-B21`

5. **[Storage Devices]**: Mixing of SR series and MR series Tri Mode controllers not allowed
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P47184-B21`

6. **[Storage Devices]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P65038-B21`, `P02377-B21`

7. **[Storage Devices]**: For 8SFF CTO Server, It can be selected only if NVMe bundle is selected.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P54874-B21`

8. **[Storage Devices]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P84565-B21`

9. **[Storage Devices]**: Mid Tray can be selected with 205W or below Processors only.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P48816-B21`, `P48815-B21`

10. **[Storage Devices]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (4)**: `P47028-B21`, `P47032-B21`, `P74218-B21`, `P74221-B21`

11. **[Storage Devices]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P40432-B21`, `P53560-B21`

12. **[Storage Devices]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P72156-B21`, `P77079-B21`

13. **[Storage Devices]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (6)**: `P71146-B21`, `P71301-B21`, `P81553-B21`, `DS     P83497-B21`, `DS     P83500-B21`, `DS     P83503-B21`

14. **[Riser Cards]**: If this Primary Riser is selected then default Primary riser is replaced with this Riser. The “PCIe Card Capacity Limits” must account for this limitation...
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P48803-B21`, `P48805-B21`

15. **[Riser Cards]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P69134-B21`, `P71078-B21`

16. **[Riser Cards]**: Only get enabled with Tertiary Riser [ P48826-B21 ]
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `inclstandardDL380G11Riser`

17. **[Riser Cards]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P69136-B21`

18. **[Networking]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (5)**: `P31618-B21`, `P65078-B21`, `P75398-B21`, `P80855-B21`, `P97487-B21`

19. **[Networking]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P72536-B21`

20. **[Networking]**: If OCP2 x16 Enable Kit is selected then CPU2 / OCP2 x8 Enable Kit OR CPU1 / OCP2 x8 Enable Kit cannot be selected and Vice-versa.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P48828-B21`

21. **[OS Boot Device]**: HPE DL380 Gen11 NS204i-u FIO Kit can be selected only if HPE NS204i-u Boot Dev is selected.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P54542-B21`

22. **[OS Boot Device]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P61852-B21`, `P73722-B21`

23. **[Graphics Options]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (3)**: `S2D92C`, `S5A83C`, `S7N42C`

24. **[Graphics Options]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P39103-B21`, `P55209-B21`

25. **[Power and Cooling]**: Mixing of different Power supply SKU is not allowed.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (4)**: `P03178-B21`, `P38995-B21`, `P38997-B21`, `P17023-B21`

26. **[Virtualization]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (12)**: `S4F93AAE`, `S4F95AAE`, `S4F99AAE`, `S4G01AAE`, `S4R66AAE`, `S4R67AAE`, `S4R68AAE`, `S4R69AAE`, `S4R70AAE`, `S4R71AAE`, `S4R75AAE`, `S4R77AAE`

27. **[Virtualization]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (3)**: `S4R76AAE`, `S4F94AAE`, `S4G00AAE`

28. **[Virtualization]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (6)**: `S4R78AAE`, `S4F96AAE`, `S4G02AAE`, `S4R79AAE`, `S4F97AAE`, `S4G03AAE`

29. **[Private Cloud Business Edition]**: Not Supported ProStack Server Software
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (7)**: `S1T84A`, `S1T85A`, `S3V79A`, `S3V80A`, `S3V87A`, `S4V16A`, `S6F19A`

### CTO vs BTO Factory Integration Rules

1. **[Memory]**: BTO Memories are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (13)**: `P43322-B21`, `P43328-B21`, `P43331-B21`, `P43337-B21`, `P64705-B21`, `P64706-B21`, `P64706-S25`, `P64707-B21`, `P64708-B21`, `P64710-B21`, `P66675-B21`, `P69974-B21`, `P69976-B21`

2. **[Storage Devices]**: BTO products are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (1)**: `701498-B21`

3. **[Networking]**: BTO products are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (6)**: `AJ833A`, `AJ836A`, `AJ837A`, `AJ838A`, `AJ839A`, `AJ834A`

4. **[Accessories]**: BTO products are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (20)**: `631341-B21`, `631344-B21`, `631346-B21`, `631348-B21`, `631358-B21`, `631360-B21`, `631362-B21`, `631364-B21`, `638212-B21`, `638214-B21`, `672097-103`, `672097-113`, `672097-133`, `672097-143`, `672097-223`, `672097-353`, `672097-373`, `672097-B33`, `672097-D63`, `672097-KD3`

5. **[Power and Cooling]**: BTO products are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (1)**: `A0K02A`

## ⚠️ 4. Discontinued & Obsolete SKUs Registry

### Fully Discontinued & Delisted SKUs

| SKU | Description | Status | Discontinued Date | Last Known Price | Successor SKU | Tracking |
|-----|-------------|--------|-------------------|------------------|---------------|----------|
| `P52534-B21` | HPE ProLiant DL380 Gen11 8SFF Configure-to-order Server | **REINSTATED** | 2026-09-09 | $1650.00 | None | STOPPED_AFTER_REMOVAL |
| `P52535-B21` | HPE ProLiant DL380 Gen11 24SFF Configure-to-order Server | **REINSTATED** | 2026-09-09 | $2100.00 | None | STOPPED_AFTER_REMOVAL |
| `P52536-B21` | HPE ProLiant DL380 Gen11 24EDSFF Configure-to-order Server | **REINSTATED** | 2026-09-09 | $2250.00 | None | STOPPED_AFTER_REMOVAL |
| `P52537-B21` | HPE ProLiant DL380 Gen11 8SFF NVMe Configure-to-order Server | **DISCONTINUED** | 2026-09-09 | $2050.00 | None | STOPPED_AFTER_REMOVAL |
| `P52532-B21` | HPE ProLiant DL380 Gen11 8LFF Configure-to-order Server | **REINSTATED** | 2026-09-09 | $1750.00 | None | STOPPED_AFTER_REMOVAL |
| `P52533-B21` | HPE ProLiant DL380 Gen11 12LFF Configure-to-order Server | **REINSTATED** | 2026-09-09 | $1900.00 | None | STOPPED_AFTER_REMOVAL |
| `P49614-B21` | Intel Xeon-Gold 6430 2.1GHz 32-core 270W Processor for HPE | **DISCONTINUED** | 2026-12-03 | $4933.00 | None | STOPPED_AFTER_REMOVAL |
| `P58236-B21` | HPE 480GB SATA 6G Read Intensive SFF BC Self-encrypting 5400P SSD | **DISCONTINUED** | 2026-12-03 | $8935.00 | None | STOPPED_AFTER_REMOVAL |
| `P40502-B21` | HPE 480GB SATA 6G Mixed Use SFF BC Multi Vendor SSD | **DISCONTINUED** | 2026-12-03 | $8629.00 | None | STOPPED_AFTER_REMOVAL |
| `P40505-B21` | HPE 3.84TB SATA 6G Mixed Use SFF BC Multi Vendor SSD | **DISCONTINUED** | 2026-12-03 | $21909.00 | None | STOPPED_AFTER_REMOVAL |
| `469774-409` | HPE Remove Standard Power Cords | **DISCONTINUED** | 2026-09-10 | $1.00 | None | STOPPED_AFTER_REMOVAL |
| `P22020-B21` | HPE DL38X Gen10 Plus 2U Cable Management Arm for Rail Kit | **REINSTATED** | 2026-08-28 | $89.00 | None | LIFECYCLE_RETAINED |
| `P48819-B21` | HPE ProLiant DL380 Gen11 System Insight Display Kit | **REINSTATED** | 2026-09-10 | $100.00 | None | STOPPED_AFTER_REMOVAL |
| `P52341-B21` | HPE ProLiant DL3XX Gen11 Easy Install Rail 3 Kit | **REINSTATED** | 2026-08-28 | $164.00 | None | LIFECYCLE_RETAINED |
| `P77110-B21` | Microsoft Windows Server 2025 1 User CAL WW LTU | **REINSTATED** | 2026-09-10 | $72.00 | None | STOPPED_AFTER_REMOVAL |
| `P77111-B21` | Microsoft Windows Server 2025 1 Device CAL WW LTU | **REINSTATED** | 2026-09-10 | $52.00 | None | STOPPED_AFTER_REMOVAL |
| `P77112-B21` | Microsoft Windows Server 2025 5 Users CAL WW LTU | **REINSTATED** | 2026-09-10 | $322.00 | None | STOPPED_AFTER_REMOVAL |
| `P77113-B21` | Microsoft Windows Server 2025 5 Devices CAL WW LTU | **REINSTATED** | 2026-09-10 | $226.00 | None | STOPPED_AFTER_REMOVAL |
| `P77114-B21` | Microsoft Windows Server 2025 10 Users CAL WW LTU | **REINSTATED** | 2026-09-10 | $636.00 | None | STOPPED_AFTER_REMOVAL |
| `P77115-B21` | Microsoft Windows Server 2025 10 Devices CAL WW LTU | **REINSTATED** | 2026-09-10 | $444.00 | None | STOPPED_AFTER_REMOVAL |
| `P77116-B21` | Microsoft Windows Server 2025 50 Users CAL WW LTU | **REINSTATED** | 2026-09-10 | $3143.00 | None | STOPPED_AFTER_REMOVAL |
| `P77117-B21` | Microsoft Windows Server 2025 50 Devices CAL WW LTU | **REINSTATED** | 2026-09-10 | $2184.00 | None | STOPPED_AFTER_REMOVAL |
| `P77118-B21` | Microsoft Windows Server 2025 Remote Desktop Service 1 User CAL WW LTU | **REINSTATED** | 2026-09-10 | $280.00 | None | STOPPED_AFTER_REMOVAL |
| `P77119-B21` | Microsoft Windows Server 2025 Remote Desktop Service 1 Device CAL WW LTU | **REINSTATED** | 2026-09-10 | $201.00 | None | STOPPED_AFTER_REMOVAL |
| `P77120-B21` | Microsoft Windows Server 2025 Remote Desktop Service 5 Users CAL WW LTU | **REINSTATED** | 2026-09-10 | $1364.00 | None | STOPPED_AFTER_REMOVAL |
| `P77121-B21` | Microsoft Windows Server 2025 Remote Desktop Service 5 Devices CAL WW LTU | **REINSTATED** | 2026-09-10 | $974.00 | None | STOPPED_AFTER_REMOVAL |
| `P77122-B21` | Microsoft Windows Server 2025 Remote Desktop Service 50 Users CAL WW LTU | **REINSTATED** | 2026-09-10 | $13566.00 | None | STOPPED_AFTER_REMOVAL |
| `P77123-B21` | Microsoft Windows Server 2025 Remote Desktop Service 50 Devices CAL WW LTU | **REINSTATED** | 2026-09-10 | $9666.00 | None | STOPPED_AFTER_REMOVAL |
| `P49598-B21` | Intel Xeon-Gold 6426Y 2.5GHz 16-core 185W Processor for HPE | **DISCONTINUED** | 2026-12-03 | $5789.00 | None | STOPPED_AFTER_REMOVAL |
| `P50230-B21` | HPE 3.2TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 PM1735a SSD | **DISCONTINUED** | 2026-12-03 | $49155.00 | None | STOPPED_AFTER_REMOVAL |
| `P46191-AA1` | Microsoft Windows Server 2022 1 User CAL Chinese Simplified LTU | **REINSTATED** | 2026-09-10 | $99999.00 | None | STOPPED_AFTER_REMOVAL |
| `P46191-B21` | Microsoft Windows Server 2022 1 User CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $55.00 | None | STOPPED_AFTER_REMOVAL |
| `P46194-B21` | Microsoft Windows Server 2022 1 Device CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $44.00 | None | STOPPED_AFTER_REMOVAL |
| `P46215-AA1` | Microsoft Windows Server 2022 5 Users CAL Chinese Simplified LTU | **REINSTATED** | 2026-09-10 | $99999.00 | None | STOPPED_AFTER_REMOVAL |
| `P46215-AB1` | Microsoft Windows Server 2022 5 Users CAL Chinese Traditional LTU | **REINSTATED** | 2026-09-10 | $99999.00 | None | STOPPED_AFTER_REMOVAL |
| `P46215-B21` | Microsoft Windows Server 2022 5 Users CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $271.00 | None | STOPPED_AFTER_REMOVAL |
| `P46216-B21` | Microsoft Windows Server 2022 5 Devices CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $216.00 | None | STOPPED_AFTER_REMOVAL |
| `P46217-B21` | Microsoft Windows Server 2022 10 Users CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $539.00 | None | STOPPED_AFTER_REMOVAL |
| `P46218-B21` | Microsoft Windows Server 2022 10 Devices CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $429.00 | None | STOPPED_AFTER_REMOVAL |
| `P46219-B21` | Microsoft Windows Server 2022 50 Users CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $2695.00 | None | STOPPED_AFTER_REMOVAL |
| `P46220-B21` | Microsoft Windows Server 2022 50 Devices CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $2145.00 | None | STOPPED_AFTER_REMOVAL |
| `P46221-B21` | Microsoft Windows Server 2022 RDS 5 Users CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $935.00 | None | STOPPED_AFTER_REMOVAL |
| `P46222-B21` | Microsoft Windows Server 2022 RDS 5 Devices CAL en/cs/de/es/fr/it/nl/pl/pt/ru/sv/ko/ja/xc LTU | **REINSTATED** | 2026-09-10 | $880.00 | None | STOPPED_AFTER_REMOVAL |
| `AC120A` | HPE Pallet Size Customization Service | **REINSTATED** | 2026-08-28 | $7.00 | None | LIFECYCLE_RETAINED |
| `AC121A` | Non Working Day Delivery SVC | **REINSTATED** | 2026-08-28 | $104.00 | None | LIFECYCLE_RETAINED |
| `AC129A` | HPE Consolidation Logistic Service | **REINSTATED** | 2026-08-28 | $26.00 | None | LIFECYCLE_RETAINED |
| `P1F69A` | HPE Delivery Site Above Ground Floor Service | **REINSTATED** | 2026-08-28 | $289.00 | None | LIFECYCLE_RETAINED |
| `P1F70A` | HPE Forklift at Delivery Service | **REINSTATED** | 2026-08-28 | $1399.00 | None | LIFECYCLE_RETAINED |
| `P1F71A` | HPE Special Delivery Truck Size Service | **REINSTATED** | 2026-08-28 | $292.00 | None | LIFECYCLE_RETAINED |
| `P1F72A` | HPE Two People at Delivery SVC | **REINSTATED** | 2026-08-28 | $466.00 | None | LIFECYCLE_RETAINED |
| `P1F73A` | HPE Campus Delivery Service | **REINSTATED** | 2026-08-28 | $104.00 | None | LIFECYCLE_RETAINED |
| `P1F74A` | HPE Unloading Logistic Service | **REINSTATED** | 2026-08-28 | $350.00 | None | LIFECYCLE_RETAINED |
| `P1F75A` | HPE Fixed Delivery Appointment Service | **REINSTATED** | 2026-08-28 | $466.00 | None | LIFECYCLE_RETAINED |
| `AC123A` | HPE Special Request/ Equipment Logistic Service | **REINSTATED** | 2026-08-28 | $816.00 | None | LIFECYCLE_RETAINED |
| `BQ335A` | HPE Expedite Shipment Small Logistic Service | **REINSTATED** | 2026-08-28 | $44.00 | None | LIFECYCLE_RETAINED |
| `BQ337A` | HPE Expedite Shipment Large Logistic Service | **REINSTATED** | 2026-08-28 | $100.00 | None | LIFECYCLE_RETAINED |
| `P1F77A` | HPE Post-Delivery Waste Removal SVC | **REINSTATED** | 2026-08-28 | $116.00 | None | LIFECYCLE_RETAINED |
| `P49040-B21` | HPE 7.68TB SAS 24G Read Intensive LFF LPC Multi Vendor SSD | **DISCONTINUED** | 2026-11-20 | $11831.00 | None | STOPPED_AFTER_REMOVAL |
| `P58232-B21` | HPE 7.68TB SATA 6G Very Read Optimized LFF LPC 5400 SSD | **DISCONTINUED** | 2026-11-20 | $6532.00 | None | STOPPED_AFTER_REMOVAL |
| `833926-B21` | HPE 2TB SAS 12G Business Critical 7.2K LFF LP 1-year Warranty Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $655.00 | None | STOPPED_AFTER_REMOVAL |
| `861746-B21` | HPE 6TB SAS 12G Business Critical 7.2K LFF LP 1-year Warranty 512e Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $1005.00 | None | STOPPED_AFTER_REMOVAL |
| `P09155-B21` | HPE 14TB SAS 12G Business Critical 7.2K LFF LP 1-year Warranty Helium 512e Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $2405.00 | None | STOPPED_AFTER_REMOVAL |
| `P09165-B21` | HPE 14TB SATA 6G Business Critical 7.2K LFF LP 1-year Warranty Helium 512e Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $2223.00 | None | STOPPED_AFTER_REMOVAL |
| `P37669-B21` | HPE 18TB SAS 12G Business Critical 7.2K LFF LP 1-year Warranty Helium 512e ISE Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $3235.00 | None | STOPPED_AFTER_REMOVAL |
| `P53556-B21` | HPE 10TB SAS 12G Business Critical 7.2K LFF LP 1-year Warranty 512e ISE Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $1711.00 | None | STOPPED_AFTER_REMOVAL |
| `P53557-B21` | HPE 10TB SATA 6G Business Critical 7.2K LFF LP 1-year Warranty 512e ISE Multi Vendor HDD | **DISCONTINUED** | 2026-11-20 | $1602.00 | None | STOPPED_AFTER_REMOVAL |
| `P18882-B21` | HPE 1.92TB SATA MU LFF LPC DS SPL SSD | **DISCONTINUED** | 2026-11-20 | $21304.00 | None | STOPPED_AFTER_REMOVAL |
| `P70069-B21` | HPE 16TB SAS 7.2K LFF LP SV Spl HDD                       is obsolete: P70069-B21 | **DISCONTINUED** | 2026-11-20 | $3410.00 | None | STOPPED_AFTER_REMOVAL |
| `P70072-B21` | HPE 20TB SAS 7.2K LFF LP SV Spl HDD                       is obsolete: P70072-B21 | **DISCONTINUED** | 2026-11-20 | $4220.00 | None | STOPPED_AFTER_REMOVAL |
| `P70587-B21` | HPE 2TB SAS 12G 7.2K LFF LP Spl HDD                       is obsolete: P70587-B21 | **DISCONTINUED** | 2026-11-20 | $1379.00 | None | STOPPED_AFTER_REMOVAL |
| `P73631-B21` | HPE 8TB SAS 12G 7.2K LFF LPC SPL HDD                       is obsolete: P73631-B21 | **DISCONTINUED** | 2026-11-20 | $1601.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L38AAE` | TotalView 32 Processes 1-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $9228.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L39AAE` | TotalView 64 Processes 1-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $12894.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L40AAE` | TotalView 128 Processes 1-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $16672.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L41AAE` | TotalView 256 Processes 1-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $22228.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L42AAE` | TotalView 512 Processes 1-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $26672.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L43AAE` | TotalView 32 Processes 3-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $26672.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L44AAE` | TotalView 64 Processes 3-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $36117.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L45AAE` | TotalView 128 Processes 3-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $46672.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L46AAE` | TotalView 256 Processes 3-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $61117.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L47AAE` | TotalView 512 Processes 3-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $73339.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L48AAE` | TotalView 32 Processes 4-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $33339.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L49AAE` | TotalView 64 Processes 4-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $46672.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L50AAE` | TotalView 128 Processes 4-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $60006.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L51AAE` | TotalView 256 Processes 4-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $78894.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L52AAE` | TotalView 512 Processes 4-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $95006.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L53AAE` | TotalView 32 Processes 5-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $39450.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L54AAE` | TotalView 64 Processes 5-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $55006.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L55AAE` | TotalView 128 Processes 5-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $70561.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L56AAE` | TotalView 256 Processes 5-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $93339.00 | None | STOPPED_AFTER_REMOVAL |
| `S2L57AAE` | TotalView 512 Processes 5-year Support E-LTU | **DISCONTINUED** | 2026-11-20 | $112228.00 | None | STOPPED_AFTER_REMOVAL |

### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)

*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*

| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |
|---|---|---|---:|---|:---:|---|
| `P52532-B21` | HPE ProLiant DL380 Gen11 8LFF NC Configure-to-order Server | Chassis | $1,750 | 2026-09-09 | 0.00% | ⚠️ Approaching EOL (2026-09-09). Valid for immediate builds; verify multi-year roadmaps. |
| `P52533-B21` | HPE ProLiant DL380 Gen11 12LFF NC Configure-to-order Server | Chassis | $1,900 | 2026-09-09 | 0.00% | ⚠️ Approaching EOL (2026-09-09). Valid for immediate builds; verify multi-year roadmaps. |
| `P52535-B21` | HPE ProLiant DL380 Gen11 24SFF NC Configure-to-order Server | Chassis | $2,100 | 2026-09-09 | 0.00% | ⚠️ Approaching EOL (2026-09-09). Valid for immediate builds; verify multi-year roadmaps. |
| `P52536-B21` | HPE ProLiant DL380 Gen11 12EDSFF NC Configure-to-order Server | Chassis | $2,250 | 2026-09-09 | 0.00% | ⚠️ Approaching EOL (2026-09-09). Valid for immediate builds; verify multi-year roadmaps. |
| `P49601-B21` | Intel Xeon-Gold 6434 3.7GHz 8-core 195W Processor for HPE | Processor | $8,463 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49603-B21` | Intel Xeon-Platinum 8462Y+ 2.8GHz 32-core 300W Processor for HPE | Processor | $12,584 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49611-B21` | Intel Xeon-Silver 4416+ 2.0GHz 20-core 165W Processor for HPE | Processor | $4,593 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49615-B21` | Intel Xeon-Gold 6438Y+ 2.0GHz 32-core 205W Processor for HPE | Processor | $11,104 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49597-B21` | Intel Xeon-Gold 5415+ 2.9GHz 8-core 150W Processor for HPE | Processor | $4,164 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49599-B21` | Intel Xeon-Gold 6442Y 2.6GHz 24-core 225W Processor for HPE | Processor | $9,811 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49600-B21` | Intel Xeon-Gold 6448Y 2.1GHz 32-core 225W Processor for HPE | Processor | $11,738 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49602-B21` | Intel Xeon-Gold 6444Y 3.6GHz 16-core 270W Processor for HPE | Processor | $12,574 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49604-B21` | Intel Xeon-Platinum 8460Y+ 2.0GHz 40-core 300W Processor for HPE | Processor | $18,237 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49605-B21` | Intel Xeon-Platinum 8468 2.1GHz 48-core 350W Processor for HPE | Processor | $15,149 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49606-B21` | Intel Xeon-Platinum 8470 2.0GHz 52-core 350W Processor for HPE | Processor | $30,022 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49607-B21` | Intel Xeon-Platinum 8480+ 2.0GHz 56-core 350W Processor for HPE | Processor | $20,242 | 11/30/2026 | 0.00% | ⚠️ Approaching EOL (11/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49610-B21` | Intel Xeon-Silver 4410Y 2.0GHz 12-core 150W Processor for HPE | Processor | $1,966 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P49616-B21` | Intel Xeon-Platinum 8452Y 2.0GHz 36-core 300W Processor for HPE | Processor | $8,390 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49632-B21` | Intel Xeon-Platinum 8458P 2.7GHz 44-core 350W Processor for HPE | Processor | $20,014 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49639-B21` | Intel Xeon-Gold 5411N 1.9GHz 24-core 165W Processor for HPE | Processor | $4,736 | 11/30/2026 | 0.00% | ⚠️ Approaching EOL (11/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49640-B21` | Intel Xeon-Gold 5418N 1.8GHz 24-core 165W Processor for HPE | Processor | $5,033 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49645-B21` | Intel Xeon-Platinum 9462 2.7GHz 32-core 350W Processor for HPE | Processor | $24,445 | 11/30/2026 | 0.00% | ⚠️ Approaching EOL (11/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49649-B21` | Intel Xeon-Platinum 8470N 1.7GHz 52-core 300W Processor for HPE | Processor | $27,489 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P49653-B21` | Intel Xeon-Gold 5416S 2.0GHz 16-core 150W Processor for HPE | Processor | $3,017 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P67102-B21` | Intel Xeon-Platinum 8558U 2.0GHz 48-core 300W Processor for HPE | Processor | $11,375 | 10/30/2026 | 0.00% | ⚠️ Approaching EOL (10/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
*... [78 additional impending EOL records omitted for brevity]*

## 📊 5b. Category-Level Trends & Significant Price Adjustments

### Category Portfolio Delta & Planning Intelligence

| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |
|---|---:|---:|---:|---:|---:|---|
| **Chassis** | 5 | 0 | 5 | 0 | 0 | 🔄 Attributes/specifications updated (5 SKUs) |
| **Accessories & Infrastructure** | 35 | 0 | 35 | 0 | 0 | 🔄 Attributes/specifications updated (35 SKUs) |
| **Processor** | 74 | 0 | 72 | 2 | 6 | ⚠️ Active price drops / clearance (6 SKUs discounted) |
| **Cooling / Thermal** | 10 | 0 | 10 | 0 | 0 | 🔄 Attributes/specifications updated (10 SKUs) |
| **Memory** | 35 | 0 | 35 | 0 | 0 | 🔄 Attributes/specifications updated (35 SKUs) |
| **Cables & Enablement Kits** | 50 | 0 | 47 | 3 | 3 | ⚠️ Active price drops / clearance (3 SKUs discounted) |
| **Drive Enclosures / Drives** | 182 | 3 | 178 | 1 | 1 | ⚠️ Active price drops / clearance (1 SKUs discounted) |
| **Software & Licenses** | 444 | 4 | 440 | 0 | 11 | ⚠️ Active price drops / clearance (11 SKUs discounted) |
| **Networking** | 85 | 1 | 84 | 0 | 0 | ✨ Portfolio expanding (+1 new options) |
| **Storage Controllers** | 18 | 0 | 18 | 0 | 0 | 🔄 Attributes/specifications updated (18 SKUs) |
| **PCIe Risers** | 12 | 0 | 12 | 0 | 0 | 🔄 Attributes/specifications updated (12 SKUs) |
| **OS Boot Device** | 3 | 0 | 3 | 0 | 0 | 🔄 Attributes/specifications updated (3 SKUs) |
| **Graphics & GPU** | 15 | 0 | 15 | 0 | 0 | 🔄 Attributes/specifications updated (15 SKUs) |
| **Power Supplies** | 5 | 0 | 5 | 0 | 0 | 🔄 Attributes/specifications updated (5 SKUs) |
| **Support Services** | 1 | 0 | 1 | 0 | 0 | 🔄 Attributes/specifications updated (1 SKUs) |

### High-Impact Price Adjustments (Drops $\ge 10\%$ and Major Moves)

| Product # | Description | Category | Previous Price | Current Price | Delta (USD) | Change (%) | Movement Type |
|---|---|---|---:|---:|---:|---:|---|
| `P50230-B21` | [REMOVED SKU] HPE 3.2TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 PM1735a SSD | Drive Enclosures / Drives | $49,155 | $49,155 | $-49,155 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P40505-B21` | [REMOVED SKU] HPE 3.84TB SATA 6G Mixed Use SFF BC Multi Vendor SSD | Cables & Enablement Kits | $21,909 | $21,909 | $-21,909 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P58236-B21` | [REMOVED SKU] HPE 480GB SATA 6G Read Intensive SFF BC Self-encrypting 5400P SSD | Cables & Enablement Kits | $8,935 | $8,935 | $-8,935 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P40502-B21` | [REMOVED SKU] HPE 480GB SATA 6G Mixed Use SFF BC Multi Vendor SSD | Cables & Enablement Kits | $8,629 | $8,629 | $-8,629 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P49598-B21` | [REMOVED SKU] Intel Xeon-Gold 6426Y 2.5GHz 16-core 185W Processor for HPE | Processor | $5,789 | $5,789 | $-5,789 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P67088-B21` | Intel Xeon-Platinum 8580 2.0GHz 60-core 350W Processor for HPE | Processor | $23,877 | $18,326 | $-5,551 | **-23.3%** | 📉 CLEARANCE_DROP |
| `P49614-B21` | [REMOVED SKU] Intel Xeon-Gold 6430 2.1GHz 32-core 270W Processor for HPE | Processor | $4,933 | $4,933 | $-4,933 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P67087-B21` | Intel Xeon-Platinum 8570 2.1GHz 56-core 350W Processor for HPE | Processor | $20,311 | $15,990 | $-4,321 | **-21.3%** | 📉 CLEARANCE_DROP |
| `P68449-B21` | Intel Xeon-Platinum 8593Q 2.2GHz 64-core 385W Processor for HPE | Processor | $24,791 | $20,823 | $-3,968 | **-16.0%** | 📉 CLEARANCE_DROP |
| `P67095-B21` | Intel Xeon-Gold 6530 2.1GHz 32-core 270W Processor for HPE | Processor | $4,933 | $3,954 | $-979 | **-19.9%** | 📉 CLEARANCE_DROP |
| `P52534-B21` | HPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server | Chassis | $1,650 | $5,070 | $3,420 | **+207.3%** | 📈 PRICE_INCREASE |
| `R8M41A` | NVIDIA Ethernet 100Gb 2-port NVMe-oF Offload Adapter for HPE | Networking | New Addition | $3,999 | $3,999 | **+100.0%** | ✨ NEW_OPTION |
| `P83497-B21` | HPE 1.6TB NVMe MU BC U.3ST SPDM SPL SSD | Drive Enclosures / Drives | New Addition | $20,456 | $20,456 | **+100.0%** | ✨ NEW_OPTION |
| `P83500-B21` | HPE 3.2TB NVMe MU BC U.3ST SPDM SPL SSD | Drive Enclosures / Drives | New Addition | $30,322 | $30,322 | **+100.0%** | ✨ NEW_OPTION |
| `P83503-B21` | HPE 6.4TB NVMe MU BC U.3ST SPDM SPL SSD | Drive Enclosures / Drives | New Addition | $52,403 | $52,403 | **+100.0%** | ✨ NEW_OPTION |

## 🔄 5. Recent Attribute & Specification Modifications Log

| Timestamp | Source | SKU | Attribute | Old Value | New Value | Detail |
|-----------|--------|-----|-----------|-----------|-----------|--------|
| 2026-12-03 | Services | `S4F96AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1179,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1402,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1179,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1402,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `S4G02AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1981,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2357,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1981,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2357,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W19AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2505,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2637,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2505,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2637,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W20AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4072,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4287,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4072,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4287,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W21AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4175,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4395,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4175,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4395,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W22AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6787,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7145,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6787,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7145,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U19AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6737,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7092,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6737,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7092,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U20AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11229,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11820,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11229,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11820,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U21AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5483,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5772,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5483,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5772,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U22AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9139,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9620,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9139,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9620,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q0D22AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10183,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10720,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10183,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10720,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q0D23AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6264,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6595,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6264,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6595,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q0D25AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2085,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2085,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2A01AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1097,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1155,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1097,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1155,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2A02AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1828,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1925,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1828,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1925,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R1P41AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":248,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":261,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":248,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":261,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R1P42AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":413,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":435,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":413,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":435,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2Z52AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":392,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":413,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":392,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":413,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2Z53AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":653,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":688,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":653,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":688,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R1P35AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8145,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8573,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8145,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8573,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R1P38AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5010,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5273,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5010,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5273,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R1P36AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":13575,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":14289,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":13575,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":14289,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R1P39AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8350,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8789,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8350,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8789,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2Z46AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9728,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9728,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2Z47AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":15403,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":16214,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":15403,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":16214,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |

### Current Scrape SKU Attribute Deltas

| SKU | Source | Diff Status | Attribute Changes (Old → New) |
|-----|--------|-------------|-------------------------------|
| `P52534-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Start Date: "2026-08-28" → "01/10/2023"; Discontinued Date: "2026-09-09" → "04/30/2028"; Lead Time: "(None)" → "14 days"; Lead Time Source: "Not published by OCA" → "OCA candidate estimate"; Lead Time Days: "(None)" → "14"; Speed Tier: "Unpublished" → "OCA Estimate" |
| `P67082-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":10516,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":10516,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P67096-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+3,240.00" → "+2,947.00"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8173,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7880,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P67095-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+0.00" → "-979.00"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4933,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":3954,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P67087-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+15,378.00" → "+11,057.00"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":20311,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":15990,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" |
| `P67088-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+18,944.00" → "+13,393.00"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":23877,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":18326,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" |
| `P67100-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1444,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1444,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P67109-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+15,728.00" → "+14,206.00"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":20661,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":19139,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P68449-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+19,858.00" → "+15,890.00"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":24791,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":20823,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P49607-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":20242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Obsolete","listPrice":20242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P49639-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":4736,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Obsolete","listPrice":4736,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P49645-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Lead Time: "120" → "35"; Lead Time Days: "120" → "35"; Speed Tier: "Constrained / Long Lead Time (>45d)" → "Extended Schedule (31-45d)"; Vendor Attributes: "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":24445,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"35","leadTimeUnit":"DAYS","lifecycleCanonical":"Obsolete","listPrice":24445,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P49653-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Active" → "EOL Warning (90-Day)"; Lifecycle Badge: "(None)" → "90"; Availability: "Available" → "EOL Warning (90-Day)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":3017,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"90-Day Warning","listPrice":3017,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P67086-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "4"; Lead Time Days: "3" → "4"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16967,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16967,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P49598-B21` | Hardware | REMOVED | SKU Discontinued & Tombstoned |
| `P49614-B21` | Hardware | REMOVED | SKU Discontinued & Tombstoned |
| `P43328-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13909,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13909,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P43331-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":28532,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":28532,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P64707-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":28532,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":28532,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P74214-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "SKH 128G 4Rx4 5600B-R Spl Smart FIO Kit                       Product is obsolete: P74214-B21Product is obsolete: P74214-B21" → "SKH 128G 4Rx4 5600B-R Spl Smart FIO Kit"; Rule/Note: "Selection constraint for Memory: max 32" → "Product is obsolete: P74214-B21Product is obsolete: P74214-B21" |
| `P64706-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13909,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13909,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P64705-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7439,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7439,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P69976-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":60190,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":60190,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P43322-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7439,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7439,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P66675-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":47056,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":47056,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P69974-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":60190,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":60190,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P74216-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "SKH 32G 2Rx8 5600B-R Spl Smart FIO Kit                       Product is discontinued: P74216-B21" → "SKH 32G 2Rx8 5600B-R Spl Smart FIO Kit"; Rule/Note: "Private Product is not valid for current customer account; P74216-B21 conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: P74216-B21Product is obsolete: P74216-B21"; Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":20606,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Obsolete","listPrice":20606,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P74346-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "SKH 64G 2Rx4 5600B-R Spl Smart FIO Kit                       Product is discontinued: P74346-B21" → "SKH 64G 2Rx4 5600B-R Spl Smart FIO Kit"; Rule/Note: "Private Product is not valid for current customer account; P74346-B21 conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+1 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: P74346-B21Product is obsolete: P74346-B21"; Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":42269,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Obsolete","listPrice":42269,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P47789-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4229,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4229,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P48831-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1965,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1965,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P84565-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "5"; Lead Time Days: "14" → "5"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":255,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"5","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":255,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P58236-B21` | Hardware | REMOVED | SKU Discontinued & Tombstoned |
| `P40502-B21` | Hardware | REMOVED | SKU Discontinued & Tombstoned |
| `P40505-B21` | Hardware | REMOVED | SKU Discontinued & Tombstoned |
| `P48809-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "HPE ProLiant DL380 Gen11 4LFF SAS/SATA 12G LP Midplane Drive Cage Kit                       Mid Tray can be selected with 205W or below Processors only." → "HPE ProLiant DL380 Gen11 4LFF SAS/SATA 12G LP Midplane Drive Cage Kit"; Rule/Note: "This Drive cage can be selected with 8LFF CTO Server and 12LFF CTO Server Only.; P48809-B21 conditional visibility: portal selector activation required (This Drive cage can be selected with 8LFF CTO Server and 12LFF CTO Server Only.); PORTAL_CONDITIONAL; (+3 sibling conditional visibility rules in Rules & Constraints)" → "Mid Tray can be selected with 205W or below Processors only."; Component Role: "Processor" → "Drive Cage / Drive" |
| `P48823-B21` | Hardware | ATTRIBUTE_CHANGED | Component Role: "Processor" → "Drive Cage / Drive" |
| `P48826-B21` | Hardware | ATTRIBUTE_CHANGED | Component Role: "Processor" → "Drive Cage / Drive"; Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":994,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":994,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P51095-B21` | Hardware | ATTRIBUTE_CHANGED | Component Role: "Processor" → "Drive Cage / Drive" |
| `P78806-B21` | Hardware | ATTRIBUTE_CHANGED | Sub-Category: "NVMe - SSD and AIC - Read Intensive" → "Solid State Drives (NVMe/SAS/SATA)"; Rule/Note: "Selection constraint for NVMe - SSD and AIC - Read Intensive: max 8" → "Selection constraint for Solid State Drives (NVMe/SAS/SATA): max 8"; Lead Time: "30" → "4"; Lead Time Days: "30" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":22715,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":22715,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P40501-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "3"; Lead Time Days: "4" → "3"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":53308,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":53308,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P40506-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "4"; Lead Time Days: "3" → "4"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":5853,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":5853,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P40508-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "4"; Lead Time Days: "3" → "4"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":25981,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":25981,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P40557-B21` | Hardware | ATTRIBUTE_CHANGED | Discontinued Date: "01/31/2027" → "11/21/2026"; Lifecycle Status: "EOL Warning (90-Day)" → "Obsolete (OB)"; Lifecycle Badge: "90" → "OB"; Availability: "EOL Warning (90-Day)" → "Obsolete (OB)"; Lead Time: "60" → "Unpublished"; Lead Time Source: "OCA row attribute" → "Unpublished"; Lead Time Days: "60" → "(None)"; Speed Tier: "Constrained / Long Lead Time (>45d)" → "Unpublished"; Vendor Attributes: "{"leadTime":"60","leadTimeUnit":"DAYS","lifecycleCanonical":"90-Day Warning","listPrice":12352,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Obsolete","listPrice":12352,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P78808-B21` | Hardware | ATTRIBUTE_CHANGED | Sub-Category: "NVMe - SSD and AIC - Read Intensive" → "Solid State Drives (NVMe/SAS/SATA)"; Rule/Note: "Selection constraint for NVMe - SSD and AIC - Read Intensive: max 8" → "Selection constraint for Solid State Drives (NVMe/SAS/SATA): max 8" |
| `P78810-B21` | Hardware | ATTRIBUTE_CHANGED | Sub-Category: "NVMe - SSD and AIC - Read Intensive" → "Solid State Drives (NVMe/SAS/SATA)"; Rule/Note: "Selection constraint for NVMe - SSD and AIC - Read Intensive: max 8" → "Selection constraint for Solid State Drives (NVMe/SAS/SATA): max 8" |
| `P83347-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "21" → "35"; Lead Time Days: "21" → "35"; Speed Tier: "Standard Delivery (8-30d)" → "Extended Schedule (31-45d)"; Vendor Attributes: "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":37100,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"35","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":37100,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P78801-B21` | Hardware | ATTRIBUTE_CHANGED | Sub-Category: "NVMe - SSD and AIC - Mixed Use" → "Solid State Drives (NVMe/SAS/SATA)"; Rule/Note: "Selection constraint for NVMe - SSD and AIC - Mixed Use: max 8" → "Selection constraint for Solid State Drives (NVMe/SAS/SATA): max 8" |
| `P78804-B21` | Hardware | ATTRIBUTE_CHANGED | Sub-Category: "NVMe - SSD and AIC - Mixed Use" → "Solid State Drives (NVMe/SAS/SATA)"; Rule/Note: "Selection constraint for NVMe - SSD and AIC - Mixed Use: max 8" → "Selection constraint for Solid State Drives (NVMe/SAS/SATA): max 8" |
| `P74218-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "HPE 480GB SATA MU SFF BC spl FIO SV SSD                       Product is obsolete: P74218-B21Product is obsolete: P74218-B21" → "HPE 480GB SATA MU SFF BC spl FIO SV SSD"; Rule/Note: "Private Product is not valid for current customer account; P74218-B21 conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+3 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: P74218-B21Product is obsolete: P74218-B21" |
| `P74221-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "HPE 960GB SATA MU SFF BC spl FIO SV SSD                       Product is obsolete: P74221-B21Product is obsolete: P74221-B21" → "HPE 960GB SATA MU SFF BC spl FIO SV SSD"; Rule/Note: "Private Product is not valid for current customer account; P74221-B21 conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+3 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: P74221-B21Product is obsolete: P74221-B21" |

## 🧩 6. Same-Product CTO Variant Matrix

| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |
|--------------------|----------------|------------|-------------|--------------|
| **DL380_Gen11** | ProLiant | Gen11 | 8SFF | `P52534-B21` |

## 📦 9. Solution Manifest, EDT & Commercial Baseline

**Configuration Profile**: `OCA Config 2Icon ID: I158830964-01EDT: 24 - 30 days` | **Icon ID**: `I158830964-01` | **Estimated Delivery Time (EDT)**: `24 - 30 days`

| Hardware (USD) | Support (USD) | Services (USD) | Software (USD) | Total Baseline (USD) |
|---:|---:|---:|---:|---:|
| $1,42,873 | $16,734 | $1,444 | $1,220 | **$1,62,271** |

### Authoritative Baseline BOM Hierarchy

| Level | Product # | Description | Qty | Unit Price (USD) | Ext. Price (USD) |
|---|---|---|---:|---:|---:|
| (1) | `P52534-B21` | HPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server | 1 | $5,070 | $5,070 |
| (2) | `P52534-B21 B19` | HPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server Europe Multilingual | 1 | $0 | $0 |
| (2) | `30P49614-B21` | Intel Xeon-Gold 6430 2.1GHz 32-core 270W Processor for HPE | 2 | $4,933 | $9,866 |
| (3) | `30P49614-B21 0D1` | Factory Integrated | 2 | $0 | $0 |
| (2) | `P43331-F21` | HPE 64GB (1x64GB) Dual Rank x4 DDR5-4800 CAS-40-39-39 EC8 Registered Smart FIO Memory Kit | 4 | $28,532 | $1,14,128 |
| (2) | `P48813-B21` | HPE ProLiant DL380 Gen11 2U 8SFF x1 Tri-Mode U.3 Drive Cage Kit | 1 | $629 | $629 |
| (3) | `P48813-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P47777-B21` | HPE MR416i-p Gen11 x16 Lanes 8GB Cache PCI SPDM Plug-in Storage Controller | 1 | $7,649 | $7,649 |
| (3) | `P47777-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P01366-B21` | HPE 96W Smart Storage Lithium-ion Battery with 145mm Cable Kit | 1 | $110 | $110 |
| (3) | `P01366-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P48918-B21` | HPE ProLiant Storage Controller Enablement Cable Kit | 1 | $38 | $38 |
| (3) | `P48918-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P51181-B21` | Broadcom BCM5719 Ethernet 1Gb 4-port BASE-T OCP3 Adapter for HPE | 1 | $485 | $485 |
| (3) | `P51181-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P44712-B21` | HPE 1800W-2200W Flex Slot Titanium Hot Plug Power Supply Kit | 2 | $1,588 | $3,176 |
| (3) | `P44712-B21 0D1` | Factory Integrated | 2 | $0 | $0 |
| (2) | `BD505A` | HPE iLO Advanced 1-server License with 3yr Support on iLO Licensed Features | 1 | $469 | $469 |
| (3) | `BD505A 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `S1A05A` | HPE Compute Cloud Management Server FIO Enablement | 1 | $1 | $1 |
*... [15 additional baseline items omitted for brevity]*

### Structural Field & Evidence Coverage

- **Row Types**: BASE_SYSTEM: 5, INTERNAL_CONFIGURATION: 129, HARDWARE_OPTION: 785, SOFTWARE_SUBSCRIPTION: 616, SUPPORT_SERVICE: 110
- **Price States**: PRICED: 1482, UNPRICED: 149, PRIVATE_UNPRICED: 5, REGIONAL_NA_UNPRICED: 9
- **Lead-Time Measurement**: Numeric Days: 343, ETA Date Only: 0, Unpublished: 1302
- **Visibility Coverage**: VISIBLE: 1499, SELECTOR_HIDDEN: 146

## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence

### Confirmed Component Delivery SLAs

| Product # | Description | Category | Lead Time | Channel Status |
|---|---|---|---:|---|
| `P52534-B21` | HPE ProLiant DL380 Gen11 8SFF NC Configure-to-order Server | Chassis | 14 days | Available in OCA product catalog |
| `P68503-B21` | ENERGY STAR 4.0 FIO Trigger Configuration Kit for HPE | Accessories & Infrastructure | 1 | Available |
| `P67080-B21` | Intel Xeon-Gold 6526Y 2.8GHz 16-core 195W Processor for HPE | Processor | 3 | Available |
| `P67081-B21` | Intel Xeon-Gold 6542Y 2.9GHz 24-core 250W Processor for HPE | Processor | 4 | Available |
| `P67082-B21` | Intel Xeon-Gold 6548Y+ 2.5GHz 32-core 250W Processor for HPE | Processor | 3 | Available |
| `P67096-B21` | Intel Xeon-Gold 6538Y+ 2.2GHz 32-core 225W Processor for HPE | Processor | 3 | Available |
| `P49621-B21` | Intel Xeon-Gold 6418H 2.1GHz 24-core 185W Processor for HPE | Processor | 4 | Available |
| `P67083-B21` | Intel Xeon-Gold 6534 3.9GHz 8-core 195W Processor for HPE | Processor | 4 | Available |
| `P67084-B21` | Intel Xeon-Gold 6544Y 3.6GHz 16-core 270W Processor for HPE | Processor | 4 | Available |
| `P67091-B21` | Intel Xeon-Silver 4510 2.4GHz 12-core 150W Processor for HPE | Processor | 4 | Available |
| `P67092-B21` | Intel Xeon-Silver 4514Y 2.0GHz 16-core 150W Processor for HPE | Processor | 4 | Available |
| `P67094-B21` | Intel Xeon-Gold 5520+ 2.2GHz 28-core 205W Processor for HPE | Processor | 4 | Available |
| `P67095-B21` | Intel Xeon-Gold 6530 2.1GHz 32-core 270W Processor for HPE | Processor | 4 | Available |
| `P49601-B21` | Intel Xeon-Gold 6434 3.7GHz 8-core 195W Processor for HPE | Processor | 3 | Available |
| `P49603-B21` | Intel Xeon-Platinum 8462Y+ 2.8GHz 32-core 300W Processor for HPE | Processor | 3 | Available |
| `P49611-B21` | Intel Xeon-Silver 4416+ 2.0GHz 20-core 165W Processor for HPE | Processor | 3 | Available |
| `P49612-B21` | Intel Xeon-Gold 5418Y 2.0GHz 24-core 185W Processor for HPE | Processor | 3 | Available |
| `P49615-B21` | Intel Xeon-Gold 6438Y+ 2.0GHz 32-core 205W Processor for HPE | Processor | 3 | Available |
| `P49622-B21` | Intel Xeon-Gold 6448H 2.4GHz 32-core 250W Processor for HPE | Processor | 3 | Available |
| `P49625-B21` | Intel Xeon-Platinum 8444H 2.9GHz 16-core 270W Processor for HPE | Processor | 3 | Available |
| `P49641-B21` | Intel Xeon-Gold 6421N 1.8GHz 32-core 185W Processor for HPE | Processor | 4 | Available |
| `P67090-B21` | Intel Xeon-Silver 4509Y 2.6GHz 8-core 125W Processor for HPE | Processor | 3 | Available |
| `P67097-B21` | Intel Xeon-Platinum 8558 2.1GHz 48-core 330W Processor for HPE | Processor | 3 | Available |
| `P67100-B21` | Intel Xeon-Bronze 3508U 2.1GHz 8-core 125W Processor for HPE | Processor | 3 | Available |
| `P67109-B21` | Intel Xeon-Platinum 8581V 2.0GHz 60-core 270W Processor for HPE | Processor | 3 | Available |
| `P68449-B21` | Intel Xeon-Platinum 8593Q 2.2GHz 64-core 385W Processor for HPE | Processor | 3 | Available |
| `P49597-B21` | Intel Xeon-Gold 5415+ 2.9GHz 8-core 150W Processor for HPE | Processor | 4 | Available |
| `P49599-B21` | Intel Xeon-Gold 6442Y 2.6GHz 24-core 225W Processor for HPE | Processor | 4 | Available |
| `P49602-B21` | Intel Xeon-Gold 6444Y 3.6GHz 16-core 270W Processor for HPE | Processor | 4 | Available |
| `P49607-B21` | Intel Xeon-Platinum 8480+ 2.0GHz 56-core 350W Processor for HPE | Processor | 4 | Obsolete (OB) |
*... [318 additional supply chain records omitted for brevity]*

### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)

*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*

| Product # | Description | Category | Lead Time Status | Presales Action |
|---|---|---|:---:|---|
| `P49630-B21` | Intel Xeon-Platinum 8490H 1.9GHz 60-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P67087-B21` | Intel Xeon-Platinum 8570 2.1GHz 56-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P67088-B21` | Intel Xeon-Platinum 8580 2.0GHz 60-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49600-B21` | Intel Xeon-Gold 6448Y 2.1GHz 32-core 225W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49604-B21` | Intel Xeon-Platinum 8460Y+ 2.0GHz 40-core 300W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49605-B21` | Intel Xeon-Platinum 8468 2.1GHz 48-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49606-B21` | Intel Xeon-Platinum 8470 2.0GHz 52-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49608-B21` | Intel Xeon-Gold 6458Q 3.1GHz 32-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49609-B21` | Intel Xeon-Platinum 8470Q 2.1GHz 52-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49613-B21` | Intel Xeon-Gold 5420+ 2.0GHz 28-core 205W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49616-B21` | Intel Xeon-Platinum 8452Y 2.0GHz 36-core 300W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49619-B21` | Intel Xeon-Gold 6414U 2.0GHz 32-core 250W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49631-B21` | Intel Xeon-Platinum 8468V 2.4GHz 48-core 330W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49632-B21` | Intel Xeon-Platinum 8458P 2.7GHz 44-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P49638-B21` | Intel Xeon-Gold 6438N 2.0GHz 32-core 205W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
*... [243 additional unpublished items omitted for brevity]*

