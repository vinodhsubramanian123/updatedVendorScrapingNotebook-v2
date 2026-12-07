# HPE DL380a_Gen12 — Synchronized Catalog Knowledge

**Target Product**: `DL380a_Gen12`

**Scope Identity**: `HPE/SERVER/ProLiant/Gen12/DL380a_Gen12`

**Sync Timestamp**: 2026-12-07T07:39:36.954Z

**Total Verified SKUs**: `810` (`531` Hardware + `279` Services)

**Total Synced KnowledgeDeltas**: `55`

This source file ensures Gemini NotebookLM RAG reasoning stays 100% synchronized with local Antigravity AI physical pre-checks, catalog deltas, historical price trails, support service SLAs, and learned vendor portal feedback.

---

## 🚀 Executive Delta & Recent Change Summary

| Category | Total SKUs | Added (Last Scrape) | Price Changed | Attribute Changed | Price & Attr Changed | Reinstated | Status |
|----------|------------|---------------------|---------------|-------------------|----------------------|------------|--------|
| **Hardware Components** | 531 | 0 | 0 | 71 | 55 | 0 | **CERTIFIED** |
| **Support Services & SLAs** | 279 | 0 | 0 | 7 | 23 | 0 | **CERTIFIED** |
| **Total Portfolio** | **810** | **0** | **0** | **78** | **78** | **0** | **ACTIVE** |


## Configured child menus

OBSERVED_CONFIGURED_CHILD_MENUS.  Other selector states require separate observation.

## 🧱 Product Capability Manifest & Physical Envelope (DL380a_Gen12)

| Attribute | Certified Specification |
|---|---|
| **Platform & Form Factor** | `HPE ProLiant DL Gen12` (4U Rack) |
| **Compute & Expansion** | Max Sockets: `2` | OCP Slots: `2` | Base PCIe Slots: `4` | Max PSU Bays: `8` |
| **Memory Architecture** | `DDR5` | 8 ch/socket (2 DPC) | Max 16/socket (32 chassis) | Valid/socket: `[1, 2, 4, 6, 8, 12, 16]` |
| **Storage Bays** | baseSffBays=4, maxFrontSffBays=8, maxFrontLffBays=12, maxFrontEdsffBays=8 |
| **Default Support Policy** | `TECH_CARE_BASIC` (3Y) — SKU `HU4B2A30C4V` |


## Selector-Revealed Conditional Options (Scoped Observations)

**Scope Notice**: Revealed during scoped live portal selector probe and restored cleanly afterwards. Coverage is restricted to the visited selector state(s); other untested chassis/controller/backplane selector combinations were not swept.

| Product # | Description | Trigger Selector | List Price (USD) | Lead Time (Days) | Discontinued | Lifecycle |
|---|---|---|---:|---:|---|---|
| `S0K89C` | NVIDIA L4 24GB PCIe Accelerator for HPE | `P75008-B21+P74685-B21` | $10,589 | 4 | 04/30/2028 | Active |
| `S2L70C` | NVIDIA L40S 48GB PCIe Accelerator | `P75008-B21+P74685-B21` | $32,212 | 4 | 04/30/2027 | Active |
| `S3U30C` | NVIDIA H200 NVL 141GB PCIe Accelerator for HPE | `P75008-B21+P74685-B21` | $1,12,579 | 322 | 06/30/2028 | Active |
| `S6A73C` | NVIDIA RTX PRO 6000 Blackwell Server Edition 96GB PCIe Accelerator for HPE | `P75008-B21+P74685-B21` | $57,002 | 11 | 12/31/2028 | Active |
| `S6W21C` | NVIDIA RTX PRO 6000D 84GB PCIe Accelerator for HPE | `P75008-B21+P74685-B21` | $37,899 | 112 | 12/31/2028 | Active |
| `S8A40C` | AMD Instinct MI350P 144GB PCIe Accelerator for HPE | `P75008-B21+P74685-B21` | $92,899 | Unpublished | 07/31/2028 | Active |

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

## 🏛️ 2. Family & Generation Rules (ProLiant Gen12)

*No verified family/generation rules are registered for this product.*

## 🎯 3. Chassis & Solution-Type Gotchas (DL380a_Gen12)

1. **[DELTA_DL380A_GEN12_DRIVE_CAGE_EXCLUSIVITY] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a Gen12 GPU Server`):
   - **Rule**: DL380a prohibits mixing 4SFF cage P74710-B21 and 4EDSFF cage P74712-B21.
   - **Affected SKU**: `P74710-B21` | **Required Dependency**: `N/A`

2. **[DELTA_DL380A_GEN12_DUAL_CPU_HOMOGENEOUS] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a Gen12 GPU Server`):
   - **Rule**: DL380a Gen12 requires two identical processor models; single-processor and mixed-processor configurations are unsupported.
   - **Affected SKU**: `P76706-B21` | **Required Dependency**: `N/A`

3. **[DELTA_DL380A_GEN12_GPU_PSU_COUNT_MATRIX] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a Gen12 GPU Server`):
   - **Rule**: Requires a minimum of five power supplies for 2DW/4DW GPU configurations (up to eight for N+N grid redundancy or pre-populating all 8 bays) and eight power supplies for 8DW/10DW; H100/H200 NVL supports 2400W P67252-B21 or 3200W P67248-B21 Titanium supplies, without mixing wattages.
   - **Affected SKU**: `P76706-B21` | **Required Dependency**: `N/A`

4. **[DELTA_DL380A_GEN12_LIVE_OCA_PRICING_ALIGNMENT_5155756524-01] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a Gen12 GPU Server`):
   - **Rule**: Pointnext support on 8-GPU H200 DL380a scales to accelerator tier ($11,306), install scales to 4U GPU tier ($507), NVLink bridge list is $2,170, and GPU cable list is $114.
   - **Affected SKU**: `HU4B2A30C4W` | **Required Dependency**: `N/A`

5. **[DELTA_UNIVERSAL_CLOUD_MANAGEMENT_OPTIONAL] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Cloud Management FIO Enablement (S1A05A) and Compute Ops Management SaaS (R7A11AAE) are strictly optional services/licenses. They are not required for hardware buildability, power-on, or vendor portal acceptance.
   - **Affected SKU**: `S1A05A` | **Required Dependency**: `N/A`

6. **[DELTA-1789752537004-v9j6p] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Observed price drift on P74700-B21 (memory)
   - **Affected SKU**: `P74700-B21` | **Required Dependency**: `N/A`
   - 💡 **Human Engineer Rationale**: *"Manual price drift reconciliation from phase 15 audit"*

7. **[DELTA-1789752537592-otj9t] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Observed price drift on S4A91C (drive)
   - **Affected SKU**: `S4A91C` | **Required Dependency**: `N/A`
   - 💡 **Human Engineer Rationale**: *"Manual price drift reconciliation from phase 15 audit"*

8. **[DELTA-1789752537783-790yf] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Observed price drift on HA113A1 (support)
   - **Affected SKU**: `HA113A1` | **Required Dependency**: `N/A`
   - 💡 **Human Engineer Rationale**: *"Manual price drift reconciliation from phase 15 audit"*

9. **[DELTA-1789752537975-31r35] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `General Server`):
   - **Rule**: Observed price drift on HU4B2A30C4W (service)
   - **Affected SKU**: `HU4B2A30C4W` | **Required Dependency**: `N/A`
   - 💡 **Human Engineer Rationale**: *"Manual price drift reconciliation from phase 15 audit"*

10. **[DELTA_P70436_DELISTED_REPLACED_BY_P91249] DL380a_Gen12** (Taxonomy: `PRODUCT_GENERATION` | Solution: `Compute/Storage`):
   - **Rule**: When customer quotes specify P70436-B21, substitute with active Multi Vendor SKU P91249-B21 (same High Performance U.3 specification) or value-engineered P84236-B21.
   - **Affected SKU**: `P70436-B21` | **Required Dependency**: `P91249-B21`

