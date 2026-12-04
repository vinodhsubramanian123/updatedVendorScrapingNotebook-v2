# HPE Alletra_MP_B10000 — Synchronized Catalog Knowledge

**Target Product**: `Alletra_MP_B10000`

**Scope Identity**: `HPE/STORAGE/Alletra/Storage/Alletra_MP_B10000`

**Sync Timestamp**: 2026-12-04T07:26:58.554Z

**Total Verified SKUs**: `301` (`201` Hardware + `100` Services)

**Total Synced KnowledgeDeltas**: `24`

This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.

---

## 🚀 Executive Delta & Recent Change Summary

| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |
|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|
| **Hardware Components** | 201 | 0 | 0 | 0 | 0 | 0 | **CERTIFIED** |
| **Support Services & SLAs** | 100 | 0 | 0 | 0 | 0 | 0 | **CERTIFIED** |
| **Total Portfolio** | **301** | **0** | **0** | **0** | **0** | **0** | **ACTIVE** |


## Configured child menus

ACTIVE_SCOPE_UNVERIFIED.  Other selector states require separate observation.

## 🧱 Product Capability Manifest & Physical Envelope (Alletra_MP_B10000)

| Attribute | Certified Specification |
|---|---|
| **Platform & Form Factor** | `HPE Alletra Storage MP undefined` (2U+ Multi-Node) |
| **Compute & Expansion** | Max Sockets: `undefined` | OCP Slots: `undefined` | Base PCIe Slots: `undefined` | Max PSU Bays: `2` |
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

## 🏛️ 2. Family & Generation Rules (Alletra Storage)

*No verified family/generation rules are registered for this product.*

## 🎯 3. Chassis & Solution-Type Gotchas (Alletra_MP_B10000)

*No specific gotchas logged for Alletra_MP_B10000. Baseline chassis layout rules active.*

## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)

### Base Chassis & Form Factor Compatibility Gates

1. **[Controller Node Models]**: Max 2 Chassis
   - **Gated Rule Type**: `CHASSIS_GATE`
   - **Affected SKUs (1)**: `S0U32A`

### Component Mutual Exclusion Rules

1. **[Storage Preferences]**: R7C77A is only supported on rack-less solutions for S0R21A, S0S41A, S0S38A, S0S40A, S0S39A, S0S43A, S4V66A, S4V67A, S0R21B, S0S41B, S4V66B, S4V67B nodes
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `Arcus_ACPower_LowLine_WW_Intl`

2. **[Installation Options]**: Not applicable for S1R06A, S5S40A, R7D02A, R7D03A, S0S42A and S0R20A
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `No_Installation_Services`

3. **[Controller Node Models]**: B series nodes only supported for upgrades
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (8)**: `R7D02B`, `R7D03B`, `S0R20B`, `S0R21B`, `S0S41B`, `S0S42B`, `S4V66B`, `S4V67B`

4. **[Controller Node Models]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (4)**: `S4V66A`, `R7D03A`, `S0R21A`, `S0S38A`

5. **[Controller Node Models]**: TAA isSelected
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (5)**: `S4V67A`, `S0R20A`, `S0S40A`, `S0S41A`, `S0S42A`

6. **[Controller Node Models]**: Hide B10140
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `S0S39A`, `S0S43A`

7. **[Power Supplies]**: No Mix PowerSupply
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (3)**: `R7C77A`, `R7C78A`, `R9Z97A`

8. **[Power Supplies]**: If single Phase or threePhase is selected then DC Power Cables not supported 2
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (39)**: `295633-B22`, `AF556A`, `AF568A`, `AF593A`, `P22173-B21`, `P36877-B21`, `P78148-B21`, `P78155-B21`, `P78164-B21`, `R1C66A`, `A0K02A`, `A0N33A`, `AF557A`, `AF558A`, `AF559A`, `AF560A`, `AF561A`, `AF562A`, `AF564A`, `AF565A`, `AF566A`, `AF567A`, `AF569A`, `AF570A`, `AF572A`, `AF573A`, `AF591A`, `P08315-B21`, `P78130-B21`, `P78131-B21`, `P78144-B21`, `P78145-B21`, `P78147-B21`, `P78156-B21`, `P78157-B21`, `P78384-B21`, `P78940-B21`, `P78941-B21`, `R1C65A`

