# HPE Synergy_12000_Frame — Synchronized Catalog Knowledge

**Target Product**: `Synergy_12000_Frame`

**Scope Identity**: `HPE/COMPOSITE/Synergy/General/Synergy_12000_Frame`

**Sync Timestamp**: 2026-12-04T07:29:19.237Z

**Total Verified SKUs**: `320` (`256` Hardware + `64` Services)

**Total Synced KnowledgeDeltas**: `29`

This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.

---

## 🚀 Executive Delta & Recent Change Summary

| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |
|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|
| **Hardware Components** | 256 | 0 | 0 | 25 | 0 | 0 | **CERTIFIED** |
| **Support Services & SLAs** | 64 | 0 | 0 | 0 | 0 | 0 | **CERTIFIED** |
| **Total Portfolio** | **320** | **0** | **0** | **25** | **0** | **0** | **ACTIVE** |


## Configured child menus

OBSERVED_CONFIGURED_CHILD_MENUS. Observed child base SKUs 876852-B21, 867796-B21.  Other selector states require separate observation.

## 🧱 Product Capability Manifest & Physical Envelope (Synergy_12000_Frame)

| Attribute | Certified Specification |
|---|---|
| **Platform & Form Factor** | `HPE Synergy 12000` (10U Blade Frame) |
| **Compute & Expansion** | Max Sockets: `undefined` | OCP Slots: `0` | Base PCIe Slots: `0` | Max PSU Bays: `12` |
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

## 🎯 3. Chassis & Solution-Type Gotchas (Synergy_12000_Frame)

1. **[LEARN_SYNERGY_12000_FRAME_WORKFLOW_DUAL_PUBLICATION_ADVISORY_20261029] Synergy_12000_Frame** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_12000_Frame CTO Server`):
   - **Rule**: Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Google Sheets is not a supported NotebookLM Drive source. A recent upload timestamp does not refresh old vendor observations.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

2. **[LEARN_SYNERGY_12000_FRAME_WORKFLOW_SOURCE_RETIREMENT_ADVISORY_20261029] Synergy_12000_Frame** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_12000_Frame CTO Server`):
   - **Rule**: Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata before removing only managed stale catalog snapshots. Preserve QuickSpecs, separate learnings, shared enclosure/fabric sources and unrelated documents. Inventory absence is not authority to remove another product source.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

3. **[LEARN_SYNERGY_12000_FRAME_WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY_20261029] Synergy_12000_Frame** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_12000_Frame CTO Server`):
   - **Rule**: Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending dated vendor evidence; resolve contradictions before promoting hardware dependencies. Conflicting quantity claims require dated evidence for this exact product and selector state.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

4. **[LEARN_SYNERGY_12000_DUAL_SLOT_PSU_ADAPTER_12PSU_20261124] Synergy_12000_Frame** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_12000_Frame CTO Server`):
   - **Rule**: 6x HPE Synergy Dual Slot Power Supply Adapters (P44074-B21) expand a Synergy 12000 Frame (P51174-B21) from 6 physical PSU bays to 12x HPE 1800W-2200W Flex Slot Titanium PSUs (P44712-B21) per frame (verified across 2-frame 24-PSU UCID 5158592304-01 and 3-frame 36-PSU UCID 5158590124-02 OCA builds). Multi-frame roles are encoded inside sequential frames Synergy 12000 Frame #1/#2/#3 via 859493-B21 (Master1 FIO + Composer2 872957-B21), 859494-B22 (Master2 FIO + Composer2), and Satellite frames (no Master FIO / no Composer2).
   - **Affected SKU**: `P44074-B21` | **Required Dependency**: `P44712-B21`