11. **[DELTA_VROC_DIRECT_ATTACH_NO_BATTERY] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `Compute/Storage`):
   - **Rule**: Exempt Intel VROC and NS204i-u boot devices from Smart Storage Battery P01367-B21 requirement. Battery is exclusively required for hardware MR416i/SR932i storage controllers.
   - **Affected SKU**: `R7J57A` | **Required Dependency**: `N/A`

12. **[LEARN_DL380A_GEN12_WORKFLOW_DUAL_PUBLICATION_ADVISORY_20261029] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Publish and read back the human Drive workbook separately from the complete semantic Markdown source in NotebookLM. Google Sheets is not a supported NotebookLM Drive source. A recent upload timestamp does not refresh old vendor observations.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

13. **[LEARN_DL380A_GEN12_WORKFLOW_SOURCE_RETIREMENT_ADVISORY_20261029] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Verify exact-product replacement content, indexing and source-restricted grounded canary, then commit trust metadata before removing only managed stale catalog snapshots. Preserve QuickSpecs, separate learnings, shared enclosure/fabric sources and unrelated documents. Inventory absence is not authority to remove another product source.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

14. **[LEARN_DL380A_GEN12_WORKFLOW_CLOUD_LEARNING_REVIEW_ADVISORY_20261029] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Preserve retrieved cloud learning documents locally with their source IDs. Treat prose claims as candidates pending dated vendor evidence; resolve contradictions before promoting hardware dependencies. Conflicting quantity claims require dated evidence for this exact product and selector state.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

15. **[LEARN_DL380A_GEN12_SUPPORT_PRICING_UPDATE_20261102] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: HPE DL380a Gen12 Support (HU4B2A30C4W, under HU4B2A3 3Y Tech Care Basic) list price updated in November 2026 OCA catalog from $11,306.00 to $11,871.00 USD (+$565.00 / +5.00% per node). Total server list price adjusted from $1,656,550.00 to $1,657,115.00 USD.
   - **Affected SKU**: `HU4B2A30C4W` | **Required Dependency**: `P76706-B21`

16. **[LEARN_DL380A_GEN12_H200_LEAD_TIME_BOTTLENECK_20261102] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: CRITICAL PRESALES CONSTRAINT: NVIDIA H200 NVL 141GB PCIe Accelerator (S3U30C) carries an estimated availability factory lead time of 168 business days (~24 weeks / 5.5 months), establishing it as the primary supply chain gating factor for DL380a Gen12 AI accelerator deployments. FC HBA (R2E09A) is 30 days; Base chassis (P76706-B21) is 14 days; CPU (P74571-B21) and DDR5 memory (P69728-F21) are 10 days.
   - **Affected SKU**: `S3U30C` | **Required Dependency**: `N/A`

17. **[LEARN_DL380A_GEN12_CLIC_STATUS_CLEARANCE_20261102] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Portal validation warnings on HPE ProLiant Compute DL380a Gen12 8DW/16SW CTO Server (P76706-B21) and HPE Compute Ops Management Standard 3-year SaaS (R7A11AAE) have cleared to clean/pass in latest OCA release. 64GB DDR5-6400 memory (P69728-F21) discontinuation date extended to 2030-06-30.
   - **Affected SKU**: `P76706-B21` | **Required Dependency**: `N/A`

18. **[LEARN_DL380A_GEN12_RAID1_MULTI_DRIVE_20261104] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: In HPE OCA / CLIC on DL380a Gen12, 339778-B21 (HPE RAID 1 Drive 1 FIO Setting) strictly enforces Drive Count == 2. When >2 drives (e.g. 4x NVMe SSDs) are configured without a full-cage RAID 5/10 setting, CLIC marks the build as UNBUILDABLE (Action-Required) due to unassigned drive geometry mismatch and mandates 389692-B21 (HPE Customer Defined RAID Setting Service, max 1) or omitting FIO settings when dedicated NS204i-u boot device P78279-B21 is present.
   - **Affected SKU**: `339778-B21` | **Required Dependency**: `N/A`

19. **[LEARN_DL380A_GEN12_BOOT_DATA_DECOUPLING_20261104] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: HPE NS204i-u v2 480GB Boot Device (P78279-B21) and front boot cage (P75284-B21) have zero hardware, cage, or bus dependency on SFF data drives (P63833-B21 / P50219-B21 / P50216-B21), 4SFF drive cage (P74710-B21), or direct-attach cables (P74702-B21). Boot tier and data tier can be configured independently or together.
   - **Affected SKU**: `P78279-B21` | **Required Dependency**: `N/A`

20. **[LEARN_DL380A_GEN12_TURNKEY_RACKING_CABLING_20261104] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: DL380a Gen12 base CTO chassis P76706-B21 does not bundle rack rails. When customer tender requests installation, racking, and cabling, P69770-B21 (Ball Bearing Rail Kit) is mandatory to mount the 4U chassis. Furthermore, SFP28 networking adapters (P10115-B21) require 2x 845398-B21 (25Gb SFP28 SR Transceivers) or DAC cables to prevent site cabling failure.
   - **Affected SKU**: `P69770-B21` | **Required Dependency**: `N/A`

21. **[LEARN_DL380A_GEN12_WORKFLOW_NORMATIVE_LANGUAGE_PRECISION_20261107] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: All agent skill directives, checklists, and execution handoffs must adhere to strict RFC-2119 normative vocabulary (MUST, MUST NOT, SHALL, SHOULD, MAY). Ambiguous hedge words (appropriate, as needed, etc., consider, typically, usually, generally, if possible, try to) are strictly prohibited in operational procedures to eliminate agent hesitation and non-deterministic loops.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

22. **[LEARN_DL380A_GEN12_WORKFLOW_MODULAR_SKILL_TOKEN_OPTIMIZATION_20261107] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Monolithic skills exceeding 25KB must be modularized into a concise core execution SKILL.md (<=250 lines) plus dedicated references/ documentation files. This preserves agent prompt token budgets, accelerates model reasoning, and prevents guardrail context window exhaustion.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

23. **[LEARN_DL380A_GEN12_WORKFLOW_UNIVERSAL_CC30_AND_QUALITY_CEILING_20261107] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Every function across all repository scripts and test fixtures must strictly comply with the universal cyclomatic complexity ceiling <= 30 (INV-229, INV-230). All modified code must pass oxlint with zero warnings, maintain a clean DAG with zero circular dependencies, and preserve non-empty test discovery.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

24. **[LEARN_DL380A_GEN12_WORKFLOW_SPECIALIZED_ARCHITECTURAL_DISPATCH_20261107] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Incoming presales inquiries must be classified and dispatched by presales-query-router across 34 specialized skill tracks, including code-quality-gate, self-correction-counterfactual, presales-clearance-strategy, and turnkey-racking-cabling, with zero ad-hoc script generation.
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

25. **[LEARN_DL380A_GEN12_WORKFLOW_SI_NO_SILENT_DEFAULT_CONVERSION_20261119] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Evaluators, sizing calculators, and serializers MUST preserve null or UNKNOWN for missing node capacity, unpriced items, stale lead times, and unassessed metrics rather than substituting default server capacities, zero prices, or PASS fallbacks (INV-244, INV-248, INV-252).
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

26. **[LEARN_DL380A_GEN12_WORKFLOW_SI_STRICT_DOCUMENT_REVIEW_GATE_20261119] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Bare { success: true } on ephemeralSourceValidation MUST NOT be promoted to VERIFIED or DOUBLE_CHECK_PASSED. Customer presentation and DeliveryAuthorization require grounded, detached, double-checked, cited, non-mock review plus unsatisfied/unomitted hard requirement and claim gates B22-B24 (INV-245, INV-249).
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

