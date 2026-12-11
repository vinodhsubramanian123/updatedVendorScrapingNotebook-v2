# Active Learnings Digest

> Auto-updated summary of certified repository rules, active product deltas, and pending reflection queue items (`INV-279`). Run `npm run learn:promote -- --dry-run` to inspect promotable learnings.

- **Portfolio Baseline**: `17` active live-scraped HPE product lines (`CLOUD_VERIFIED`) + `2` quarantined legacy stubs (`Alletra_Storage_System`, `GX5000_General_RACK`).
- **Certified Forensic Rule (`INV-293`, `2026-12-07`)**: Multi-section LOM `set` multipliers propagate per-section (`fromTabularSetBanner`), blank `CLIC Status` + `UCID:` exports stay `PORTAL VALIDATION PENDING`, split-UCID `--vendor` + `--clic-advice` reconciliation (`reconciliation_auditors.js`) catches `SPARE_MOUNTED_AS_CTO_0D1`, surviving `91001655` standalone DDR5 holds, `UOM_KIT_PACK_ANOMALY`, misplaced Ad-Hoc `H52PMAS`/`PLAS`/`PQAS`, and Switchless `B10120` (`0` external JBOFs) vs `S3V78A`/`S4Q37A` exclusions.
- **Certified Forensic Rule (`INV-294`, `2026-12-08`)**: Epistemic telemetry separates `highConfidenceRunRate` (BOQ Clean Rate) from `adjudicatedAccuracyRate` (`null`/`Unadjudicated` until Tier-3 observations), `computeGroundedAgreementScore()` removes hardcoded `0.95`/`0.50` defaults, `verifyVendorBOM`/`verifySplitVendorBOMs` close the Tier-3 reflection + calibration loop (`confidence_calibrator.js`), `domain_math_proofs.js` extends proofs across Storage MCIO/Synergy/Alletra/Composite, SI-10 certifies `68/68` (`34/34` dev + `34/34` held-out), and `reasoning_analytics_engine.js` serves `GET /api/reasoning-analytics` in `ReasoningAnalyticsPanel.jsx`.
- **Certified Forensic Rule (`INV-295`, `2026-12-10`)**: Runtime code now mechanically enforces charter rules previously only in prose (`_verifyAgentSynthesisOutput` SKU/Tier-3 CLIC audit, `assertNotebookHealth` gating in `_runQuickSpecsTool`, `BLOCKED_UNBUILDABLE` VE blocking, single-node mixed-wattage PSU rejection, `ERR_EMPTY_CUSTOMER_TENDER` fail-closed guard, `B5` arithmetic + `B25` composite containment gates, and strict cluster quantity conservation). `validate_skills_integrity.js` (`40/40` skills + `[charter-and-doc-parity]`) and `ci.yml` enforce doc-vs-code parity in CI, verified alongside `test_instruction_enforcement_and_doc_parity.js` (`12/12`), `40/40` `test:domain:boq`, and `70/70` SI-10.
- **Latest Certified Forensic Rule (`2026-12-11`)**: Compound presales execution saves per-step checkpoints, attachment/catalog hashes, and `artifactKey` reconciliation workbooks (`presalesCheckpoint.cjs`) for automatic backend restart recovery and clarification continuation while halting unverified interrupted mutations (`INTERRUPTED_STEP_NEEDS_REVIEW`). Fixed compound competitor-quote OCR ownership (`CROSS_VENDOR_TRANSFORMATION` in `route_query.js`) and explicit-hardware RFP clarification boundaries (`_mergeRfpClarificationRequirements`), closed all `unclassified` test-matrix coverage gaps (`run_test_matrix.js` + `test:domain:router` in `ci.yml`), and bannered `docs/GAP_ANALYSIS_REVIEW.md` as a frozen snapshot.
- **Two-Lane Reflection**: Non-test CLI and Dashboard evaluations emit `PostRunReflectionReceipt` proposals to `outputs/history/learning/instruction_improvement_queue.json` without trusting unverified customer claims (`INV-24`).
- **Promotion Rule**: Only items with `>= 3` independent authoritative observations (`INV-225`) or verified portal/human receipts promote into `Catalog_Rules.json` and `master_knowledge_registry.json`, gated by `validate_skills_integrity.js` and `evaluate_solution_intelligence_quality.js`.

## Reflection Queue Status
- **Pending Proposals**: 9 (4 ready for promotion)
- **Pending Observability / Telemetry Gaps**: 0
- **Promoted Instructions / Rules**: 0
- **Product Quarantine Deltas (Pending / Active)**: 0 / 0
- **Last Updated**: 2026-12-11T15:20:42.253Z

## Pending Reflection Proposals (Top 10)
- `LEARN-6A14E510BC` [DL380_Gen12] (10 obs, READY): P48820-B21
- `LEARN-890340CE4D` [DL380_Gen12] (10 obs, READY): P74792-B21
- `LEARN-F5ED4D6B28` [DL380_Gen12] (10 obs, READY): 873763-B21
- `LEARN-046962B819` [DL380_Gen12] (10 obs, READY): UNBUILDABLE CONFIGURATION (Rule 81392308): Base chassis ordered without drives requires FIO Kit or an explicit Front Drive Cage Kit.
- `LEARN-75B5E68F05` [DL380_Gen12] (1 obs): P75740-B21
- `LEARN-8862D7591A` [DL380_Gen12] (1 obs): P48835-B21
- `LEARN-0DEB99573A` [DL380_Gen12] (2 obs): CLIC Violation: Standalone BTO Memory SKU P69728-B21 is not allowed in a CTO Base Model. Must use Factory Integrated Option (FIO) SKU P69728-F21.
- `LEARN-E9E57BC416` [DL385_Gen11] (2 obs): 873763-B21
- `LEARN-7F3B2E77A4` [DL380_Gen12] (1 obs): P03178-B21