5. **[LEARN_SYNERGY_6PLANE_CABLING_AND_PORT_BUDGET_20261125] Synergy_12000_Frame** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Synergy_12000_Frame CTO Server`):
   - **Rule**: HPE OCA does not validate Synergy inter-frame or northbound cabling. Enforce 6-plane completeness via synergy_cabling_auditor.js: (1) Internal midplane (blades & Composer2 = 0 cables); (2) Frame power jumpers (P44712-B21 ships with C13-C14 cords and requires AF590A C20-C13 jumpers for C20 PDUs); (3) FLM 876852-B21 HA ring needs 0/2/3 10GbE SFP+ LINK DACs or optics for 1/2/3 frames plus 2x MGMT uplinks (e.g. 453154-B21) per ring, and never raw CAT6A without 813874-B21; (4) Ethernet 300Gb ICL needs 2x CXP28 cables per 50Gb ILM (867793-B21) for full 50Gb (0/4/8 for 1/2/3 frames) with zero LSZH/Plenum mixing; (5) Master F32 Q7/Q8 horizontal stacking requires 2x 100Gb QSFP28 cables per pair (BiDi optics forbidden in Q7/Q8), and total stacking + uplink QSFP28 endpoints must fit within 8 cages per F32; (6) Brocade FC Q2E57A/P77653-B21 ship with 4x SW optics and 0 fiber cables, requiring OM4 LC/LC or MPO breakout cables.
   - **Affected SKU**: `867796-B21` | **Required Dependency**: `845406-B21`


## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)

### Component Mutual Exclusion Rules

1. **[Compute and Storage]**: Non-TAA Model cannot support TAA products.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (11)**: `871940-B22`, `871941-B22`, `871942-B22`, `P22139-B22`, `P39531-B22`, `P83805-B21#GTA`, `P68217-B21#GTA`, `P83806-B21#GTA`, `871929-B22`, `871930-B22`, `871931-B22`

2. **[Compute and Storage]**: CTO Compute and Storage Modules can only be configured in a CTO Frame.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (18)**: `871943-B21`, `871945-B21`, `871946-B21`, `826950-B21`, `826951-B21`, `826952-B21`, `826953-B21`, `826954-B21`, `834483-B21`, `834484-B21`, `871932-B21`, `871933-B21`, `871934-B21`, `826956-B21`, `826957-B21`, `826958-B21`, `834480-B21`, `834481-B21`

3. **[Compute and Storage]**: CTO Compute and Storage Modules can only be configured in a CTO Frame.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `755984-B21`

4. **[Management Hardware]**: Mixing Composer and Composer 2 is not allowed
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `804353-B21`

5. **[Management Hardware]**: Non-TAA Model cannot support TAA products.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (4)**: `804353-B22`, `804937-B22`, `872957-B22`, `P73869-B22`

6. **[Management Hardware]**: If HPE Synergy 4-port Frame Link Module is included in the 12000 Frame, Synergy Image Streamer on Synergy Composer cannot be selected.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `804937-B21`

7. **[Management Hardware]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P54624-B21`

8. **[Management Hardware]**: Mixing of Composer 2 and Composer 2 Plus modules is not allowed.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P73869-B21`

9. **[Management Hardware]**: Either Frame link Module or 4p Frame Link Module can be selected. Mixing is not allowed.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `804942-B21`

10. **[Management Hardware]**: Non-TAA Model cannot support TAA products.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `804942-B22`

11. **[Interconnects]**: Non-TAA Model cannot support TAA products.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (5)**: `867793-B22`, `779215-B22`, `779218-B22`, `799330-B22`, `30 867796-B22`

12. **[Interconnects]**: Product is obsolete
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `489184-B21`

13. **[Interconnects]**: Product not supported
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (14)**: `648312-B21`, `658247-B21`, `674280-B21`, `674281-B21`, `674282-B21`, `674283-B21`, `674284-B21`, `829914-B21`, `829915-B21`, `829916-B21`, `843191-B21`, `843192-B21`, `843193-B21`, `846041-B21`

14. **[Interconnects]**: Cannot mix together in the same Synergy 12000 Frame
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `794502-B23`

15. **[Power]**: Model X - No Mixing of Power Supplies is allowed. All selected Power Supplies must be of the same part number. Minimum should be determined based on the Power Advisor Program. (Minimum is always at least 2 - Power Advisor Program will indicate scenarios in which more than 2 is required)
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (11)**: `798095-B21`, `798096-B21`, `876929-B21`, `P27749-B21`, `P27750-B21`, `798099-B21`, `798100-B21`, `798101-B21`, `798102-B21`, `798342-B21`, `798349-B21`

16. **[Power]**: This cable kit support with only the following power supplies
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (8)**: `J6X00A`, `P9B75A`, `J6W98A`, `J6W99A`, `J6X01A`, `J6X02A`, `J6X03A`, `P9B77A`

17. **[Power]**: This option cable kit contains 6 six power cords and support only with the following power supplies
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `872035-B21`

## ⚠️ 4. Discontinued & Obsolete SKUs Registry

*No discontinued or reinstated SKUs detected for Synergy_12000_Frame. All cataloged SKUs are active.*

### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)

*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*

| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |
|---|---|---|---:|---|:---:|---|
| `P39531-B21` | HPE Synergy 480 Gen11 Configure-to-order Compute Module | Frame Options | $3,463 | 09/08/2026 | 0.00% | ⚠️ Approaching EOL (09/08/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P83805-B21` | HPE Synergy 480 Gen11 Solution Compute Node | Frame Options | $3,463 | 09/10/2026 | 0.00% | ⚠️ Approaching EOL (09/10/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P83805-B21` | HPE Synergy 480 Gen11 for SAP HANA Compute Node | Accessories & Infrastructure | $0 | 09/10/2026 | 0.00% | ⚠️ Approaching EOL (09/10/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `835386-B21` | HPE Synergy D3940 12Gb SAS CTO Drive Enclosure with 40 SFF (2.5in) Drive Bays | Accessories & Infrastructure | $4,411 | 11/30/2026 | 0.00% | ⚠️ Approaching EOL (11/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `872957-B21` | HPE Synergy Composer2 Management Appliance | Management Hardware | $10,400 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P54624-B21` | HPE Synergy Composer2 Management Appliance Kit | Management Hardware | $10,400 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `755985-B21` | HPE Synergy 12Gb SAS Connection Module with 12 Internal Ports | Networking | $2,099 | 11/30/2026 | 0.00% | ⚠️ Approaching EOL (11/30/2026). Valid for immediate builds; verify multi-year roadmaps. |

## 📊 5b. Category-Level Trends & Significant Price Adjustments

### Category Portfolio Delta & Planning Intelligence

| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |
|---|---:|---:|---:|---:|---:|---|
| **Chassis** | 1 | 0 | 1 | 0 | 0 | 🔄 Attributes/specifications updated (1 SKUs) |
| **Frame Options** | 39 | 0 | 39 | 0 | 0 | 🔄 Attributes/specifications updated (39 SKUs) |
| **Accessories & Infrastructure** | 31 | 0 | 31 | 0 | 0 | 🔄 Attributes/specifications updated (31 SKUs) |
| **Drive Enclosures / Drives** | 2 | 0 | 2 | 0 | 0 | 🔄 Attributes/specifications updated (2 SKUs) |
| **Management Hardware** | 6 | 0 | 6 | 0 | 0 | 🔄 Attributes/specifications updated (6 SKUs) |
| **Networking** | 41 | 0 | 41 | 0 | 0 | 🔄 Attributes/specifications updated (41 SKUs) |
| **Cables & Enablement Kits** | 81 | 0 | 81 | 0 | 0 | 🔄 Attributes/specifications updated (81 SKUs) |
| **Tape Drives** | 5 | 0 | 5 | 0 | 0 | 🔄 Attributes/specifications updated (5 SKUs) |
| **Software & Licenses** | 37 | 0 | 37 | 0 | 0 | 🔄 Attributes/specifications updated (37 SKUs) |
| **Cooling / Thermal** | 1 | 0 | 1 | 0 | 0 | 🔄 Attributes/specifications updated (1 SKUs) |
| **Power Supplies** | 13 | 0 | 13 | 0 | 0 | 🔄 Attributes/specifications updated (13 SKUs) |

## 🔄 5. Recent Attribute & Specification Modifications Log

| Timestamp | Source | SKU | Attribute | Old Value | New Value | Detail |
|-----------|--------|-----|-----------|-----------|-----------|--------|
| 2026-11-12 | Services | `F5Z52AAE` | Speed Tier | Unpublished | **N/A** | Speed Tier: "Unpublished" → "N/A" |
| 2026-11-12 | Services | `F5Z52AAE` | Portal Visibility | PORTAL_CONDITIONAL | **N/A** | Portal Visibility: "PORTAL_CONDITIONAL" → "N/A" |
| 2026-11-12 | Services | `F5Z52AAE` | Condition Type | PORTAL_CONDITIONAL_VIEW | **N/A** | Condition Type: "PORTAL_CONDITIONAL_VIEW" → "N/A" |
| 2026-11-12 | Services | `F5Z52AAE` | Vendor Recommended | false | **N/A** | Vendor Recommended: "false" → "N/A" |
| 2026-11-12 | Services | `F5Z52AAE` | Vendor Attributes | {"listPrice":12429} | **N/A** | Vendor Attributes: "{"listPrice":12429}" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Main Category | Drive Enclosures / Drives | **Software & Licenses** | Main Category: "Drive Enclosures / Drives" → "Software & Licenses" |
| 2026-11-12 | Services | `P9P38AAE` | Sub-Category | Hard Disk Drives (SAS/SATA) | **Server Management & Operating System Licenses** | Sub-Category: "Hard Disk Drives (SAS/SATA)" → "Server Management & Operating System Licenses" |
| 2026-11-12 | Services | `P9P38AAE` | Description | Hortonworks OnSt Tng Del Ad Stu PD E-LTU | **N/A** | Description: "Hortonworks OnSt Tng Del Ad Stu PD E-LTU" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Constraint | max 24 | **N/A** | Constraint: "max 24" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Rule/Note | Selection constraint for Hard Disk Drives (SAS/SATA): max 24; Q5U42AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; L4Z37AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V17AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V16AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V20AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M27AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M28AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A41AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A42AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V13AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V12AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V18AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M31AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M29AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M30AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A45AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A43AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A44AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V15AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V14AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V19AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; JP408AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U39AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U41AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U44AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U43AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U40AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; F5Z52AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9P38AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL | **N/A** | Rule/Note: "Selection constraint for Hard Disk Drives (SAS/SATA): max 24; Q5U42AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; L4Z37AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V17AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V16AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V20AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M27AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M28AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A41AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A42AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V13AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V12AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V18AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M31AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M29AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; G7M30AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A45AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A43AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9A44AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V15AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V14AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9V19AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; JP408AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U39AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U41AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U44AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U43AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; Q5U40AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; F5Z52AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL; P9P38AAE conditional visibility: portal selector activation required (OB); PORTAL_CONDITIONAL" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Max Qty | 24 | **N/A** | Max Qty: "24" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Option Type | Service | **N/A** | Option Type: "Service" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Start Date | 05/06/2016 | **N/A** | Start Date: "05/06/2016" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Discontinued Date | 07/31/2020 | **N/A** | Discontinued Date: "07/31/2020" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Lifecycle Status | Obsolete (OB) | **N/A** | Lifecycle Status: "Obsolete (OB)" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | CLIC Status | Unpublished | **N/A** | CLIC Status: "Unpublished" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Lifecycle Badge | OB | **N/A** | Lifecycle Badge: "OB" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Availability | Obsolete (OB) | **N/A** | Availability: "Obsolete (OB)" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Lead Time | Unpublished | **N/A** | Lead Time: "Unpublished" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Lead Time Source | Unpublished | **N/A** | Lead Time Source: "Unpublished" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Speed Tier | Unpublished | **N/A** | Speed Tier: "Unpublished" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Portal Visibility | PORTAL_CONDITIONAL | **N/A** | Portal Visibility: "PORTAL_CONDITIONAL" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Condition Type | PORTAL_CONDITIONAL_VIEW | **N/A** | Condition Type: "PORTAL_CONDITIONAL_VIEW" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Vendor Recommended | false | **N/A** | Vendor Recommended: "false" → "N/A" |
| 2026-11-12 | Services | `P9P38AAE` | Vendor Attributes | {"listPrice":530} | **N/A** | Vendor Attributes: "{"listPrice":530}" → "N/A" |

### Current Scrape SKU Attribute Deltas

| SKU | Source | Diff Status | Attribute Changes (Old → New) |
|-----|--------|-------------|-------------------------------|
| `P51174-B21` | Hardware | ATTRIBUTE_CHANGED | Start Date: "(None)" → "03/06/2023"; Discontinued Date: "(None)" → "09/30/2032"; Lead Time: "(None)" → "14 days"; Lead Time Source: "Not published by OCA" → "OCA candidate estimate"; Lead Time Days: "(None)" → "14"; Speed Tier: "Unpublished" → "OCA Estimate" |
| `835386-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Lead Time: "4" → "Unpublished"; Lead Time Source: "OCA row attribute" → "Unpublished"; Lead Time Days: "4" → "(None)"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Unpublished"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":4411,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Obsolete","listPrice":4411,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `872957-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Active" → "EOL Warning (90-Day)"; Lifecycle Badge: "(None)" → "90"; Availability: "Available" → "EOL Warning (90-Day)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":10400,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"90-Day Warning","listPrice":10400,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P54624-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Active" → "EOL Warning (90-Day)"; Lifecycle Badge: "(None)" → "90"; Availability: "Not published by OCA" → "EOL Warning (90-Day)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":10400,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"90-Day Warning","listPrice":10400,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `755985-B21` | Hardware | ATTRIBUTE_CHANGED | Lifecycle Status: "Direct Ship (DS)" → "Obsolete (OB)"; Lifecycle Badge: "DS" → "OB"; Availability: "Direct Ship (DS)" → "Obsolete (OB)"; Lead Time: "4" → "Unpublished"; Lead Time Source: "OCA row attribute" → "Unpublished"; Lead Time Days: "4" → "(None)"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Unpublished"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Direct Ship","listPrice":2099,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Obsolete","listPrice":2099,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `489184-B21` | Hardware | ATTRIBUTE_CHANGED | Description: "HPE 4X QDR InfiniBand Switch Module for c-Class BladeSystem                       Product is obsolete: 489184-B21 ($c)" → "HPE 4X QDR InfiniBand Switch Module for c-Class BladeSystem"; Rule/Note: "Product is obsolete; 489184-B21 conditional visibility: portal selector activation required (Product is obsolete); PORTAL_CONDITIONAL" → "Product is obsolete: 489184-B21 ($c)" |
| `845416-B21` | Hardware | ATTRIBUTE_CHANGED | Discontinued Date: "08/31/2027" → "08/31/2028" |
| `845424-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4302,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4302,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P51175-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "11"; Lead Time Days: "4" → "11"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":300,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"11","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":300,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P44712-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "14"; Lead Time Days: "4" → "14"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1588,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1588,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P44074-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "11"; Lead Time Days: "4" → "11"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":295,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"11","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":295,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `A0N33A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "8"; Lead Time Days: "14" → "8"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":78,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":78,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF556A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "8"; Lead Time Days: "3" → "8"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF558A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "21"; Lead Time Days: "4" → "21"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":65,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":65,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF560A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "8"; Lead Time Days: "4" → "8"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF561A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "8"; Lead Time Days: "4" → "8"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF562A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "21"; Lead Time Days: "4" → "21"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":194,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":194,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF564A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "21"; Lead Time Days: "4" → "21"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF565A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF566A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "21"; Lead Time Days: "14" → "21"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF567A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "21"; Lead Time Days: "4" → "21"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":65,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":65,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF568A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "3" → "21"; Lead Time Days: "3" → "21"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":71,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":71,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF569A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":65,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":65,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `AF570A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "8"; Lead Time Days: "4" → "8"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"8","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":55,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P9B77A` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "4" → "21"; Lead Time Days: "4" → "21"; Speed Tier: "Fast-Ship Certified (<=7d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":99,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"21","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":99,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |

## 🧩 6. Same-Product CTO Variant Matrix

| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |
|--------------------|----------------|------------|-------------|--------------|
| **Synergy_12000_Frame** | Synergy | General | Frame | `P51174-B21` |

### Structural Field & Evidence Coverage

- **Row Types**: BASE_SYSTEM: 1, HARDWARE_OPTION: 220, INTERNAL_CONFIGURATION: 5, SOFTWARE_SUBSCRIPTION: 95
- **Price States**: PRICED: 256, UNPRICED: 64, ZERO_UNCONFIRMED: 1
- **Lead-Time Measurement**: Numeric Days: 73, ETA Date Only: 0, Unpublished: 248
- **Visibility Coverage**: VISIBLE: 261, SELECTOR_HIDDEN: 60

## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence

### Confirmed Component Delivery SLAs

| Product # | Description | Category | Lead Time | Channel Status |
|---|---|---|---:|---|
| `P51174-B21` | HPE Synergy 12000 Configure-to-order Frame | Chassis | 14 days | Available in OCA product catalog |
| `P68217-B21` | HPE Synergy 480 Gen12 Configure-to-order Compute Module | Frame Options | 4 | Available |
| `P83806-B21` | HPE Synergy 480 Gen12 Solution Compute Node | Frame Options | 4 | Available |
| `872957-B21` | HPE Synergy Composer2 Management Appliance | Management Hardware | 4 | EOL Warning (90-Day) |
| `P54624-B21` | HPE Synergy Composer2 Management Appliance Kit | Management Hardware | 4 | EOL Warning (90-Day) |
| `876852-B21` | HPE Synergy 4-port Frame Link Module | Management Hardware | 3 | Available |
| `P06458-B21` | HPE Synergy 4-port Frame Link Module USB Adapter | Management Hardware | 3 | Available |
| `867793-B21` | HPE Synergy 50Gb Interconnect Link Module | Networking | 3 | Available |
| `867796-B21` | HPE Virtual Connect SE 100Gb F32 Module for Synergy | Networking | 3 | Available |
| `P77653-B21` | Brocade 64Gb Fibre Channel Module for HPE Synergy | Networking | 3 | Available |
| `799330-B21` | HE Synergy 10Gb Pass-Thru Module | Networking | 4 | Obsolete (OB) |
| `876259-B21` | HPE Virtual Connect SE 32Gb Fibre Channel Module for Synergy | Networking | 4 | Available |
| `487655-B21` | HPE BladeSystem c-Class 10GbE SFP+ to SFP+ 3m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `537963-B21` | HPE BladeSystem c-Class 10GbE SFP+ to SFP+ 5m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `720211-B21` | HPE BladeSystem c-Class 40G QSFP+ to QSFP+ 15m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `721064-B21` | HPE BladeSystem c-Class 40G QSFP+ to 4x10G SFP+ 3m Direct Attach Copper Splitter Cable | Cables & Enablement Kits | 3 | Available |
| `721076-B21` | HPE BladeSystem c-Class QSFP+ to 4x10G SFP+ 15m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845406-B21` | HPE 100Gb QSFP28 to QSFP28 3m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `845408-B21` | HPE 100Gb QSFP28 to QSFP28 5m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `845410-B21` | HPE 100Gb QSFP28 to QSFP28 7m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845414-B21` | HPE 100Gb QSFP28 to QSFP28 15m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845416-B21` | HPE 100Gb QSFP28 to 4x25Gb SFP28 3m Direct Attach Copper Cable | Cables & Enablement Kits | 3 | Available |
| `845420-B21` | HPE QSFP28 to 4x25Gb SFP28 7m Active Optical Cable | Cables & Enablement Kits | 3 | Available |
| `845424-B21` | HPE QSFP28 to 4x25Gb SFP28 15m Active Optical Cable | Cables & Enablement Kits | 14 | Available |
| `J9283B` | HPE X242 10G SFP+ to SFP+ 3m Direct Attach Copper Cable | Cables & Enablement Kits | 5 | Obsolete (OB) |
| `JD097C` | HPE Networking X240 10G SFP+ SFP+ 3m DAC Cable | Cables & Enablement Kits | 13 | Available |
| `JG081C` | HPE Networking X240 10G SFP+ SFP+ 5m DAC Cable | Cables & Enablement Kits | 13 | Available |
| `G9Q68A` | HPE NonStop Category 6A 21 Foot Cable | Networking | 3 | Available |
| `861412-B21` | HPE Synergy Frame Link Module CAT6A 1.2m Cable | Networking | 8 | Available |
| `861413-B21` | HPE Synergy Frame Link Module CAT6A 3m Cable | Networking | 8 | Available |
*... [43 additional supply chain records omitted for brevity]*

### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)

*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*

| Product # | Description | Category | Lead Time Status | Presales Action |
|---|---|---|:---:|---|
| `871929-B21` | HPE Synergy 660 Gen10 Configure-to-order Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `871930-B21` | HPE Synergy 660 Gen10 Configure-to-order without Drive Bays Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `871931-B21` | HPE Synergy 660 Gen10 Configure-to-order Premium Backplane Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `Q9Q89A` | HPE Synergy 660 Gen10 for SAP HANA Tailored Datacenter Integration Compute Block | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R1R49A` | HPE Synergy 660 Gen10 for SAP HANA Compute Block | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `834482-B21` | HPE Synergy 680 Gen9 4S-EX Configure-to-order Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `871943-B21` | HPE Synergy 480 Gen10 6130 2P 64GB-R P204i-c SAS Performance Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `871945-B21` | HPE Synergy 480 Gen10 5118 1P 32GB-R E208i-c Base Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `834480-B21` | HPE Synergy 680 Gen9 4S-EX Performance Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `834481-B21` | HPE Synergy 680 Gen9 4S-EX Base Compute Module | Frame Options | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `804937-B21` | HPE Synergy Image Streamer | Accessories & Infrastructure | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P73869-B21` | HPE Composer2 Plus Management Appliance | Management Hardware | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P68134-B21` | HPE Virtual Connect 64Gb Fibre Channel Module for HPE Synergy | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `779224-B23` | HPE Synergy 40Gb F8 Switch Module | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `K2Q83A` | Brocade 16Gb/12 Fibre Channel SAN Switch Module for HPE Synergy | Networking | **Unpublished** | Verify distributor inventory prior to SLA commitment |
*... [41 additional unpublished items omitted for brevity]*