9. **[Power Supplies]**: Breaker Panel can be selected only if R7C78A is selected
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `G2H95A`, `Q9N54A`

10. **[Drive Enclosure]**: TAA isSelected
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `S0S46A`

11. **[Drive Enclosure]**: When S1J10A/S0S46A is selected, do not allow R8M59A to be selected
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `R8M59A`

12. **[Drive Enclosure]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (6)**: `S2T35A`, `JL271A`, `Q2F19A`, `R0Z25A`, `R0Z27A`, `R8M61A`

13. **[Drive Enclosure]**: When R7D02A or R7D03A or S0S42A or S0R20A or R7D02B or R7D03B or S0S42B or S0R20B is selected, do not allow R8M59A or R9F77A to be selected (for new configurations and upgrades)
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `R9F77A`

14. **[Capacity]**: Mixing is not allowed for initial configuration.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (4)**: `S1Z68A`, `R9H66A`, `R9H69A`, `R9H68A`

15. **[Capacity]**: Mixing is not allowed for initial configuration.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `S3L74A`, `S3L73A`

16. **[Back-End Switches]**: If “dcPowerFlag” is selected then S1S69A not supported
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `S1S69A`

17. **[Back-End Switches]**: S0A95A cannot be ordered with S3V78A/S4Q37A
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `S4Q37A`, `S3V78A`

18. **[Software]**: The S0A99AAE / S0A98AAE applicable for the drives configured as Add-ons/upgrades only
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `S0A98AAE`, `S0A99AAE`

19. **[Software]**: Max quantity of product limited by space available.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `S0A99A`

20. **[Software]**: This SKU can be selected only when HPE GreenLake = Yes
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `S1S85AAE`

## ⚠️ 4. Discontinued & Obsolete SKUs Registry

*No discontinued or reinstated SKUs detected for Alletra_MP_B10000. All cataloged SKUs are active.*

### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)

*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*

| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |
|---|---|---|---:|---|:---:|---|
| `Q9V95C` | HPE SN6650B 32Gb 128/48 48-port 32Gb Short Wave SFP+ Integrated Fibre Channel Switch | Software & Licenses | $2,50,004 | 11/20/2026 | 0.00% | ⚠️ Approaching EOL (11/20/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `R4G55B` | HPE SN3600B 32Gb 24/8 8-port 16Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | $13,899 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `S1R84B` | HPE SN6610C 32Gb 32/24 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | $37,640 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `Q9D36A` | HPE SN6610C 32Gb 24-port 16Gb Short Wave SFP+ Fibre Channel Enterprise Switch | Software & Licenses | $29,440 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `Q9D34A` | HPE SN6610C 32Gb 8-port 16Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | $9,530 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `R4D91A` | HPE SN6630C 32Gb 96-port/48-port 32Gb SFP+ Fibre Channel Switch | Software & Licenses | $1,50,490 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S1V09A` | HPE SN6710C 64Gb 24/8 32Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | $18,010 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S1V09B` | HPE SN6710C 64Gb 24/8 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | $18,170 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S0W94B` | HPE SN6720C 64Gb 48/48 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | $76,890 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S0W94A` | HPE SN6720C 64Gb 48/48 32Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | $1,12,910 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S1V11B` | HPE SN6720C 64Gb 48/24 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | $43,010 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `R0P12A` | HPE SN6620C 32Gb 48/24 Fibre Channel Switch | Software & Licenses | $29,020 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S2T79A` | HPE 200GbE 32QSFP56 Power to Connector Airflow Switch SN3700M with NVIDIA Cumulus | Software & Licenses | $56,100 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `S2T80A` | HPE 100GbE 64QSFP28 Power to Connector Airflow Switch SN4600cM with NVIDIA Cumulus | Software & Licenses | $76,500 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `K2Q21A` | HPE C-series 3M Passive Copper SFP+ Cable | Cables & Enablement Kits | $467 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `K2Q22A` | HPE C-series 5M Passive Copper SFP+ Cable | Cables & Enablement Kits | $535 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `QK701A` | HPE C-series SFP+ to SFP+ Active Copper 7.0m Direct Attach Cable | Cables & Enablement Kits | $1,216 | 10/23/2026 | 0.00% | ⚠️ Approaching EOL (10/23/2026). Valid for immediate builds; verify multi-year roadmaps. |

## 📊 5b. Category-Level Trends & Significant Price Adjustments

### Category Portfolio Delta & Planning Intelligence

| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |
|---|---:|---:|---:|---:|---:|---|
| **Accessories & Infrastructure** | 4 | 0 | 0 | 4 | 0 | Stable portfolio |
| **Storage Controllers** | 10 | 0 | 0 | 10 | 0 | Stable portfolio |
| **Power Supplies** | 4 | 0 | 0 | 4 | 0 | Stable portfolio |
| **Cables & Enablement Kits** | 91 | 0 | 0 | 91 | 0 | Stable portfolio |
| **Software & Licenses** | 48 | 0 | 0 | 48 | 0 | Stable portfolio |
| **Networking** | 31 | 0 | 0 | 31 | 0 | Stable portfolio |
| **Drive Enclosures / Drives** | 12 | 0 | 0 | 12 | 0 | Stable portfolio |
| **Support Services** | 1 | 0 | 0 | 1 | 0 | Stable portfolio |

## 🔄 5. Recent Attribute & Specification Modifications Log

*No attribute or specification changes recorded across catalog snapshots.*

## 🧩 6. Same-Product CTO Variant Matrix

| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |
|--------------------|----------------|------------|-------------|--------------|
| **Alletra_MP_B10000** | Alletra | Storage | Array | `S0B84A` |

## 📦 9. Solution Manifest, EDT & Commercial Baseline

**Configuration Profile**: `OCA Config 2Icon ID: I158544799-01C2BEDT: 24 - 30 days` | **Icon ID**: `I158544799-01C2B` | **Estimated Delivery Time (EDT)**: `24 - 30 days`

### Structural Field & Evidence Coverage

- **Row Types**: HARDWARE_OPTION: 190, INTERNAL_CONFIGURATION: 14, SUPPORT_SERVICE: 95, SOFTWARE_SUBSCRIPTION: 2
- **Price States**: PRICED: 203, UNPRICED: 98
- **Lead-Time Measurement**: Numeric Days: 166, ETA Date Only: 0, Unpublished: 135
- **Visibility Coverage**: VISIBLE: 227, SELECTOR_HIDDEN: 74

## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence

### Confirmed Component Delivery SLAs

| Product # | Description | Category | Lead Time | Channel Status |
|---|---|---|---:|---|
| `R7C75A` | HPE Alletra Storage MP 10000 2U Chassis | Accessories & Infrastructure | 3 | Available |
| `R7D02A` | HPE Alletra Storage MP B10230 Controller Node | Storage Controllers | 14 | Available |
| `R7D02B` | HPE Alletra Storage MP B10230 Controller Node Field Upgrade | Storage Controllers | 3 | Not published by OCA |
| `R7D03B` | HPE Alletra Storage MP B10240 Controller Node Field Upgrade | Storage Controllers | 3 | Not published by OCA |
| `S0R21B` | HPE Alletra Storage MP B10130 Controller Node Field Upgrade | Storage Controllers | 3 | Not published by OCA |
| `S4V66B` | HPE Alletra Storage MP B10140 Controller Node Field Upgrade | Storage Controllers | 3 | Not published by OCA |
| `S4V66A` | HPE Alletra Storage MP B10140 Controller Node | Storage Controllers | 3 | Not published by OCA |
| `R7D03A` | HPE Alletra Storage MP B10240 Controller Node | Storage Controllers | 14 | Not published by OCA |
| `S0R21A` | HPE Alletra Storage MP B10130 Controller Node | Storage Controllers | 14 | Not published by OCA |
| `S0S38A` | HPE Alletra Storage MP B10120 Controller Node | Storage Controllers | 14 | Not published by OCA |
| `R7C76A` | HPE Alletra Storage MP C14 1600W AC Power Supply | Power Supplies | 4 | Available |
| `R7C77A` | HPE Alletra Storage MP C20 1500W/1800W AC Power Supply | Power Supplies | 4 | Not published by OCA |
| `R9Z97A` | HPE Alletra Storage MP C14 2200W AC Power Supply | Power Supplies | 14 | Not published by OCA |
| `R7C78A` | HPE Alletra Storage MP 1600W -48VDC Power Supply | Power Supplies | 4 | Not published by OCA |
| `R9R55A` | HPE C13 - Schuko 250V 10Amp EU Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R66A` | HPE C19 - C20 250V 16Amp Gray 2m WW Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R67A` | HPE C19 - C20 250V 16Amp Gray 2m IN Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R68A` | HPE C19 - AS3112 250V 15Amp AU Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R69A` | HPE C19 - Schuko 250V 16Amp EU Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R71A` | HPE C19 - NEMA 5-15P 125V 15Amp US Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R73A` | HPE C19 - JIS8303 125V 16Amp TW/JP Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R74A` | HPE NEMA L6-30P - C19 250V 20Amp 4.5m US/JP Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R76A` | HPE C19 - SANS164-1 250V 16Amp ZA Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R77A` | HPE C19 - SI32 250V 16Amp IL Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R79A` | HPE C19 - WS-010A 250V 16Amp KR Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9S00A` | HPE C13 - C14 250V 10Amp Gray 1.4m WW Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9S03A` | HPE C19 - C20 250V 16Amp Black 2.5m IN Power Cord | Cables & Enablement Kits | 3 | Available |
| `R9R52A` | HPE C13 - C14 250V 10Amp Black 1.4m WW Power Cord | Cables & Enablement Kits | 8 | Available |
| `R9R53A` | HPE C13 - C14 250V 10Amp Black 1.37m IN Power Cord | Cables & Enablement Kits | 8 | Available |
| `R9R54A` | HPE C13 - AS3112 250V 10Amp AU Power Cord | Cables & Enablement Kits | 8 | Available |
*... [136 additional supply chain records omitted for brevity]*

### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)

*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*

| Product # | Description | Category | Lead Time Status | Presales Action |
|---|---|---|:---:|---|
| `S0S39A` | HPE Alletra Storage MP B10140 100GbE Controller Node | Storage Controllers | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `K2Q17A` | HPE SN6010C 48-port 16Gb Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R0Q97A` | HPE SN6010C 16Gb 12-port 16Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `K2Q16A` | HPE SN6010C 12-port 16Gb Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `S1R84B` | HPE SN6610C 32Gb 32/24 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `Q9D36A` | HPE SN6610C 32Gb 24-port 16Gb Short Wave SFP+ Fibre Channel Enterprise Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `Q9D34A` | HPE SN6610C 32Gb 8-port 16Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R4D91A` | HPE SN6630C 32Gb 96-port/48-port 32Gb SFP+ Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `S1V09A` | HPE SN6710C 64Gb 24/8 32Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `S1V09B` | HPE SN6710C 64Gb 24/8 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `S0W94B` | HPE SN6720C 64Gb 48/48 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `S0W94A` | HPE SN6720C 64Gb 48/48 32Gb Short Wave SFP+ Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `S1V11B` | HPE SN6720C 64Gb 48/24 32Gb Short Wave SFP+ Fibre Channel v2 Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R0P12A` | HPE SN6620C 32Gb 48/24 Fibre Channel Switch | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `R9F64A` | HPE Networking CX8325-48Y8C Port-to-Power Airflow 6xFan 2xPSU Switch Bundle | Software & Licenses | **Unpublished** | Verify distributor inventory prior to SLA commitment |
*... [3 additional unpublished items omitted for brevity]*