27. **[LEARN_DL380A_GEN12_WORKFLOW_SI_INDEPENDENT_WAVE_VERIFICATION_20261119] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Parallel implementation waves with disjoint file ownership MUST pass independent counterexample verification before seam integration, confirming cross-package interoperability, cycle rejection, and zero regression leakage (INV-246, INV-247).
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

28. **[LEARN_DL380A_GEN12_WORKFLOW_SI_NON_PHYSICAL_SEGREGATION_20261119] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Active knowledge routing MUST segregate operational incidents, user preferences, and agent self-explanations into segregatedEntries[] outside physical hardware rules, while preserving WORKFLOW_REVIEW advisories in advisories/workflowAdvisories for audit reachability (INV-250).
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

29. **[LEARN_DL380A_GEN12_WORKFLOW_SI_PORTAL_SEVEN_COLUMN_PRESERVATION_20261119] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Analytical SolutionIntelligenceEnvelope views (Decision & Evidence sheet, Markdown sections, dashboard banners, and MCP tools) MUST leave the 7-column Partner Portal upload sheet strictly unmodified (INV-249).
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

30. **[LEARN_DL380A_GEN12_WORKFLOW_SI_CHECKPOINT_AND_ISOLATION_20261119] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Long multi-milestone engineering plans run with disjoint worker file ownership on inherit workspaces, persist disk checkpoints and SI-00/SI-10 receipts cleanly without mutating protected benchmarks or notebooks config, and keep offline certification separate from unrun live portal acceptance (INV-251, INV-252).
   - **Affected SKU**: `N/A` | **Required Dependency**: `N/A`

31. **[DELTA_CLIC_81016791_81018761_DL380A_4EDSFF_10DW_P74716_20261202] DL380a_Gen12** (Taxonomy: `CHASSIS_SPECIFIC` | Solution: `DL380a_Gen12 CTO Server`):
   - **Rule**: Live CLIC Rules 81016791 & 81018761 on DL380a Gen12 (P76706-B21): 1x 4EDSFF Drive Cage (P74712-B21) paired with 10DW FIO Config (P75005-B21) or 8DW NIC FIO Config (P75011-B21) mandates 1x P74716-B21 for direct-attach NVMe or 1x P80572-B21 with MR932i-p.
   - **Affected SKU**: `P74712-B21` | **Required Dependency**: `P74716-B21`


## 🔒 3b. Physical & Architectural Gating Rules (DOM Unavailable Tables)

### Memory Technology & Density Mixing Constraints

1. **[Memory]**: Mixing of memory is not allowed.
   - **Gated Rule Type**: `MEMORY_MIXING`
   - **Affected SKUs (8)**: `P69727-F21`, `P69729-F21`, `P69730-F21`, `P73447-B21`, `P73447-F21`, `P83865-F21`, `P83867-F21`, `P83869-F21`

### Component Mutual Exclusion Rules

1. **[Storage Devices]**: Mixing of Drive Cage not allowed.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P74712-B21`

2. **[Storage Devices]**: Max 1
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (6)**: `P74706-B21`, `P79347-B21`, `P74704-B21`, `P74708-B21`, `P74716-B21`, `P78956-B21`

3. **[Storage Devices]**: This Cable (P76700-B21) can be selected only if MR416i-p controller is selected.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P76700-B21`

4. **[Storage Devices]**: This Cable (P76702-B21) can be selected only if MR416i-o controller is selected.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P76702-B21`

5. **[Networking]**: If 4NVMe Direct Attach Cable (P74702-B21) is selected, then HPE DL380a Gen12 OCPB Cbl Kit (P74696-B21) cannot be selected.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P74696-B21`

6. **[Power and Cooling]**: Mixing of Power Supply is not allowed.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `P67248-B21`, `P78196-B21`

7. **[Power and Cooling]**: Supports C19/ C19-C20 Power Cords only.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `J6X00A`, `S4X23A`

8. **[Accessories]**: Cannot be selected with HPE DL380a Gen12 8DW/16SW CTO Svr (P76706-B21).
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P74726-B21`

9. **[OS Boot Device]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `P75693-B21`

10. **[Manufacturing Services]**: Power cord cannot be selected if HPE Remove Standard Power Cords (469774-409) is in the configuration.
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (1)**: `469774-409`

11. **[HPE Compute Ops Management]**: Max 1 per server (This is applicable for both 3year and 5 year license in TOTAL) Total number of licenses within an order cannot exceed the number of servers
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (2)**: `R7A11AAE`, `S2E10AAE`

12. **[HPE Compute Ops Management]**: For Gen11/Gen12 servers ONLY Min 1/Max 1 per server. Total number of licenses within an order cannot exceed the number of servers
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (3)**: `S5E59AAE`, `S5E60AAE`, `S5E61AAE`

13. **[Virtualization]**: Private Product is not valid for current customer account
   - **Gated Rule Type**: `MUTUAL_EXCLUSION`
   - **Affected SKUs (3)**: `S4F94AAE`, `S4G00AAE`, `S4R76AAE`

### CTO vs BTO Factory Integration Rules

1. **[Memory]**: BTO Memories are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (7)**: `P69726-B21`, `P69727-B21`, `P69728-B21`, `P69729-B21`, `P69730-B21`, `P83865-B21`, `P83867-B21`

2. **[Power and Cooling]**: BTO products are not allowed in CTO Base Model.
   - **Gated Rule Type**: `BTO_DISALLOWED`
   - **Affected SKUs (1)**: `P80098-B21`

## ⚠️ 4. Discontinued & Obsolete SKUs Registry

### Fully Discontinued & Delisted SKUs

| SKU | Description | Status | Discontinued Date | Last Known Price | Successor SKU | Tracking |
|-----|-------------|--------|-------------------|------------------|---------------|----------|
| `AC120A` | HPE Pallet Size Customization Service | **DISCONTINUED** | 2026-09-09 | $7.00 | None | STOPPED_AFTER_REMOVAL |
| `AC129A` | HPE Consolidation Logistic Service | **DISCONTINUED** | 2026-09-09 | $26.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F69A` | HPE Delivery Site Above Ground Floor Service | **DISCONTINUED** | 2026-09-09 | $289.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F70A` | HPE Forklift at Delivery Service | **DISCONTINUED** | 2026-09-09 | $1399.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F71A` | HPE Special Delivery Truck Size Service | **DISCONTINUED** | 2026-09-09 | $292.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F72A` | HPE Two People at Delivery SVC | **DISCONTINUED** | 2026-09-09 | $466.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F73A` | HPE Campus Delivery Service | **DISCONTINUED** | 2026-09-09 | $104.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F74A` | HPE Unloading Logistic Service | **DISCONTINUED** | 2026-09-09 | $350.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F75A` | HPE Fixed Delivery Appointment Service | **DISCONTINUED** | 2026-09-09 | $466.00 | None | STOPPED_AFTER_REMOVAL |
| `P1F76A` | HPE Pre-Delivery Site Survey SVC | **DISCONTINUED** | 2026-09-09 | $758.00 | None | STOPPED_AFTER_REMOVAL |
| `AC123A` | HPE Special Request/ Equipment Logistic Service | **DISCONTINUED** | 2026-09-09 | $816.00 | None | STOPPED_AFTER_REMOVAL |
| `BQ335A` | HPE Expedite Shipment Small Logistic Service | **DISCONTINUED** | 2026-09-09 | $44.00 | None | STOPPED_AFTER_REMOVAL |
| `BQ337A` | HPE Expedite Shipment Large Logistic Service | **DISCONTINUED** | 2026-09-09 | $100.00 | None | STOPPED_AFTER_REMOVAL |
| `P76706-B21` | HPE ProLiant Compute DL380a Gen12 8 Double Wide/16 Single Wide Configure-to-order Server | **REINSTATED** | 2026-09-09 | $21407.00 | None | STOPPED_AFTER_REMOVAL |
| `S2D86C` | NVIDIA H100 NVL 94GB PCIe Accelerator for HPE | **DISCONTINUED** | 2026-12-03 | $112579.00 | None | STOPPED_AFTER_REMOVAL |
| `P50230-B21` | HPE 3.2TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 PM1735a SSD | **DISCONTINUED** | 2026-12-03 | $49155.00 | None | STOPPED_AFTER_REMOVAL |
| `P70436-B21` | HPE 15.36TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 PS1010 SSD | **DISCONTINUED** | 2026-10-17 | N/A | `P91249-B21` | LIFECYCLE_RETAINED |
| `S3Z84AAE` | Red Hat OpenShift Container Platform Bare Metal 1 Physical Node 1yr Subscription 24x7 Support E-LTU | **DISCONTINUED** | 2026-11-20 | $53719.00 | None | STOPPED_AFTER_REMOVAL |
| `S3Z86AAE` | Red Hat OpenShift Container Platform Bare Metal 1 Physical Node 1yr Subscription 9x5 Support E-LTU | **DISCONTINUED** | 2026-11-20 | $35808.00 | None | STOPPED_AFTER_REMOVAL |
| `S3Z88AAE` | Red Hat OpenShift Container Platform Plus Bare Metal 1 Physical Node 1yr Subscription 24x7 Sup E-LTU | **DISCONTINUED** | 2026-11-20 | $22385.00 | None | STOPPED_AFTER_REMOVAL |
| `S3Z90AAE` | Red Hat OpenShift Container Platform Plus Bare Metal 1 Physical Node 1yr Subscription 9x5 Sup E-LTU | **DISCONTINUED** | 2026-11-20 | $14999.00 | None | STOPPED_AFTER_REMOVAL |

### ⏳ Impending Obsolescence & Clearance Hardware (90-Day to 180-Day Window)

*These components remain orderable in live configurators today but have published vendor end dates. They represent high-value clearance opportunities for immediate deployments, but require explicit procurement cutoff remarks before quotation:*

| Product # | Description | Category | List Price (USD) | Discontinued Date | Price Trend | Presales Strategy Guidance |
|---|---|---|---:|---|:---:|---|
| `P50216-B21` | HPE 1.92TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 PM1733a SSD | Drive Enclosures / Drives | $10,703 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P84244-B21` | HPE 3.84TB NVMe Gen4 Mainstream Performance Read Intensive SFF BC U.3 SPDM 7500 SSD | Drive Enclosures / Drives | $27,984 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P84239-B21` | HPE 15.36TB NVMe Gen4 Mainstream Performance Read Intensive SFF BC U.3 SPDM 7500b SSD | Drive Enclosures / Drives | $83,798 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P84242-B21` | HPE 7.68TB NVMe Gen4 Mainstream Performance Read Intensive SFF BC U.3 SPDM 7500 SSD | Drive Enclosures / Drives | $48,277 | 03/31/2027 | 0.00% | ⚠️ Approaching EOL (03/31/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P50222-B21` | HPE 7.68TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 PM1733a SSD | Drive Enclosures / Drives | $25,655 | 11/13/2026 | 0.00% | ⚠️ Approaching EOL (11/13/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63829-B21` | HPE 1.92TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $24,766 | 09/30/2026 | 0.00% | ⚠️ Approaching EOL (09/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63833-B21` | HPE 3.84TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $38,986 | 09/30/2026 | 0.00% | ⚠️ Approaching EOL (09/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63837-B21` | HPE 7.68TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $68,034 | 09/30/2026 | 0.00% | ⚠️ Approaching EOL (09/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63841-B21` | HPE 15.36TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $1,55,326 | 09/30/2026 | 0.00% | ⚠️ Approaching EOL (09/30/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63845-B21` | HPE 1.6TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $24,766 | 10/22/2026 | 0.00% | ⚠️ Approaching EOL (10/22/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63849-B21` | HPE 3.2TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $38,986 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P63853-B21` | HPE 6.4TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 CM7 SSD | Drive Enclosures / Drives | $68,034 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `P50230-B21` | [REMOVED SKU] HPE 3.2TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 PM1735a SSD | Drive Enclosures / Drives | $49,155 | 2026-12-03 | -100.00% | 🔥 **Clearance Opportunity** (-100.00% CapEx savings). Procure before 2026-12-03. |
| `R6V66A` | NVIDIA Ampere 2-way 2-slot Bridge for HPE | Graphics & GPU | $490 | 10/31/2026 | 0.00% | ⚠️ Approaching EOL (10/31/2026). Valid for immediate builds; verify multi-year roadmaps. |
| `S7K93AAE` | NVIDIA RTX PRO 6000 Blackwell Server Edition per GPU 3-year E-LTU | Software & Licenses | $7,884 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `S7K94AAE` | NVIDIA RTX PRO 6000 Blackwell Server Edition per GPU 5-year E-LTU | Software & Licenses | $10,507 | 04/30/2027 | 0.00% | ⚠️ Approaching EOL (04/30/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P77095-291` | Microsoft Windows Server 2025 16-core Standard FIO Not Pre-installed Japanese SW | Software & Licenses | $0 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P77095-B21` | Microsoft Windows Server 2025 16-core Standard FIO Not Pre-installed en/fr/de/es/it/pt/nl SW | Software & Licenses | $1,147 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P77096-291` | Microsoft Windows Server 2025 16-core Standard FIO Pre-installed UEFI Japanese SW | Software & Licenses | $0 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P77096-B21` | Microsoft Windows Server 2025 16-core Standard FIO Pre-installed UEFI en/fr/de/es/it/pt/nl SW | Software & Licenses | $1,147 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P77097-291` | Microsoft Windows Server 2025 16-core Datacenter FIO Not Pre-installed Japanese SW | Software & Licenses | $0 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P77097-B21` | Microsoft Windows Server 2025 16-core Datacenter FIO Not Pre-installed en/fr/de/es/it/pt/nl SW | Software & Licenses | $5,712 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P45879-B21` | Microsoft Windows Server 2019 16-core Downgrade Datacenter FIO Not Pre-installed English SW | Software & Licenses | $20 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P45879-051` | Microsoft Windows Server 2019 16-core Downgrade Datacenter FIO Not Pre-installed French SW | Software & Licenses | $20 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
| `P45879-041` | Microsoft Windows Server 2019 16-core Downgrade Datacenter FIO Not Pre-installed German SW | Software & Licenses | $20 | 02/28/2027 | 0.00% | ⚠️ Approaching EOL (02/28/2027). Valid for immediate builds; verify multi-year roadmaps. |
*... [29 additional impending EOL records omitted for brevity]*

## 📊 5b. Category-Level Trends & Significant Price Adjustments

### Category Portfolio Delta & Planning Intelligence

| Category | Total SKUs | Added | Modified | Unchanged | Clearance / Drops | Category Planning Insight |
|---|---:|---:|---:|---:|---:|---|
| **Chassis** | 1 | 0 | 1 | 0 | 0 | 🔄 Attributes/specifications updated (1 SKUs) |
| **Processor** | 32 | 0 | 32 | 0 | 1 | ⚠️ Active price drops / clearance (1 SKUs discounted) |
| **Cooling / Thermal** | 11 | 0 | 11 | 0 | 0 | 🔄 Attributes/specifications updated (11 SKUs) |
| **Memory** | 19 | 0 | 19 | 0 | 0 | 🔄 Attributes/specifications updated (19 SKUs) |
| **Graphics & GPU** | 16 | 0 | 15 | 1 | 1 | ⚠️ Active price drops / clearance (1 SKUs discounted) |
| **Storage Controllers** | 20 | 0 | 20 | 0 | 0 | 🔄 Attributes/specifications updated (20 SKUs) |
| **Drive Enclosures / Drives** | 55 | 0 | 54 | 1 | 1 | ⚠️ Active price drops / clearance (1 SKUs discounted) |
| **Software & Licenses** | 285 | 0 | 285 | 0 | 2 | ⚠️ Active price drops / clearance (2 SKUs discounted) |
| **PCIe Risers** | 6 | 0 | 6 | 0 | 0 | 🔄 Attributes/specifications updated (6 SKUs) |
| **Cables & Enablement Kits** | 12 | 0 | 12 | 0 | 0 | 🔄 Attributes/specifications updated (12 SKUs) |
| **Networking** | 60 | 0 | 60 | 0 | 0 | 🔄 Attributes/specifications updated (60 SKUs) |
| **Power Supplies** | 5 | 0 | 5 | 0 | 0 | 🔄 Attributes/specifications updated (5 SKUs) |
| **Accessories & Infrastructure** | 4 | 0 | 4 | 0 | 0 | 🔄 Attributes/specifications updated (4 SKUs) |
| **OS Boot Device** | 5 | 0 | 5 | 0 | 0 | 🔄 Attributes/specifications updated (5 SKUs) |

### High-Impact Price Adjustments (Drops $\ge 10\%$ and Major Moves)

| Product # | Description | Category | Previous Price | Current Price | Delta (USD) | Change (%) | Movement Type |
|---|---|---|---:|---:|---:|---:|---|
| `S2D86C` | [REMOVED SKU] NVIDIA H100 NVL 94GB PCIe Accelerator for HPE | Graphics & GPU | $1,12,579 | $1,12,579 | $-1,12,579 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P50230-B21` | [REMOVED SKU] HPE 3.2TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 PM1735a SSD | Drive Enclosures / Drives | $49,155 | $49,155 | $-49,155 | **-100.0%** | 📉 CLEARANCE_DROP |
| `P71122-B21` | Intel Xeon 6766E 1.9GHz 144-core 250W Processor for HPE | Processor | $14,473 | $10,158 | $-4,315 | **-29.8%** | 📉 CLEARANCE_DROP |
| `P74504-B21` | Intel Xeon 6507P 3.5GHz 8-core 150W Processor for HPE | Processor | $2,293 | $2,612 | $319 | **+13.9%** | 📈 PRICE_INCREASE |
| `P74506-B21` | Intel Xeon 6515P 2.3GHz 16-core 150W Processor for HPE | Processor | $2,457 | $2,792 | $335 | **+13.6%** | 📈 PRICE_INCREASE |
| `P74503-B21` | Intel Xeon 6505P 2.2GHz 12-core 150W Processor for HPE | Processor | $1,756 | $2,106 | $350 | **+19.9%** | 📈 PRICE_INCREASE |
| `P74507-B21` | Intel Xeon 6517P 3.2GHz 16-core 190W Processor for HPE | Processor | $3,734 | $4,333 | $599 | **+16.0%** | 📈 PRICE_INCREASE |
| `P74568-B21` | Intel Xeon 6520P 2.4GHz 24-core 210W Processor for HPE | Processor | $4,242 | $4,936 | $694 | **+16.4%** | 📈 PRICE_INCREASE |
| `P74572-B21` | Intel Xeon 6728P 2.7GHz 24-core 210W Processor for HPE | Processor | $7,493 | $8,423 | $930 | **+12.4%** | 📈 PRICE_INCREASE |
| `P74571-B21` | Intel Xeon 6530P 2.3GHz 32-core 225W Processor for HPE | Processor | $6,830 | $7,771 | $941 | **+13.8%** | 📈 PRICE_INCREASE |
| `P74575-B21` | Intel Xeon 6736P 2.0GHz 36-core 205W Processor for HPE | Processor | $10,247 | $11,474 | $1,227 | **+12.0%** | 📈 PRICE_INCREASE |
| `P74509-B21` | Intel Xeon 6724P 3.6GHz 16-core 210W Processor for HPE | Processor | $11,074 | $12,382 | $1,308 | **+11.8%** | 📈 PRICE_INCREASE |
| `P74508-B21` | Intel Xeon 6714P 4.0GHz 8-core 165W Processor for HPE | Processor | $8,941 | $10,280 | $1,339 | **+15.0%** | 📈 PRICE_INCREASE |
| `P87302-B21` | Intel Xeon 6725P 3.7GHz 16-core 235W Processor for HPE | Processor | $12,209 | $13,791 | $1,582 | **+13.0%** | 📈 PRICE_INCREASE |
| `P73829-B21` | Intel Xeon 6740P 2.1GHz 48-core 270W Processor for HPE | Processor | $13,124 | $14,820 | $1,696 | **+12.9%** | 📈 PRICE_INCREASE |
| `P74578-B21` | Intel Xeon 6732P 3.8GHz 32-core 350W Processor for HPE | Processor | $13,581 | $15,335 | $1,754 | **+12.9%** | 📈 PRICE_INCREASE |
| `P81591-B21` | Intel Xeon 6745P 3.1GHz 32-core 300W Processor for HPE | Processor | $14,818 | $16,750 | $1,932 | **+13.0%** | 📈 PRICE_INCREASE |
| `P73831-B21` | Intel Xeon 6747P 2.7GHz 48-core 330W Processor for HPE | Processor | $16,595 | $18,938 | $2,343 | **+14.1%** | 📈 PRICE_INCREASE |
| `P73832-B21` | Intel Xeon 6760P 2.2GHz 64-core 330W Processor for HPE | Processor | $16,517 | $18,923 | $2,406 | **+14.6%** | 📈 PRICE_INCREASE |
| `P74577-B21` | Intel Xeon 6738P 2.9GHz 32-core 270W Processor for HPE | Processor | $17,305 | $19,802 | $2,497 | **+14.4%** | 📈 PRICE_INCREASE |
*... [6 additional price movements omitted for brevity]*

## 🔄 5. Recent Attribute & Specification Modifications Log

| Timestamp | Source | SKU | Attribute | Old Value | New Value | Detail |
|-----------|--------|-----|-----------|-----------|-----------|--------|
| 2026-12-03 | Services | `R1P39AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8350,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8789,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8350,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":8789,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2Z46AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9728,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9728,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2Z47AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":15403,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":16214,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":15403,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":16214,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R7A11AAE` | Portal Visibility | N/A | **PORTAL_CONDITIONAL** | Portal Visibility: "N/A" → "PORTAL_CONDITIONAL" |
| 2026-12-03 | Services | `S2E10AAE` | Portal Visibility | N/A | **PORTAL_CONDITIONAL** | Portal Visibility: "N/A" → "PORTAL_CONDITIONAL" |
| 2026-12-03 | Services | `S5E59AAE` | Portal Visibility | N/A | **PORTAL_CONDITIONAL** | Portal Visibility: "N/A" → "PORTAL_CONDITIONAL" |
| 2026-12-03 | Services | `S5E60AAE` | Portal Visibility | N/A | **PORTAL_CONDITIONAL** | Portal Visibility: "N/A" → "PORTAL_CONDITIONAL" |
| 2026-12-03 | Services | `S5E61AAE` | Portal Visibility | N/A | **PORTAL_CONDITIONAL** | Portal Visibility: "N/A" → "PORTAL_CONDITIONAL" |
| 2026-12-03 | Services | `R2A01AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1097,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1155,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1097,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1155,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `R2A02AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1828,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1925,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1828,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":1925,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q0D22AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10183,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10720,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10183,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":10720,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q0D23AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6264,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6595,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6264,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6595,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q0D25AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2085,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2085,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2195,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W19AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2505,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2637,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2505,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":2637,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W20AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4072,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4287,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4072,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4287,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W21AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4175,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4395,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4175,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":4395,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q5W22AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6787,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7145,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6787,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7145,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U19AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6737,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7092,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":6737,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":7092,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U20AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11229,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11820,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11229,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":11820,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U21AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5483,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5772,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5483,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":5772,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `Q8U22AAE` | Vendor Attributes | {"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9139,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"} | **{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9620,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}** | Vendor Attributes: "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9139,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" → "{"leadTime":"Unpublished","lifecycleCanonical":"Active","listPrice":9620,"priceState":"PRICED","priceStatus":"PRICED","rowType":"SOFTWARE_SUBSCRIPTION"}" |
| 2026-12-03 | Services | `S4F94AAE` | Description | VMware Cloud Foundation Term per Core 3-year Subscription 24x7 Support E-RTU                       Product is obsolete: S4F94AAEProduct is obsolete: S4F94AAE | **VMware Cloud Foundation Term per Core 3-year Subscription 24x7 Support E-RTU** | Description: "VMware Cloud Foundation Term per Core 3-year Subscription 24x7 Support E-RTU                       Product is obsolete: S4F94AAEProduct is obsolete: S4F94AAE" → "VMware Cloud Foundation Term per Core 3-year Subscription 24x7 Support E-RTU" |
| 2026-12-03 | Services | `S4F94AAE` | Rule/Note | Private Product is not valid for current customer account; S4F94AAE conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+2 sibling conditional visibility rules in Rules & Constraints) | **Product is obsolete: S4F94AAEProduct is obsolete: S4F94AAE** | Rule/Note: "Private Product is not valid for current customer account; S4F94AAE conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+2 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: S4F94AAEProduct is obsolete: S4F94AAE" |
| 2026-12-03 | Services | `S4G00AAE` | Description | VMware Cloud Foundation Term per Core 5-year Subscription 24x7 Support E-RTU                       Product is obsolete: S4G00AAEProduct is obsolete: S4G00AAE | **VMware Cloud Foundation Term per Core 5-year Subscription 24x7 Support E-RTU** | Description: "VMware Cloud Foundation Term per Core 5-year Subscription 24x7 Support E-RTU                       Product is obsolete: S4G00AAEProduct is obsolete: S4G00AAE" → "VMware Cloud Foundation Term per Core 5-year Subscription 24x7 Support E-RTU" |
| 2026-12-03 | Services | `S4G00AAE` | Rule/Note | Private Product is not valid for current customer account; S4G00AAE conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+2 sibling conditional visibility rules in Rules & Constraints) | **Product is obsolete: S4G00AAEProduct is obsolete: S4G00AAE** | Rule/Note: "Private Product is not valid for current customer account; S4G00AAE conditional visibility: portal selector activation required (Private Product is not valid for current customer account); PORTAL_CONDITIONAL; (+2 sibling conditional visibility rules in Rules & Constraints)" → "Product is obsolete: S4G00AAEProduct is obsolete: S4G00AAE" |

### Current Scrape SKU Attribute Deltas

| SKU | Source | Diff Status | Attribute Changes (Old → New) |
|-----|--------|-------------|-------------------------------|
| `P76706-B21` | Hardware | ATTRIBUTE_CHANGED | Discontinued Date: "2026-09-09" → "02/29/2028"; Lead Time: "(None)" → "56 days"; Lead Time Source: "Not published by OCA" → "OCA candidate estimate"; Lead Time Days: "(None)" → "56"; Speed Tier: "Unpublished" → "OCA Estimate" |
| `P74503-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "-2,486.00" → "-2,830.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":1756,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2106,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74504-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "-1,949.00" → "-2,324.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2293,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2612,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74506-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "-1,785.00" → "-2,144.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2457,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":2792,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74507-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "-508.00" → "-603.00"; Lead Time: "14" → "30"; Lead Time Days: "14" → "30"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":3734,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4333,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74509-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+6,832.00" → "+7,446.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":11074,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":12382,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74568-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4242,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":4936,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74570-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+3,881.00" → "+3,187.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8123,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8123,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74571-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+2,588.00" → "+2,835.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":6830,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7771,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74573-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+6,274.00" → "+5,580.00" |
| `P74576-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+10,440.00" → "+9,746.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":14682,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":14682,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P71117-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+1,854.00" → "+1,160.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":6096,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":6096,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P71119-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+4,217.00" → "+3,523.00" |
| `P71120-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+4,723.00" → "+4,029.00" |
| `P71121-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+7,649.00" → "+6,955.00" |
| `P71122-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+10,231.00" → "+5,222.00"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":14473,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":10158,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" |
| `P71124-B21` | Hardware | ATTRIBUTE_CHANGED | Price Delta (USD): "+11,777.00" → "+11,083.00"; Lead Time: "30" → "4"; Lead Time Days: "30" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16019,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16019,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73829-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+8,882.00" → "+9,884.00"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13124,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":14820,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73831-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+12,353.00" → "+14,002.00"; Vendor Attributes: "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16595,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":18938,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73832-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+12,275.00" → "+13,987.00"; Lead Time: "90" → "14"; Lead Time Days: "90" → "14"; Speed Tier: "Constrained / Long Lead Time (>45d)" → "Standard Delivery (8-30d)"; Vendor Attributes: "{"leadTime":"90","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16517,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":18923,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73834-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+18,243.00" → "+21,046.00"; Lead Time: "30" → "60"; Lead Time Days: "30" → "60"; Speed Tier: "Standard Delivery (8-30d)" → "Constrained / Long Lead Time (>45d)"; Vendor Attributes: "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":22485,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"60","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":25982,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73835-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+44,680.00" → "+52,934.00"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":48922,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":57870,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" |
| `P73837-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+19,043.00" → "+21,937.00"; Vendor Attributes: "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":23285,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":26873,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73838-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+53,852.00" → "+63,941.00"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":58094,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":68877,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" |
| `P74508-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+4,699.00" → "+5,344.00"; Lead Time: "60" → "7"; Lead Time Days: "60" → "7"; Speed Tier: "Constrained / Long Lead Time (>45d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"60","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8941,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"7","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":10280,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74572-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+3,251.00" → "+3,487.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7493,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":8423,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74575-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+6,005.00" → "+6,538.00"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":10247,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":11474,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74577-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+13,063.00" → "+14,866.00"; Lead Time: "3" → "4"; Lead Time Days: "3" → "4"; Vendor Attributes: "{"leadTime":"3","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":17305,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":19802,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74578-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+9,339.00" → "+10,399.00"; Vendor Attributes: "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13581,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":15335,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P74579-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+34,671.00" → "+40,950.00"; Vendor Attributes: "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":38913,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":45886,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P81591-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+10,576.00" → "+11,814.00"; Lead Time: "30" → "14"; Lead Time Days: "30" → "14"; Vendor Attributes: "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":14818,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":16750,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P85241-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+22,236.00" → "+25,927.00"; Vendor Attributes: "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":26478,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":30863,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P87302-B21` | Hardware | PRICE_AND_ATTRIBUTE_CHANGED | Price Delta (USD): "+7,967.00" → "+8,855.00"; Vendor Attributes: "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":12209,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" → "{"leadTime":"120","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13791,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P82520-B21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "7"; Lead Time Days: "14" → "7"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":3258,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"7","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":3258,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P69728-F21` | Hardware | ATTRIBUTE_CHANGED | Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":28532,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":28532,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P69726-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Selection constraint for Memory: max 32" → "BTO Memories are not allowed in CTO Base Model.; P69726-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)"; Lifecycle Status: "Constrained Supply (CS)" → "Active"; Lifecycle Badge: "CS" → "(None)"; Availability: "Constrained Supply (CS)" → "Not published by OCA"; Lead Time: "Unpublished" → "30"; Lead Time Source: "Unpublished" → "OCA row attribute"; Lead Time Days: "(None)" → "30"; Speed Tier: "Unpublished" → "Standard Delivery (8-30d)"; Portal Visibility: "(None)" → "PORTAL_CONDITIONAL"; Condition Type: "(None)" → "PORTAL_CONDITIONAL_VIEW"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":7439,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":7439,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P69727-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "BTO Memories are not allowed in CTO Base Model.; P69727-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+5 sibling conditional visibility rules in Rules & Constraints)" → "BTO Memories are not allowed in CTO Base Model.; P69727-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" |
| `P69728-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "BTO Memories are not allowed in CTO Base Model.; P69728-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+5 sibling conditional visibility rules in Rules & Constraints)" → "BTO Memories are not allowed in CTO Base Model.; P69728-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" |
| `P69729-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "BTO Memories are not allowed in CTO Base Model.; P69729-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+5 sibling conditional visibility rules in Rules & Constraints)" → "BTO Memories are not allowed in CTO Base Model.; P69729-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" |
| `P69730-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "BTO Memories are not allowed in CTO Base Model.; P69730-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+5 sibling conditional visibility rules in Rules & Constraints)" → "BTO Memories are not allowed in CTO Base Model.; P69730-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" |
| `P83865-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "BTO Memories are not allowed in CTO Base Model.; P83865-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+5 sibling conditional visibility rules in Rules & Constraints)" → "BTO Memories are not allowed in CTO Base Model.; P83865-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" |
| `P83867-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "BTO Memories are not allowed in CTO Base Model.; P83867-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+5 sibling conditional visibility rules in Rules & Constraints)" → "BTO Memories are not allowed in CTO Base Model.; P83867-B21 conditional visibility: portal selector activation required (BTO Memories are not allowed in CTO Base Model.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" |
| `P69727-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P69727-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P69727-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13909,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":13909,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P69729-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P69729-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P69729-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":47056,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":47056,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P69730-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P69730-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P69730-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":60190,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":60190,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P73447-B21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Selection constraint for Memory: max 32" → "Mixing of memory is not allowed.; P73447-B21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)"; Lifecycle Status: "Constrained Supply (CS)" → "Active"; Lifecycle Badge: "CS" → "(None)"; Availability: "Constrained Supply (CS)" → "Not published by OCA"; Lead Time: "Unpublished" → "30"; Lead Time Source: "Unpublished" → "OCA row attribute"; Lead Time Days: "(None)" → "30"; Speed Tier: "Unpublished" → "Standard Delivery (8-30d)"; Portal Visibility: "(None)" → "PORTAL_CONDITIONAL"; Condition Type: "(None)" → "PORTAL_CONDITIONAL_VIEW"; Vendor Attributes: "{"isSupplyConstrained":true,"leadTime":"Unpublished","lifecycleCanonical":"Constrained Supply","listPrice":133186,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION","supplyConstraintDetails":"This SKU is currently unavailable based on supply constraints. Select equivalent alternative SKU.","Vendor Status Badge":"CS","vendorSupplyStatus":"CONSTRAINED_SUPPLY"}" → "{"leadTime":"30","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":133186,"priceState":"PRICED","priceStatus":"PRICED","rowType":"HARDWARE_OPTION"}" |
| `P73447-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P73447-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P73447-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)"; Lead Time: "14" → "4"; Lead Time Days: "14" → "4"; Speed Tier: "Standard Delivery (8-30d)" → "Fast-Ship Certified (<=7d)"; Vendor Attributes: "{"leadTime":"14","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":133186,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" → "{"leadTime":"4","leadTimeUnit":"DAYS","lifecycleCanonical":"Active","listPrice":133186,"priceState":"PRICED","priceStatus":"PRICED","rowType":"INTERNAL_CONFIGURATION"}" |
| `P83865-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P83865-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P83865-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)" |
| `P83867-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P83867-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P83867-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)" |
| `P83869-F21` | Hardware | ATTRIBUTE_CHANGED | Rule/Note: "Mixing of memory is not allowed.; P83869-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+6 sibling conditional visibility rules in Rules & Constraints)" → "Mixing of memory is not allowed.; P83869-F21 conditional visibility: portal selector activation required (Mixing of memory is not allowed.); PORTAL_CONDITIONAL; (+7 sibling conditional visibility rules in Rules & Constraints)" |

## 🧩 6. Same-Product CTO Variant Matrix

| Chassis Identifier | Product Family | Generation | Form Factor | CTO Base SKU |
|--------------------|----------------|------------|-------------|--------------|
| **DL380a_Gen12** | ProLiant | Gen12 | 8DW/16SW | `P76706-B21` |

## 📦 9. Solution Manifest, EDT & Commercial Baseline

**Configuration Profile**: `OCA Config 2Icon ID: I158833779-01EDT: 66 - 83 days` | **Icon ID**: `I158833779-01` | **Estimated Delivery Time (EDT)**: `66 - 83 days`

| Hardware (USD) | Support (USD) | Services (USD) | Software (USD) | Total Baseline (USD) |
|---:|---:|---:|---:|---:|
| $1,60,728 | $34,658 | $507 | $1,220 | **$1,97,113** |

### Authoritative Baseline BOM Hierarchy

| Level | Product # | Description | Qty | Unit Price (USD) | Ext. Price (USD) |
|---|---|---|---:|---:|---:|
| (1) | `P76706-B21` | HPE ProLiant Compute DL380a Gen12 8 Double Wide/16 Single Wide Configure-to-order Server | 1 | $21,407 | $21,407 |
| (2) | `P76706-B21 B19` | HPE ProLiant Compute DL380a Gen12 8DW/16SW Configure-to-order Server | 1 | $0 | $0 |
| (2) | `P74568-B21` | Intel Xeon 6520P 2.4GHz 24-core 210W Processor for HPE | 2 | $4,936 | $9,872 |
| (3) | `P74568-B21 0D1` | Factory Integrated | 2 | $0 | $0 |
| (2) | `P69728-F21` | HPE 64GB (1x64GB) Dual Rank x4 DDR5-6400 CAS-52-52-52 EC8 Registered Smart FIO Memory Kit | 4 | $28,532 | $1,14,128 |
| (2) | `P74710-B21` | HPE ProLiant Compute DL380a Gen12 4SFF FIO Drive Cage Kit | 1 | $372 | $372 |
| (2) | `P10097-B21` | Broadcom BCM57416 Ethernet 10Gb 2-port BASE-T OCP3 Adapter for HPE | 1 | $1,105 | $1,105 |
| (3) | `P10097-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P67252-B21` | HPE 2400W M-CRPS Titanium Hot Plug Power Supply Kit | 5 | $2,509 | $12,545 |
| (3) | `P67252-B21 0D1` | Factory Integrated | 5 | $0 | $0 |
| (2) | `P78384-B21` | HPE C19 - C20 250V 16Amp 2.5m FIO Power Cord | 5 | $20 | $100 |
| (2) | `BD505A` | HPE iLO Advanced 1-server License with 3yr Support on iLO Licensed Features | 1 | $469 | $469 |
| (3) | `BD505A 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `S1A05A` | HPE Compute Cloud Management Server FIO Enablement | 1 | $1 | $1 |
| (2) | `P74694-B21` | HPE ProLiant Compute DL380a Gen12 OCPA Cable Kit | 1 | $75 | $75 |
| (3) | `P74694-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P74702-B21` | HPE ProLiant Compute DL380a Gen12 4NVMe Direct Attach Cable Kit | 1 | $170 | $170 |
| (3) | `P74702-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
| (2) | `P69770-B21` | HPE ProLiant Compute DL380a Gen12 Ball Bearing Rail Kit | 1 | $950 | $950 |
| (3) | `P69770-B21 0D1` | Factory Integrated | 1 | $0 | $0 |
*... [7 additional baseline items omitted for brevity]*

### Structural Field & Evidence Coverage

- **Row Types**: BASE_SYSTEM: 1, HARDWARE_OPTION: 386, INTERNAL_CONFIGURATION: 100, SOFTWARE_SUBSCRIPTION: 213, SUPPORT_SERVICE: 110
- **Price States**: PRICED: 653, UNPRICED: 148, REGIONAL_NA_UNPRICED: 9
- **Lead-Time Measurement**: Numeric Days: 197, ETA Date Only: 0, Unpublished: 613
- **Visibility Coverage**: VISIBLE: 763, SELECTOR_HIDDEN: 41, DOM_HIDDEN: 6

## ⏱️ 10. Supply Chain & Delivery Lead Time Intelligence

### Confirmed Component Delivery SLAs

| Product # | Description | Category | Lead Time | Channel Status |
|---|---|---|---:|---|
| `P76706-B21` | HPE ProLiant Compute DL380a Gen12 8 Double Wide/16 Single Wide Configure-to-order Server | Chassis | 56 days | Available in OCA product catalog |
| `P74503-B21` | Intel Xeon 6505P 2.2GHz 12-core 150W Processor for HPE | Processor | 4 | Available |
| `P74504-B21` | Intel Xeon 6507P 3.5GHz 8-core 150W Processor for HPE | Processor | 4 | Available |
| `P74506-B21` | Intel Xeon 6515P 2.3GHz 16-core 150W Processor for HPE | Processor | 4 | Available |
| `P74507-B21` | Intel Xeon 6517P 3.2GHz 16-core 190W Processor for HPE | Processor | 30 | Available |
| `P74509-B21` | Intel Xeon 6724P 3.6GHz 16-core 210W Processor for HPE | Processor | 4 | Available |
| `P74568-B21` | Intel Xeon 6520P 2.4GHz 24-core 210W Processor for HPE | Processor | 4 | Available |
| `P74570-B21` | Intel Xeon 6527P 3.0GHz 24-core 255W Processor for HPE | Processor | 4 | Available |
| `P74571-B21` | Intel Xeon 6530P 2.3GHz 32-core 225W Processor for HPE | Processor | 4 | Available |
| `P74573-B21` | Intel Xeon 6730P 2.5GHz 32-core 250W Processor for HPE | Processor | 4 | Available |
| `P74576-B21` | Intel Xeon 6737P 2.9GHz 32-core 270W Processor for HPE | Processor | 4 | Available |
| `P71117-B21` | Intel Xeon 6710E 2.4GHz 64-core 205W Processor for HPE | Processor | 4 | Available |
| `P71124-B21` | Intel Xeon 6780E 2.2GHz 144-core 330W Processor for HPE | Processor | 4 | Available |
| `P73829-B21` | Intel Xeon 6740P 2.1GHz 48-core 270W Processor for HPE | Processor | 4 | Available |
| `P73831-B21` | Intel Xeon 6747P 2.7GHz 48-core 330W Processor for HPE | Processor | 120 | Available |
| `P73832-B21` | Intel Xeon 6760P 2.2GHz 64-core 330W Processor for HPE | Processor | 14 | Available |
| `P73834-B21` | Intel Xeon 6767P 2.4GHz 64-core 350W Processor for HPE | Processor | 60 | Available |
| `P73837-B21` | Intel Xeon 6787P 2.0GHz 86-core 350W Processor for HPE | Processor | 4 | Available |
| `P74508-B21` | Intel Xeon 6714P 4.0GHz 8-core 165W Processor for HPE | Processor | 7 | Available |
| `P74572-B21` | Intel Xeon 6728P 2.7GHz 24-core 210W Processor for HPE | Processor | 4 | Available |
| `P74575-B21` | Intel Xeon 6736P 2.0GHz 36-core 205W Processor for HPE | Processor | 4 | Available |
| `P74577-B21` | Intel Xeon 6738P 2.9GHz 32-core 270W Processor for HPE | Processor | 4 | Available |
| `P74578-B21` | Intel Xeon 6732P 3.8GHz 32-core 350W Processor for HPE | Processor | 120 | Available |
| `P74579-B21` | Intel Xeon 6748P 2.5GHz 48-core 300W Processor for HPE | Processor | 120 | Available |
| `P81591-B21` | Intel Xeon 6745P 3.1GHz 32-core 300W Processor for HPE | Processor | 14 | Available |
| `P85241-B21` | Intel Xeon 6776P 2.3GHz 64-core 350W Processor for HPE | Processor | 120 | Available |
| `P87302-B21` | Intel Xeon 6725P 3.7GHz 16-core 235W Processor for HPE | Processor | 120 | Available |
| `P82520-B21` | HPE ProLiant Compute DL380a Gen12 CPU Direct Liquid Cooling FIO Kit | Cooling / Thermal | 7 | Available |
| `P69728-F21` | HPE 64GB (1x64GB) Dual Rank x4 DDR5-6400 CAS-52-52-52 EC8 Registered Smart FIO Memory Kit | Memory | 4 | Available |
| `P69726-B21` | HPE 16GB (1x16GB) Single Rank x8 DDR5-6400 CAS-52-52-52 EC8 Registered Smart Memory Kit | Memory | 30 | Not published by OCA |
*... [168 additional supply chain records omitted for brevity]*

### ⚠️ Supply Chain Verification Advisory (Unpublished Delivery Lead Times)

*The following high-value active components have unpublished delivery estimates in live OCA. Presales engineers must verify distributor buffer stock before quoting committed deployment timelines:*

| Product # | Description | Category | Lead Time Status | Presales Action |
|---|---|---|:---:|---|
| `P71119-B21` | Intel Xeon 6740E 2.4GHz 96-core 250W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P71120-B21` | Intel Xeon 6746E 2.0GHz 112-core 250W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P71121-B21` | Intel Xeon 6756E 1.8GHz 128-core 225W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P71122-B21` | Intel Xeon 6766E 1.9GHz 144-core 250W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P73835-B21` | Intel Xeon 6768P 2.4GHz 64-core 330W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P73838-B21` | Intel Xeon 6788P 2.0GHz 86-core 350W Processor for HPE | Processor | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P69726-F21` | HPE 16GB (1x16GB) Single Rank x8 DDR5-6400 CAS-52-52-52 EC8 Registered Smart FIO Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P83869-B21` | HPE 128GB (1x128GB) Dual Rank x4 DDR5-8000 CAS-64-64-64 EC8 Registered Smart Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P83865-B21` | HPE 64GB (1x64GB) Dual Rank x4 DDR5-8000 CAS-64-64-64 EC8 Registered Smart Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P83867-B21` | HPE 96GB (1x96GB) Dual Rank x4 DDR5-8000 CAS-64-64-64 EC8 Registered Smart Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P83865-F21` | HPE 64GB (1x64GB) Dual Rank x4 DDR5-8000 CAS-64-64-64 EC8 Registered Smart FIO Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P83867-F21` | HPE 96GB (1x96GB) Dual Rank x4 DDR5-8000 CAS-64-64-64 EC8 Registered Smart FIO Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P83869-F21` | HPE 128GB (1x128GB) Dual Rank x4 DDR5-8000 CAS-64-64-64 EC8 Registered Smart FIO Memory Kit | Memory | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P91241-B21` | HPE 6.4TB NVMe Gen4 High Performance Mixed Use SFF BC U.3 Multi Vendor SSD | Drive Enclosures / Drives | **Unpublished** | Verify distributor inventory prior to SLA commitment |
| `P91243-B21` | HPE 1.92TB NVMe Gen4 High Performance Read Intensive SFF BC U.3 Multi Vendor SSD | Drive Enclosures / Drives | **Unpublished** | Verify distributor inventory prior to SLA commitment |
*... [112 additional unpublished items omitted for brevity]*

